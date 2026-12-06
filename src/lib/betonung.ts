/**
 * Sternchen-Betonung in sicheres HTML.
 *
 * In Quellenangaben werden Werktitel mit Sternchen kursiv gesetzt:
 * „Vgl. *Die Nassauer Chronik*, Bd. 2“. Der Text stammt von Pflegenden und
 * landet auf öffentlichen Seiten, darf also kein eigenes HTML einschleusen.
 * Deshalb **erst maskieren, dann betonen**: Nach dem Maskieren gibt es keine
 * spitzen Klammern mehr, also entsteht nichts ausser unserem eigenen `<em>`.
 */

const ERSETZUNGEN: Record<string, string> = {
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&#39;",
};

/** Maskiert Text so, dass er als Inhalt und nicht als Auszeichnung gilt. */
export function maskiereHtml(text: string): string {
  return text.replace(/[&<>"']/g, (z) => ERSETZUNGEN[z]);
}

/**
 * Setzt `*so*` kursiv, alles andere bleibt Text.
 *
 * Das Ergebnis darf in dangerouslySetInnerHTML – es enthält ausser `<em>` und
 * `</em>` keine Auszeichnung.
 */
export function betonung(text: string | null | undefined): string {
  if (!text) return "";
  return maskiereHtml(text).replace(/\*(.+?)\*/g, "<em>$1</em>");
}
