import { createClient, type SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2";
import { sendeMail, seitenAdresse } from "../_shared/mail.ts";
import { marke } from "../_shared/einstellungen.ts";
import { kontoZurAdresse } from "../_shared/konto.ts";
import { corsHeaders } from "../_shared/http.ts";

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

const antwort = (status: number, body: Record<string, unknown>) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });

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

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    const geheimnis = Deno.env.get("SETUP_SECRET");
    if (!geheimnis) {
      // Dieselbe Antwort wie bei falschem Geheimnis, damit sie nicht verrät,
      // ob es überhaupt eingerichtet ist.
      return antwort(403, { error: "Nicht möglich." });
    }

    const { email, secret, name } = await req.json().catch(() => ({}));
    if (secret !== geheimnis) return antwort(403, { error: "Nicht möglich." });
    if (!email || typeof email !== "string" || !email.includes("@")) {
      return antwort(400, { error: "E-Mail-Adresse fehlt." });
    }

    const admin = createClient(
      Deno.env.get("SUPABASE_URL") ?? "",
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? ""
    );

    const { count, error: zaehlFehler } = await admin
      .from("user_roles")
      .select("id", { count: "exact", head: true });
    if (zaehlFehler) throw zaehlFehler;
    if ((count ?? 0) > 0) {
      return antwort(409, {
        error:
          "Es gibt bereits Mitglieder mit Rollen. Weitere Konten legt die Verwaltung an.",
      });
    }

    // Massgeblich ist, wer `roles.manage` hat, nicht ein fester Rollenname:
    // Ohne dieses Recht käme man aus der ersten Einrichtung nicht heraus.
    const { data: rechte, error: rechteFehler } = await admin
      .from("role_permissions")
      .select("role")
      .eq("permission", "roles.manage")
      .eq("granted", true);
    if (rechteFehler) throw rechteFehler;

    const kandidaten = [...new Set((rechte ?? []).map((r) => r.role as string))];
    if (kandidaten.length === 0) {
      return antwort(500, {
        error:
          "Keine Rolle hat das Recht „roles.manage“. Die Startdaten der Datenbank sind unvollständig.",
      });
    }

    // Bei mehreren die im Katalog oberste.
    const { data: katalog } = await admin
      .from("role_catalog")
      .select("key, label, sort_order")
      .in("key", kandidaten)
      .order("sort_order");
    const rolle = katalog?.[0]?.key ?? kandidaten[0];

    const schonDa = await kontoZurAdresse(admin, email);

    const ziel = await adresseDerSeite(admin, req);
    let userId: string;
    let einladung: string | null = null;

    if (schonDa) {
      // Kann vorkommen: Jemand hat sich registriert, bevor Rollen vergeben
      // wurden. Dann fehlt nur die Rolle.
      userId = schonDa.id;
    } else {
      const { data: link, error: linkFehler } = await admin.auth.admin.generateLink({
        type: "invite",
        email,
        options: {
          data: { display_name: name || email.split("@")[0] },
          redirectTo: `${ziel}/passwort-zuruecksetzen`,
        },
      });
      if (linkFehler) throw linkFehler;
      userId = link.user.id;
      einladung = `${ziel}/passwort-zuruecksetzen?token_hash=${link.properties?.hashed_token}&type=invite`;
    }

    const { error: rolleFehler } = await admin
      .from("user_roles")
      .insert({ user_id: userId, role: rolle });
    if (rolleFehler) throw rolleFehler;

    // Der Mailweg fehlt in einer frischen Installation oft noch; deshalb steht
    // der Einladungslink auch in der Antwort.
    let mailVersandt = false;
    if (einladung) {
      try {
        const m = await marke();
        await sendeMail(
          email,
          `${m.kurz}: Zugang einrichten`,
          `<p>Für dich wurde der erste Verwaltungszugang zu ${m.name} eingerichtet.</p>` +
            `<p><a href="${einladung}">Passwort festlegen und anmelden</a></p>` +
            `<p>Der Link gilt einmalig.</p>`
        );
        mailVersandt = true;
      } catch {
        // Kein Abbruch: Das Konto steht, nur die Nachricht ging nicht raus.
        mailVersandt = false;
      }
    }

    return antwort(200, {
      ok: true,
      rolle,
      mailVersandt,
      einladung,
      hinweis: mailVersandt
        ? "Einladung verschickt."
        : "Mailversand nicht möglich – gib den Link von Hand weiter.",
    });
  } catch (e) {
    return antwort(500, { error: e instanceof Error ? e.message : String(e) });
  }
});
