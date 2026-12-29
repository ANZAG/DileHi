import { angemeldet, requireAssignableRole, requirePermission, rollenname } from "../_shared/authz.ts";
import type { SupabaseClient } from "../_shared/datenbank.ts";
import { Abweisung, bediene, fehlertext, json } from "../_shared/http.ts";
import { alleKonten, passwortLink } from "../_shared/konto.ts";
import { sendeMail } from "../_shared/mail.ts";
import { baueMail } from "../_shared/vorlagen.ts";

// Mitglieder aus einer Liste anlegen.
//
// Die Oberfläche liest und prüft die Datei; hier entstehen nur die Konten.
// Anders als „Einladen" für eine einzelne Person:
//   * Wer schon ein Konto hat, wird übersprungen – nicht umgerollt. Eine
//     Liste vom Kassenwart soll niemandem die Vorstandsrolle nehmen.
//   * Keine Willkommensmail je Person mit Kopie an den Vorstand – bei hundert
//     Zeilen wären das hundert Mails im Vereinspostfach.
//   * Die Einladung per Mail ist wählbar. Ohne sie setzen Mitglieder ihr
//     Passwort über „Passwort vergessen", sobald der Verein Bescheid gibt.
// Höchstens 50 Zeilen je Aufruf, damit kein Aufruf in die Zeitgrenze läuft;
// die Oberfläche schickt die Liste in Teilen.

const HOECHSTENS = 50;
const TEXTFELDER = ["salutation", "first_name", "last_name", "street", "zip", "city", "phone"] as const;
const DATUMSFELDER = ["birthdate", "entry_date"] as const;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

type Zeile = Partial<Record<(typeof TEXTFELDER)[number] | (typeof DATUMSFELDER)[number] | "membership_type", string | null>> & {
  email?: string;
};

type Ergebnis =
  | { email: string; status: "created"; userId: string; warning?: string }
  | { email: string; status: "exists" }
  | { email: string; status: "error"; message: string };

bediene("import-members", async (req) => {
  const { user, admin } = await angemeldet(req);
  await requirePermission(admin, user.id, "members.manage", "Keine Berechtigung, Mitglieder zu importieren");

  const { rows, role, invite } = (await req.json()) as { rows?: Zeile[]; role?: string; invite?: boolean };
  if (!Array.isArray(rows) || rows.length === 0) throw new Abweisung("Keine Zeilen übergeben", 400);
  if (rows.length > HOECHSTENS) throw new Abweisung(`Höchstens ${HOECHSTENS} Zeilen je Aufruf`, 400);
  if (!role) throw new Abweisung("Rolle erforderlich", 400);
  await requireAssignableRole(admin, user.id, role);

  // Alle vorhandenen Adressen auf einmal – statt einer Anfrage je Zeile.
  const vorhanden = new Set<string>();
  for await (const konto of alleKonten(admin)) if (konto.email) vorhanden.add(konto.email.toLowerCase());

  const { data: arten, error } = await admin.from("contribution_categories").select("key");
  if (error) throw error;
  const mitgliedsarten = new Set(arten.map((a) => a.key as string));
  const rolleImText = invite ? await rollenname(admin, role) : role;

  const results: Ergebnis[] = [];
  for (const zeile of rows) {
    const email = String(zeile.email ?? "").trim().toLowerCase();
    try {
      if (!EMAIL.test(email)) throw new Error("Keine gültige E-Mail-Adresse");
      if (vorhanden.has(email)) {
        results.push({ email, status: "exists" });
        continue;
      }

      const name = [zeile.first_name, zeile.last_name].map((s) => String(s ?? "").trim()).filter(Boolean).join(" ") || email.split("@")[0];
      const { userId, link } = await kontoAnlegen(admin, email, name, invite === true);
      vorhanden.add(email);

      const { error: rollenFehler } = await admin.from("user_roles").insert({ user_id: userId, role });
      if (rollenFehler) throw rollenFehler;

      const warnungen: string[] = [];
      // Das Profil legt ein Trigger beim Anlegen des Kontos an.
      const { error: profilFehler } = await admin.from("profiles").update(profilAus(zeile, name, mitgliedsarten)).eq("id", userId);
      if (profilFehler) warnungen.push(`Profilangaben nicht übernommen: ${profilFehler.message}`);

      if (link) {
        try {
          const { betreff, html } = await baueMail("einladung", { rolle: rolleImText }, { knopfZiel: link });
          await sendeMail(email, betreff, html);
        } catch (mailFehler) {
          console.error("import-members: Einladung nicht verschickt", mailFehler);
          warnungen.push("Einladung nicht verschickt");
        }
      }

      results.push({ email, status: "created", userId, ...(warnungen.length ? { warning: warnungen.join("; ") } : {}) });
    } catch (fehler) {
      results.push({ email, status: "error", message: fehlertext(fehler) });
    }
  }
  return json({ results });
});

/** Legt das Konto an – mit Einladung samt dem Link, über den das Mitglied sein Passwort festlegt. */
async function kontoAnlegen(
  admin: SupabaseClient, email: string, name: string, einladen: boolean,
): Promise<{ userId: string; link: string | null }> {
  if (einladen) return passwortLink(admin, "invite", email, { name });
  const { data, error } = await admin.auth.admin.createUser({
    email,
    email_confirm: true,
    user_metadata: { display_name: name },
  });
  if (error) throw error;
  return { userId: data.user.id, link: null };
}

/** Die Profilangaben einer Zeile; was nicht passt, bleibt weg. */
function profilAus(zeile: Zeile, name: string, mitgliedsarten: Set<string>): Record<string, unknown> {
  const profil: Record<string, unknown> = { display_name: name, is_active: true };
  for (const feld of TEXTFELDER) {
    const wert = zeile[feld];
    if (typeof wert === "string" && wert.trim()) profil[feld] = wert.trim().slice(0, 500);
  }
  for (const feld of DATUMSFELDER) {
    const wert = zeile[feld];
    if (typeof wert === "string" && /^\d{4}-\d{2}-\d{2}$/.test(wert)) profil[feld] = wert;
  }
  if (zeile.membership_type && mitgliedsarten.has(zeile.membership_type)) profil.membership_type = zeile.membership_type;
  return profil;
}
