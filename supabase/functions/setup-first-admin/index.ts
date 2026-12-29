import { dienstzugang, type SupabaseClient } from "../_shared/datenbank.ts";
import { marke } from "../_shared/einstellungen.ts";
import { Abweisung, bediene, json } from "../_shared/http.ts";
import { kontoZurAdresse, passwortLink } from "../_shared/konto.ts";
import { seitenAdresse, sendeMail } from "../_shared/mail.ts";
import { escapeHtml } from "../_shared/text.ts";
import { geheimnisStimmt } from "../_shared/zugang.ts";

/**
 * Legt das erste Konto einer frischen Installation an.
 *
 * Rechte vergibt nur die Verwaltung, und in die kommt nur, wer Rechte hat –
 * in einer leeren Datenbank ist diese Funktion der einzige Weg hinein. Sie ist
 * dreifach abgesichert, denn wer sie missbraucht, bekommt die volle Kontrolle:
 *
 *   1. Sie braucht das Geheimnis SETUP_SECRET. Ist es nicht gesetzt, tut sie
 *      gar nichts – kein Standardwert, keine Ausnahme.
 *   2. Sie arbeitet nur, solange es KEIN einziges Konto mit Rollen gibt.
 *      Danach ist sie für immer stumm, ohne dass jemand sie abschalten muss.
 *   3. Sie vergibt keine frei gewählte Rolle, sondern die, die im
 *      Rechtekatalog `roles.manage` trägt. Gibt es die nicht, bricht sie ab
 *      statt sich etwas auszudenken.
 *
 * Nach dem ersten erfolgreichen Aufruf kann SETUP_SECRET gelöscht werden. Muss
 * es aber nicht: Punkt 2 hält auch ohne.
 */

/**
 * Ermittelt, wohin der Einladungslink zeigt.
 *
 * In einer frischen Installation fehlen meist SITE_URL und Website-Adresse.
 * Dann gilt die Seite, von der aus /einrichtung aufgerufen wurde; sie wird
 * auch in die leeren Vereinsangaben geschrieben, damit spätere Einladungen
 * einen Link haben.
 *
 * Die Herkunft lässt sich fälschen, schadet hier aber nicht: Wer sie fälscht,
 * kennt das Geheimnis schon und schickt den Link an sich selbst.
 */
async function adresseDerSeite(
  admin: SupabaseClient,
  req: Request
): Promise<string> {
  try {
    return await seitenAdresse();
  } catch {
    // weiter unten
  }

  const herkunft = req.headers.get("origin") ?? req.headers.get("referer") ?? "";
  let adresse: URL;
  try {
    adresse = new URL(herkunft);
  } catch {
    throw new Error(
      "Keine Web-Adresse bekannt. SITE_URL setzen oder die Einrichtung über die Website aufrufen."
    );
  }
  const lokal = adresse.hostname === "localhost" || adresse.hostname === "127.0.0.1";
  if (adresse.protocol !== "https:" && !lokal) {
    throw new Error("Die Einrichtung geht nur über https.");
  }

  await admin
    .from("app_settings")
    .update({ website_url: adresse.origin })
    .eq("id", true)
    .is("website_url", null);

  return adresse.origin;
}

/**
 * Die Rolle für das erste Konto.
 *
 * Massgeblich ist, wer `roles.manage` hat, nicht ein fester Rollenname: Ohne
 * dieses Recht käme man aus der ersten Einrichtung nicht heraus. Bei mehreren
 * gilt die im Katalog oberste.
 */
async function ersteRolle(admin: SupabaseClient): Promise<string> {
  const { data: rechte, error } = await admin
    .from("role_permissions").select("role").eq("permission", "roles.manage").eq("granted", true);
  if (error) throw error;
  const kandidaten = [...new Set(rechte.map((r) => r.role as string))];
  if (kandidaten.length === 0) {
    throw new Error("Keine Rolle hat das Recht „roles.manage“. Die Startdaten der Datenbank sind unvollständig.");
  }
  const { data: katalog } = await admin.from("role_catalog").select("key").in("key", kandidaten).order("sort_order");
  return katalog?.[0]?.key ?? kandidaten[0];
}

bediene("setup-first-admin", async (req) => {
  const { email, secret, name } = await req.json().catch(() => ({}));
  // Dieselbe Antwort ohne hinterlegtes und bei falschem Geheimnis, damit sie
  // nicht verrät, ob es überhaupt eingerichtet ist.
  if (!geheimnisStimmt(secret, Deno.env.get("SETUP_SECRET"))) throw new Abweisung("Nicht möglich.");
  if (!email || typeof email !== "string" || !email.includes("@")) throw new Abweisung("E-Mail-Adresse fehlt.", 400);

  const admin = dienstzugang();
  const { count, error: zaehlFehler } = await admin.from("user_roles").select("id", { count: "exact", head: true });
  if (zaehlFehler) throw zaehlFehler;
  if ((count ?? 0) > 0) {
    throw new Abweisung("Es gibt bereits Mitglieder mit Rollen. Weitere Konten legt die Verwaltung an.", 409);
  }

  const rolle = await ersteRolle(admin);
  const seite = await adresseDerSeite(admin, req);
  // Ein Konto kann es schon geben: Jemand hat sich registriert, bevor Rollen
  // vergeben wurden. Dann fehlt nur die Rolle.
  const vorhanden = await kontoZurAdresse(admin, email);
  const einladung = vorhanden ? null : await passwortLink(admin, "invite", email, { name, seite });

  const { error: rolleFehler } = await admin
    .from("user_roles").insert({ user_id: vorhanden?.id ?? einladung!.userId, role: rolle });
  if (rolleFehler) throw rolleFehler;

  const mailVersandt = einladung !== null && await zugangSchicken(email, einladung.link);
  return json({
    ok: true,
    rolle,
    mailVersandt,
    // Der Mailweg fehlt in einer frischen Installation oft noch; deshalb steht
    // der Einladungslink auch in der Antwort.
    einladung: einladung?.link ?? null,
    hinweis: mailVersandt ? "Einladung verschickt." : "Mailversand nicht möglich – gib den Link von Hand weiter.",
  });
});

/** Scheitert der Versand, ist das kein Abbruch: Das Konto steht, nur die Nachricht ging nicht raus. */
async function zugangSchicken(email: string, link: string): Promise<boolean> {
  try {
    const m = await marke();
    await sendeMail(
      email,
      `${m.kurz}: Zugang einrichten`,
      `<p>Für dich wurde der erste Verwaltungszugang zu ${escapeHtml(m.name)} eingerichtet.</p>` +
        `<p><a href="${link}">Passwort festlegen und anmelden</a></p>` +
        `<p>Der Link gilt einmalig.</p>`,
    );
    return true;
  } catch (fehler) {
    console.error("setup-first-admin: Mail nicht verschickt:", fehler);
    return false;
  }
}
