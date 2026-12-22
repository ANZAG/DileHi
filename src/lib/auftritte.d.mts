// Typen zu auftritte.mjs. Die Datei selbst ist JavaScript, damit Node sie
// beim Bauen ohne Übersetzer lesen kann (scripts/vorabSeiten.mjs).

/** Ein früherer Auftritt, wie er im Baustein „Auftritte“ steht. */
export interface Auftritt {
  /** Ein oder mehrere Jahre, frei geschrieben: „2018, 2019“. */
  jahre?: string;
  /** Die Veranstaltung, z. B. „Burgfest Frauenstein“. */
  titel?: string;
  ort?: string;
  /** Wer eingeladen hat. Bleibt beim Übersetzen, wie er ist. */
  name?: string;
  /** Website des Veranstalters. */
  ziel?: string;
  /** Was der Verein dort gezeigt hat. */
  text?: string;
}

export interface Verein {
  org_name?: string | null;
  website_url?: string | null;
}

export function jahreIn(angabe: string | null | undefined): string[];
export function veranstalterAdresse(ziel: string | null | undefined): string | undefined;
export function auftritteAlsDaten(
  auftritte: Auftritt[] | null | undefined,
  verein: Verein | null | undefined,
  seitenAdresse?: string,
): Record<string, unknown> | undefined;
export function auftritteDerSeite(daten: unknown): Auftritt[];

/** Ein vergangener Termin aus dem Kalender, der als Auftritt zählt. */
export interface AuftrittTermin {
  title: string;
  start_date: string;
  location?: string | null;
  veranstalter?: string | null;
  veranstalter_url?: string | null;
}

export function auftritteAusTerminen(termine: AuftrittTermin[] | null | undefined): Auftritt[];
export function auftritteZusammenfuehren(
  kalender: Auftritt[] | null | undefined,
  hand: Auftritt[] | null | undefined,
): Auftritt[];
export function auftritteEinsetzen<D>(daten: D, termine: AuftrittTermin[] | null | undefined): D;
