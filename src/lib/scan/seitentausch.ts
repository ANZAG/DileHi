/**
 * Einzelne Seiten einer Quelle neu fotografieren: Eingabe der Seitenzahlen
 * und was der Scanner dafür einstellt.
 */

/** Mehr Seiten auf einmal sind kein Austausch mehr, sondern ein neuer Scan. */
export const TAUSCH_MAX = 200;

/**
 * Liest Seitenzahlen, wie man sie tippt: „26“, „26, 38“, „26 38“ oder
 * „26-28“. Die Reihenfolge bleibt, doppelte fallen weg.
 *
 * @returns Die Seiten oder `null`, wenn etwas keine Seitenzahl ist.
 */
export function seitenLesen(text: string): number[] | null {
  // Punkt auch: Die Zifferntastatur am Handy hat oft kein Komma.
  const teile = text.split(/[\s,;.]+/).filter(Boolean);
  if (!teile.length) return null;
  const seiten: number[] = [];
  for (const t of teile) {
    const bereich = /^(\d+)\s*[-–]\s*(\d+)$/.exec(t);
    if (bereich) {
      const von = Number(bereich[1]), bis = Number(bereich[2]);
      if (von < 1 || bis < von || bis - von >= TAUSCH_MAX) return null;
      for (let n = von; n <= bis; n++) seiten.push(n);
    } else if (/^\d+$/.test(t) && Number(t) >= 1) {
      seiten.push(Number(t));
    } else {
      return null;
    }
  }
  const einmal = [...new Set(seiten)];
  return einmal.length <= TAUSCH_MAX ? einmal : null;
}

/** „Seite 26“, „Seite 26 und 38“, „Seite 26, 27 und 38“. */
export function seitenText(seiten: number[]): string {
  if (seiten.length <= 1) return `Seite ${seiten[0] ?? ""}`.trim();
  return `Seite ${seiten.slice(0, -1).join(", ")} und ${seiten[seiten.length - 1]}`;
}

/**
 * Doppelseiten nur, wenn die Seiten paarweise nebeneinander liegen (26/27,
 * 38/39) – sonst käme aus einem Foto eine Seite zu viel.
 */
export function doppelseitenFuer(seiten: number[]): boolean {
  if (seiten.length < 2 || seiten.length % 2) return false;
  for (let i = 0; i < seiten.length; i += 2) if (seiten[i + 1] !== seiten[i] + 1) return false;
  return true;
}

/**
 * Die Seiten, die der Server zum Nachfotografieren vorschlägt, kurz: „S. 26,
 * 38 unscharf · S. 41 steht auf dem Kopf“.
 */
export function nachfotografierenText(liste: { seite: number; grund: "unscharf" | "kopf" }[]): string {
  const teil = (grund: "unscharf" | "kopf", wort: string) => {
    const seiten = liste.filter((x) => x.grund === grund).map((x) => x.seite).sort((a, b) => a - b);
    return seiten.length ? `S. ${seiten.join(", ")} ${wort}` : null;
  };
  return [teil("unscharf", "unscharf"), teil("kopf", "steht auf dem Kopf")].filter(Boolean).join(" · ");
}
