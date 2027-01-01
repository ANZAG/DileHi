/** Ein Betrag ohne Währung: „1.234,50“. */
export function betragDe(betrag: number): string {
  return Number(betrag).toLocaleString("de-DE", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

/** Ein Betrag in Euro: „1.234,50 €“, ohne Umbruch vor dem Zeichen. */
export function euro(betrag: number): string {
  return `${betragDe(betrag)}\u00A0€`;
}

/** Ein runder Betrag ohne Nachkommastellen: „36 €“, sonst „18,50 €“. */
export const euroKurz = (betrag: number) =>
  `${betrag.toLocaleString("de-DE", { minimumFractionDigits: betrag % 1 ? 2 : 0, maximumFractionDigits: 2 })}\u00A0€`;

/** Ein Betrag für Maschinen, etwa den Überweisungscode: „1234.50“. */
export const betragMitPunkt = (betrag: number): string => betrag.toFixed(2);

/** „1.234“: Der Punkt trennt Tausender, nicht Nachkommastellen. */
const NUR_TAUSENDER = /^[1-9]\d{0,2}(\.\d{3})+$/;

/**
 * Die Zahl aus einem Eingabefeld, deutsch oder mit Dezimalpunkt geschrieben:
 * „1.234,50“, „1.234“, „12,5“ und „12.50“.
 *
 * @returns `NaN`, wenn dort keine Zahl steht.
 */
export function zahlAus(eingabe: string): number {
  const text = eingabe.trim();
  if (!text) return NaN;
  return Number(text.includes(",") || NUR_TAUSENDER.test(text) ? text.replace(/\./g, "").replace(",", ".") : text);
}

/** Rundet auf ganze Cent. */
export const aufCent = (betrag: number): number => Math.round(betrag * 100) / 100;
