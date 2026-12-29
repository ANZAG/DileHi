// Die Vereinsangaben, wie sie E-Mails und der Aufnahmeantrag brauchen –
// aus app_settings, damit jede Installation ihre eigenen Angaben verschickt.

import { dienstzugang } from "./datenbank.ts";
import { eineMinute } from "./merken.ts";

export interface Einstellungen {
  [feld: string]: unknown;
}

const zeileLesen = eineMinute(async (): Promise<Einstellungen> => {
  const { data, error } = await dienstzugang().from("app_settings").select("*").maybeSingle();
  if (error) throw new Error(error.message);
  return (data ?? {}) as Einstellungen;
});

/**
 * Liest die Zeile aus app_settings, eine Minute lang gemerkt.
 *
 * Ist sie nicht lesbar, greifen die Vorgaben unten: Eine Mail ohne
 * Vereinsnamen ist besser als gar keine.
 */
export const einstellungen = (): Promise<Einstellungen> => zeileLesen().catch(() => ({}));

const text = (wert: unknown, vorgabe = ""): string =>
  typeof wert === "string" && wert.trim() ? wert.trim() : vorgabe;

export interface Marke {
  name: string;
  kurz: string;
  tagline: string;
  strasse: string;
  ort: string;
  mail: string;
  telefon: string;
  web: string;
  /** Vereinsfarbe als Hex – Balken, Knoepfe und Links in den Mails. */
  farbe: string;
  /** Der dunkle Ton – Ueberschriften und der Kopf des Aufnahmeantrags. */
  dunkel: string;
  /** Pfad des Logos im Speicher, falls hinterlegt. */
  logoPfad: string;
}

/**
 * Vereinsangaben in der Form, die Mail und PDF brauchen.
 *
 * Die Vorgaben sind bewusst allgemein und nicht unsere Daten: Faellt die
 * Abfrage aus, soll dort „Verein" stehen und nicht der Name eines fremden
 * Vereins.
 */
export async function marke(): Promise<Marke> {
  const s = await einstellungen();
  const plz = text(s.org_zip);
  const stadt = text(s.org_city);
  return {
    name: text(s.org_name, "Verein"),
    kurz: text(s.org_short_name, text(s.org_name, "Verein")),
    tagline: text(s.org_tagline),
    strasse: text(s.org_street),
    ort: [plz, stadt].filter(Boolean).join(" "),
    mail: text(s.org_email, text(s.mail_from_address)),
    telefon: text(s.org_phone),
    web: text(s.website_url).replace(/\/$/, ""),
    farbe: text(s.color_primary, "#dd9933"),
    dunkel: text(s.color_dark, "#1c1917"),
    logoPfad: text(s.logo_path),
  };
}

/** Die Anschrift in einer Zeile, wie sie unter jede Mail gehoert. */
export function anschrift(m: Marke): string {
  return [m.name, m.strasse, m.ort].filter(Boolean).join(" · ");
}
