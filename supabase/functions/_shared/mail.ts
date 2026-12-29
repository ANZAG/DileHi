// Der Versandweg für alle E-Mails der Anwendung: Hier allein entscheidet die
// Einstellung „Versandweg" zwischen Microsoft 365 und SMTP.
//
// Zugangsdaten stehen in den Secrets der Edge Functions, nicht in
// app_settings: Die Sicherung (backup-export) schreibt alle öffentlichen
// Tabellen nach GitHub, ein SMTP-Passwort läge sonst in jedem Sicherungslauf.

import { SMTPClient } from "https://deno.land/x/denomailer@1.6.0/mod.ts";
import { sendEmailViaMsGraph } from "./ms-email.ts";
import { einstellungen } from "./einstellungen.ts";
import { fehlertext } from "./http.ts";

export interface MailOptionen {
  bcc?: string | string[];
}

export interface Versandweg {
  weg: "microsoft_graph" | "smtp";
  absender: string | null;
  absenderName: string | null;
  antwortAn: string | null;
  /** Die Vereinsadresse – Empfaenger fuer alles, was an den Vorstand geht. */
  vereinsMail: string | null;
  /** Die eigene Web-Adresse, fuer Links in den Mails. */
  seite: string | null;
}

/** Liest den eingestellten Versandweg samt Absenderangaben. */
export async function versandweg(): Promise<Versandweg> {
  const s = await einstellungen();
  const angabe = (feld: string) => (s[feld] as string) || null;
  return {
    // Auch die Vorgabe, wenn die Einstellungen nicht lesbar sind: Eine nicht
    // zustellbare Einladung ist schlimmer als eine über den zweitbesten Kanal.
    weg: s.mail_transport === "smtp" ? "smtp" : "microsoft_graph",
    absender: angabe("mail_from_address"),
    absenderName: angabe("mail_from_name"),
    antwortAn: angabe("mail_reply_to"),
    vereinsMail: angabe("org_email") ?? angabe("mail_from_address"),
    seite: (angabe("website_url") ?? "").replace(/\/$/, "") || null,
  };
}

/**
 * Verschickt eine E-Mail über den eingestellten Weg.
 *
 * Wirft, wenn es nicht klappt. Die aufrufenden Funktionen entscheiden selbst,
 * ob das den ganzen Vorgang scheitern lässt (Einladung) oder nur protokolliert
 * wird (Benachrichtigung).
 */
export async function sendeMail(
  an: string,
  betreff: string,
  html: string,
  optionen?: MailOptionen
): Promise<void> {
  await mitMailversand((sende) => sende(an, betreff, html, optionen));
}

export type Senden = (
  an: string,
  betreff: string,
  html: string,
  optionen?: MailOptionen
) => Promise<void>;

/**
 * Verschickt mehrere Mails über eine Verbindung.
 *
 * Wer mehr als eine Mail verschickt, nimmt diese Klammer: Bei SMTP kostet
 * jede Verbindung einen TLS-Handschlag, und viele Anbieter begrenzen die Zahl
 * der Verbindungen je Stunde schärfer als die Zahl der Nachrichten.
 */
export async function mitMailversand<T>(arbeit: (sende: Senden) => Promise<T>): Promise<T> {
  const weg = await versandweg();

  if (weg.weg !== "smtp") {
    return await arbeit((an, betreff, html, optionen) =>
      sendEmailViaMsGraph(an, betreff, html, {
        bcc: optionen?.bcc,
        absender: weg.absender ?? undefined,
        absenderName: weg.absenderName ?? undefined,
        antwortAn: weg.antwortAn ?? undefined,
      })
    );
  }

  const { host, port, user, pass } = smtpZugang();
  const client = new SMTPClient({
    connection: {
      hostname: host,
      port,
      // 465 spricht von Anfang an verschlüsselt; 587 stuft die Bibliothek
      // selbst über STARTTLS hoch.
      tls: port === 465,
      auth: { username: user, password: pass },
    },
  });

  try {
    return await arbeit((an, betreff, html, optionen) =>
      ueberSmtp(client, weg, user, an, betreff, html, optionen)
    );
  } finally {
    // Auch im Fehlerfall schliessen: Eine offene Verbindung haelt die Funktion
    // am Leben. `close()` ist je nach innerem Client synchron oder nicht,
    // deshalb Promise.resolve.
    try {
      await Promise.resolve(client.close());
    } catch {
      // Die Nachrichten sind raus, oder der eigentliche Fehler steht schon fest.
    }
  }
}

