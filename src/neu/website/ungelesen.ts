/** Zählt die Texte einer Seite, die im Editor noch als nicht gelesen markiert sind. */
export function zaehleUngelesen(wert: unknown): number {
  if (Array.isArray(wert)) return wert.reduce<number>((n, w) => n + zaehleUngelesen(w), 0);
  if (!wert || typeof wert !== "object") return 0;
  return Object.entries(wert).reduce((n, [feld, w]) => n + (feld === "durchsehen" && w === true ? 1 : zaehleUngelesen(w)), 0);
}
