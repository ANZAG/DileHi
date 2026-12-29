import { angemeldet, requirePermission } from "../_shared/authz.ts";
import { bediene, json } from "../_shared/http.ts";

/**
 * Was in dieser Installation steht und was fehlt – für den Einrichtungsassistenten.
 *
 * Den Stand der Datenbank liefert `setup_status()`; welche Secrets der Edge
 * Functions fehlen, weiss nur eine Funktion, die dort läuft.
 *
 * WICHTIG: Von einem Secret geht ausschliesslich der Name hinaus, nie der Wert.
 *
 * Nur mit `system.settings` – die Liste der fehlenden Secrets ist eine
 * Landkarte der Lücken.
 */

/** Welche Secrets ein Bereich braucht. Nur Namen, hier wie in der Antwort. */
const BEREICHE: Record<string, string[]> = {
  smtp: ["SMTP_HOST", "SMTP_USER", "SMTP_PASSWORD"],
  microsoft_graph: ["MS_TENANT_ID", "MS_CLIENT_ID", "MS_CLIENT_SECRET", "MS_SENDER_EMAIL"],
  sharepoint: ["SHAREPOINT_CLIENT_ID", "SHAREPOINT_CLIENT_SECRET"],
  push: ["VAPID_PUBLIC_KEY", "VAPID_PRIVATE_KEY", "VAPID_SUBJECT"],
  sicherung: ["BACKUP_TOKEN"],
  einrichtung: ["SETUP_SECRET"],
};

/** Die Namen der Secrets, die in diesem Bereich fehlen. */
function fehlendeSecrets(bereich: keyof typeof BEREICHE): string[] {
  return BEREICHE[bereich].filter((name) => !(Deno.env.get(name) ?? "").trim());
}

bediene("einrichtung-status", async (req) => {
  const { user, alsNutzer, admin } = await angemeldet(req);
  await requirePermission(admin, user.id, "system.settings", "Keine Berechtigung für die Einstellungen");

  // Im Namen des Anmeldenden: setup_status prüft das Recht noch einmal selbst.
  const { data: stand, error } = await alsNutzer.rpc("setup_status");
  if (error) throw new Error(`Stand nicht lesbar: ${error.message}`);

  const verein = (stand as { verein?: Record<string, unknown> } | null)?.verein ?? {};
  const mailWeg = String(verein.mail_weg ?? "microsoft_graph");
  const ablage = String(verein.ablage ?? "supabase");

  return json({
    ok: true,
    datenbank: stand,
    secrets: {
      mail: fehlendeSecrets(mailWeg === "smtp" ? "smtp" : "microsoft_graph"),
      sharepoint: ablage === "sharepoint" ? fehlendeSecrets("sharepoint") : [],
      push: fehlendeSecrets("push"),
      sicherung: fehlendeSecrets("sicherung"),
      einrichtung: fehlendeSecrets("einrichtung"),
    },
    // Fehlt sie, zeigen Links in Mails ins Leere – das fällt erst beim ersten Klick auf.
    seitenadresse: (Deno.env.get("SITE_URL") ?? "").trim() || null,
  });
});
