// Der Versandweg für alle E-Mails der Anwendung: Hier allein entscheidet die
// Einstellung „Versandweg" zwischen Microsoft 365 und SMTP.
//
// Zugangsdaten stehen in den Secrets der Edge Functions, nicht in
// app_settings: Die Sicherung (backup-export) schreibt alle öffentlichen
// Tabellen nach GitHub, ein SMTP-Passwort läge sonst in jedem Sicherungslauf.

import { SMTPClient } from "https://deno.land/x/denomailer@1.6.0/mod.ts";
import { sendEmailViaMsGraph } from "./ms-email.ts";
import { einstellungen } from "./einstellungen.ts";

export { escapeHtml } from "./ms-email.ts";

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

// Eine Minute: kurz genug, dass eine Änderung in der Verwaltung gleich greift,
// und die Abendzusammenfassung fragt nicht je Mail die Datenbank.
let gemerkt: { stand: Versandweg; bis: number } | null = null;

/** Liest den eingestellten Versandweg samt Absenderangaben. */
export async function versandweg(): Promise<Versandweg> {
  if (gemerkt && Date.now() < gemerkt.bis) return gemerkt.stand;

  const vorgabe: Versandweg = {
    weg: "microsoft_graph",
    absender: null,
    absenderName: null,
    antwortAn: null,
    vereinsMail: null,
    seite: null,
  };

  try {
    const s = await einstellungen();
    if (!s.mail_transport && !s.org_email) return vorgabe;

    const stand: Versandweg = {
      weg: s.mail_transport === "smtp" ? "smtp" : "microsoft_graph",
      absender: (s.mail_from_address as string) || null,
      absenderName: (s.mail_from_name as string) || null,
      antwortAn: (s.mail_reply_to as string) || null,
      vereinsMail: (s.org_email as string) || (s.mail_from_address as string) || null,
      seite: ((s.website_url as string) || "").replace(/\/$/, "") || null,
    };

    gemerkt = { stand, bis: Date.now() + 60_000 };
    return stand;
  } catch {
    // Nicht lesbar: Microsoft 365 als Vorgabe – eine nicht zustellbare
    // Einladung ist schlimmer als eine über den zweitbesten Kanal.
    return vorgabe;
  }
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
    const grund = err instanceof Error ? err.message : String(err);
    throw new Error(`E-Mail-Versand über SMTP fehlgeschlagen: ${grund}`);
  }
}
