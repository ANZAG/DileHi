import { sendeMail, versandweg, smtpZugang } from "../_shared/mail.ts";
import { baueMail } from "../_shared/vorlagen.ts";
import { corsHeaders } from "../_shared/http.ts";
import { anmeldung, requirePermission } from "../_shared/authz.ts";

/**
 * Probeversand.
 *
 * Ohne diese Funktion merkt man einen Einrichtungsfehler erst dann, wenn die
 * erste Einladung nicht ankommt – und weiß dann nicht, ob es am Mailserver,
 * am Passwort oder am Spamfilter lag. Hier kommt die Fehlermeldung des
 * Mailservers unverändert zurück, in derselben Maske, in der die Einstellung
 * steht.
 *
 * Der Probeversand geht ausschließlich an die eigene Adresse des Aufrufers.
 * Sonst wäre es eine Maske, in der ein Verwalter beliebige Adressen anschreiben
 * kann, ohne dass es irgendwo steht.
 */
Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const wer = await anmeldung(req);
    const email = wer?.user.email;
    if (!wer || !email) throw new Error("Nicht angemeldet");
    const { user, admin } = wer;
    await requirePermission(admin, user.id, "system.settings", "Keine Berechtigung für die Einstellungen");

    const weg = await versandweg();

    // Fehlende Zugangsdaten vor dem Verbindungsversuch melden: „SMTP_PASSWORD
    // fehlt" ist eine brauchbare Auskunft, eine Zeitüberschreitung nicht.
    if (weg.weg === "smtp") smtpZugang();

    const wegName = weg.weg === "smtp" ? "SMTP" : "Microsoft 365 (Graph)";
    const { betreff, html } = await baueMail(
      "probeversand",
      {
        versandweg: wegName,
        zeitpunkt: new Date().toLocaleString("de-DE", { timeZone: "Europe/Berlin" }),
      },
      { impressum: false }
    );

    await sendeMail(email, betreff, html);

    return json({ ok: true, weg: wegName, an: email });
  } catch (err) {
    // Die Meldung des Mailservers wird durchgereicht – sie ist das Einzige,
    // womit sich ein Einrichtungsfehler tatsächlich einkreisen lässt.
    const grund = err instanceof Error ? err.message : String(err);
    return json({ ok: false, fehler: grund }, 400);
  }
});

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}
