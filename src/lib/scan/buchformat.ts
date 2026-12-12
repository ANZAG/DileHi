/**
 * Das Format des Buches aus den Seitenbildern.
 *
 * Eine fotografierte Seite kommt oft seitlich gestaucht oder gestreckt aus
 * der Aufbereitung: Eine gewölbte Seite wirkt zum Bund hin schmaler, ein
 * Zuschnitt bis an den Fotorand breiter. Der Zuschnitt selbst ist dabei
 * vollständig – der Satzspiegel nimmt auf jeder Seite denselben Anteil der
 * Breite ein. Solche Seiten dürfen deshalb auf das Format des Buches gezogen
 * werden; dann haben Seiten und Schrift überall dieselben Proportionen.
 *
 * Was weit davon abweicht (eine Karte zum Ausklappen, ein quer liegendes
 * Blatt), ist eine bewusste Ausnahme und bleibt, wie es ist.
 */

/** So weit (als Faktor) darf eine Seite vom Buchformat abweichen und wird noch darauf gezogen. */
export const FORMAT_SPIELRAUM = 1.25;

interface Groesse {
  breite: number;
  hoehe: number;
}

function median(werte: number[]): number {
  const s = [...werte].sort((a, b) => a - b);
  const mitte = Math.floor(s.length / 2);
  return s.length % 2 ? s[mitte] : (s[mitte - 1] + s[mitte]) / 2;
}

/**
 * Seitenverhältnis (Höhe durch Breite) des Buches: der Median der
 * hochkanten Seiten.
 *
 * @returns `null`, solange es keine hochkante Seite gibt.
 */
export function buchVerhaeltnis(seiten: Groesse[]): number | null {
  const hoch = seiten.filter((s) => s.breite > 0 && s.hoehe >= s.breite);
  return hoch.length ? median(hoch.map((s) => s.hoehe / s.breite)) : null;
}

/** Ob eine Seite auf das Buchformat gezogen wird – nein bei Querformat und bei grosser Abweichung. */
export function aufsFormat(seite: Groesse, verhaeltnis: number | null): boolean {
  if (!verhaeltnis || seite.breite <= 0 || seite.hoehe < seite.breite) return false;
  const faktor = seite.hoehe / seite.breite / verhaeltnis;
  return faktor <= FORMAT_SPIELRAUM && faktor >= 1 / FORMAT_SPIELRAUM;
}
