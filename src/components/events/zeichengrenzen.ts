/**
 * Höchstlängen im Formular einer Veranstaltung.
 *
 * Die Datenbank prüft sie nicht; ein älterer, längerer Eintrag lässt sich
 * deshalb weiter speichern und nur nicht verlängern.
 */
export const TERMIN_GRENZEN = {
  titel: 120,
  ort: 200,
  beschreibung: 5000,
  veranstalter: 200,
  veranstalterAdresse: 500,
} as const;

/** Ab diesem Anteil der Grenze erscheint die Zeichenanzeige. */
const AB_ANTEIL = 0.8;

/**
 * Text der Zeichenanzeige unter einem Feld – erst nahe der Grenze, damit
 * kurze Eingaben nicht von einer Zahl begleitet werden, die niemand braucht.
 *
 * @returns z. B. „100 von 120 Zeichen“, oder `null`, solange die Eingabe weit
 *   unter der Grenze liegt.
 */
export function zeichenAnzeige(laenge: number, grenze: number): string | null {
  if (laenge < Math.ceil(grenze * AB_ANTEIL)) return null;
  return `${laenge.toLocaleString("de-DE")} von ${grenze.toLocaleString("de-DE")} Zeichen`;
}