/**
 * Liefert die Adresse, an die Post an den Verein geht.
 *
 * MS_SENDER_EMAIL gehoert zu Microsoft 365 und fehlt bei SMTP; dann gilt die
 * Vereinsadresse aus den Einstellungen.
 *
 * @throws Wenn keine von beiden hinterlegt ist.
 */
export async function vereinsAdresse(): Promise<string> {
  const weg = await versandweg();
  const adresse = Deno.env.get("MS_SENDER_EMAIL") || weg.vereinsMail;
  if (!adresse) {
    throw new Error(
      "Keine Vereinsadresse hinterlegt: Bitte unter Erscheinungsbild die E-Mail des Vereins eintragen."
    );
  }
  return adresse;
}

/** Die eigene Web-Adresse fuer Links in Mails. */
export async function seitenAdresse(): Promise<string> {
  const ausUmgebung = Deno.env.get("SITE_URL");
  if (ausUmgebung) return ausUmgebung.replace(/\/$/, "");
  const weg = await versandweg();
  if (weg.seite) return weg.seite;
  throw new Error(
    "Keine Web-Adresse hinterlegt: Bitte unter Erscheinungsbild die Website eintragen oder SITE_URL setzen."
  );
}

/** Die vier Angaben, die SMTP braucht – oder eine verständliche Fehlermeldung. */
export function smtpZugang(): { host: string; port: number; user: string; pass: string } {
  const host = Deno.env.get("SMTP_HOST");
  const port = Number(Deno.env.get("SMTP_PORT") ?? "587");
  const user = Deno.env.get("SMTP_USER");
  const pass = Deno.env.get("SMTP_PASSWORD");

  // SMTP_PORT fehlt absichtlich: 587 passt fuer praktisch jeden Anbieter.
  const fehlt = [
    host ? null : "SMTP_HOST",
    user ? null : "SMTP_USER",
    pass ? null : "SMTP_PASSWORD",
  ].filter(Boolean);

  if (fehlt.length > 0) {
    throw new Error(
      `SMTP ist als Versandweg eingestellt, aber nicht eingerichtet. Es fehlt: ${fehlt.join(", ")}.`
    );
  }
  if (!Number.isFinite(port) || port <= 0 || port > 65535) {
    throw new Error(`SMTP_PORT ist keine gültige Portnummer: ${Deno.env.get("SMTP_PORT")}`);
  }

  return { host: host!, port, user: user!, pass: pass! };
}

async function ueberSmtp(
  client: SMTPClient,
  weg: Versandweg,
  postfach: string,
  an: string,
  betreff: string,
  html: string,
  optionen?: MailOptionen
): Promise<void> {
  // Ohne Absender nimmt kein Mailserver an. Ersatzweise das Postfach – viele
  // Anbieter lassen ohnehin nur dessen Adressen zu.
  const adresse = weg.absender || postfach;
  const von = weg.absenderName ? `${weg.absenderName} <${adresse}>` : adresse;

  try {
    await client.send({
      from: von,
      to: an,
      ...(optionen?.bcc ? { bcc: optionen.bcc } : {}),
      ...(weg.antwortAn ? { replyTo: weg.antwortAn } : {}),
      subject: betreff,
      html,
      // "auto" erzeugt zusätzlich eine Nur-Text-Fassung; Nachrichten ohne
      // Textteil bewerten Spamfilter schlechter.
      content: "auto",
    });
  } catch (err) {
    throw new Error(`E-Mail-Versand über SMTP fehlgeschlagen: ${fehlertext(err)}`);
  }
}
