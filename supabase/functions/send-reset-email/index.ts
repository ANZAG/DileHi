import { Abweisung, bediene, json } from "../_shared/http.ts";
import { dienstzugang } from "../_shared/datenbank.ts";
import { absenderAdresse, anfrageErlaubt, kontoZurAdresse, passwortLink } from "../_shared/konto.ts";
import { sendeMail } from "../_shared/mail.ts";
import { baueMail } from "../_shared/vorlagen.ts";

/**
 * „Passwort vergessen“: schickt den Link zum Zurücksetzen.
 *
 * Die Antwort ist immer dieselbe – ob es das Konto gibt, die Bremse greift
 * oder der Versand scheitert, erfährt der Aufrufer nicht.
 */
bediene("send-reset-email", async (req) => {
  const { email } = await req.json().catch(() => ({}));
  if (!email || typeof email !== "string") throw new Abweisung("E-Mail erforderlich", 400);
  try {
    await linkSchicken(req, email);
  } catch (fehler) {
    console.error("send-reset-email:", fehler);
  }
  return json({ success: true });
}, { oeffentlich: true });

async function linkSchicken(req: Request, email: string): Promise<void> {
  const admin = dienstzugang();
  const darf = email.length <= 320
    && await anfrageErlaubt(admin, "reset", absenderAdresse(req), 10)
    && await anfrageErlaubt(admin, "reset-adresse", email.trim().toLowerCase(), 3);
  if (!darf) return;

  const konto = await kontoZurAdresse(admin, email);
  if (!konto?.email) return;
  const { link } = await passwortLink(admin, "recovery", konto.email);
  const { betreff, html } = await baueMail("passwort_vergessen", {}, { knopfZiel: link });
  await sendeMail(konto.email, betreff, html);
}
