/** Ein Betrag ohne Währung: „1.234,50“. */
export function betragDe(betrag: number): string {
  return Number(betrag).toLocaleString("de-DE", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

/** Ein Betrag in Euro: „1.234,50 €“, ohne Umbruch vor dem Zeichen. */
export function euro(betrag: number): string {
  return `${betragDe(betrag)}\u00A0€`;
}
