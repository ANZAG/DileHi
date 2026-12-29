import { Abweisung, bediene, json } from "../_shared/http.ts";
import { dienstzugang } from "../_shared/datenbank.ts";
import { absenderAdresse, anfrageErlaubt } from "../_shared/konto.ts";
import { sendeMail, vereinsAdresse } from "../_shared/mail.ts";
import { escapeHtml } from "../_shared/text.ts";
import { angabenTabelle, baueMail } from "../_shared/vorlagen.ts";

/** Schickt dem Verein eine Mail, wenn jemand das Kontaktformular abgeschickt hat. */
bediene("notify-contact", async (req) => {
  const { name, email, message } = await req.json().catch(() => ({}));
  if (!name || !email || !message) throw new Abweisung("Name, E-Mail und Nachricht erforderlich", 400);

  // Jeder Aufruf schickt dem Verein eine Mail – also Grenzen für Umfang
  // und Häufigkeit (die Nachricht selbst liegt schon in contact_messages).
  if (String(name).length > 200 || String(email).length > 320 || String(message).length > 10000) {
    throw new Abweisung("Nachricht zu lang", 400);
  }
  if (!(await anfrageErlaubt(dienstzugang(), "kontakt-mail", absenderAdresse(req), 5))) {
    throw new Abweisung("Zu viele Nachrichten in kurzer Zeit – bitte später noch einmal versuchen", 429);
  }

  const adresse = escapeHtml(String(email));
  // Ein gestalteter Block, kein Text zum Umformulieren – daher im Code.
  const block = `
    ${angabenTabelle([["E-Mail", `<a href="mailto:${adresse}" style="text-decoration: none;">${adresse}</a>`]])}
    <div style="padding: 16px 20px; background: #faf9f7; border-left: 3px solid #dd9933; border-radius: 0 6px 6px 0;">
      <p style="margin: 0; white-space: pre-wrap; font-size: 14px; line-height: 1.7; color: #292524;">${escapeHtml(String(message))}</p>
    </div>
  `;
  const { betreff, html } = await baueMail("kontakt_eingang", { name: String(name) }, { block, impressum: false });
  await sendeMail(await vereinsAdresse(), betreff, html);
  return json({ success: true });
}, { oeffentlich: true });
