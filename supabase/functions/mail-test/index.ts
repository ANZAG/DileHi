import { sendeMail, versandweg, smtpZugang } from "../_shared/mail.ts";
import { baueMail } from "../_shared/vorlagen.ts";
import { Abweisung, bediene, json } from "../_shared/http.ts";
import { angemeldet, requirePermission } from "../_shared/authz.ts";

/**
 * Probeversand: meldet die Fehlermeldung des Mailservers unverändert zurück,
 * damit sich ein Einrichtungsfehler vor der ersten Einladung einkreisen lässt.
 *
 * Geht ausschließlich an die eigene Adresse des Aufrufers – sonst könnte ein
 * Verwalter hierüber beliebige Adressen anschreiben, ohne dass es irgendwo steht.
 */
bediene("mail-test", async (req) => {
  const { user, admin } = await angemeldet(req);
  if (!user.email) throw new Abweisung("Dein Konto hat keine E-Mail-Adresse.", 400);
  await requirePermission(admin, user.id, "system.settings", "Keine Berechtigung für die Einstellungen");

  const { weg } = await versandweg();
  // Fehlende Zugangsdaten vor dem Verbindungsversuch melden: „SMTP_PASSWORD
  // fehlt" ist eine brauchbare Auskunft, eine Zeitüberschreitung nicht.
  if (weg === "smtp") smtpZugang();

  const wegName = weg === "smtp" ? "SMTP" : "Microsoft 365 (Graph)";
  const zeitpunkt = new Date().toLocaleString("de-DE", { timeZone: "Europe/Berlin" });
  const { betreff, html } = await baueMail("probeversand", { versandweg: wegName, zeitpunkt }, { impressum: false });
  await sendeMail(user.email, betreff, html);
  return json({ ok: true, weg: wegName, an: user.email });
});
