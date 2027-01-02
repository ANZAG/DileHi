import { type Brettspiel, type Farbe, type Lage, type Zug } from "./typen";

const GEWONNEN = 100_000;

/** Kann mitten in einem Zug auch aufgehört werden, gehört das zu den Möglichkeiten. */
const folgen = (spiel: Brettspiel, lage: Lage): { zug: Zug | null; lage: Lage }[] => [
  // Wer zuerst ansieht, was schlägt, kann viel mehr Zweige früh abschneiden.
  ...[...spiel.zuege(lage)].sort((a, b) => (b.schlaegt ? 1 : 0) - (a.schlaegt ? 1 : 0)).map((zug) => ({ zug, lage: spiel.ziehe(lage, zug) })),
  ...(lage.springt && spiel.aufhoeren ? [{ zug: null, lage: spiel.aufhoeren(lage) }] : []),
];

function wertung(spiel: Brettspiel, lage: Lage, fuer: Farbe, tiefe: number, alpha: number, beta: number): number {
  const ausgang = spiel.ausgang(lage);
  // Ein früher Sieg zählt mehr als ein später, eine späte Niederlage ist besser als eine frühe.
  if (ausgang) return ausgang.sieger === null ? 0 : (ausgang.sieger === fuer ? 1 : -1) * (GEWONNEN + tiefe);
  // Was der nächste Wurf bringt, weiß niemand; hier endet die Rechnung.
  const mussWerfen = spiel.wuerfel && !spiel.zuege(lage).length;
  if (tiefe <= 0 || mussWerfen) return spiel.wert(lage, fuer);
  const ich = lage.dran === fuer;
  let beste = ich ? -Infinity : Infinity;
  for (const { lage: danach } of folgen(spiel, lage)) {
    const w = wertung(spiel, danach, fuer, tiefe - 1, alpha, beta);
    beste = ich ? Math.max(beste, w) : Math.min(beste, w);
    if (ich) alpha = Math.max(alpha, beste);
    else beta = Math.min(beta, beste);
    if (beta <= alpha) break;
  }
  return beste;
}

/**
 * Was der Gegner am Gerät tut: der beste Zug, den er mit wenigen Zügen Voraussicht findet.
 *
 * @param zufall Entscheidet zwischen gleich guten Zügen; 0 bis 1.
 * @returns Die Lage nach seinem halben Zug, oder dieselbe Lage, wenn er nichts tun kann.
 */
export function rechnerzug(spiel: Brettspiel, lage: Lage, zufall: () => number = Math.random): Lage {
  const moeglich = folgen(spiel, lage);
  if (!moeglich.length) return lage;
  let beste = -Infinity;
  let gleichGut: Lage[] = [];
  for (const { lage: danach } of moeglich) {
    const w = wertung(spiel, danach, lage.dran, spiel.tiefe - 1, beste === -Infinity ? -Infinity : beste - 1, Infinity);
    if (w > beste) [beste, gleichGut] = [w, [danach]];
    else if (w === beste) gleichGut.push(danach);
  }
  return gleichGut[Math.floor(zufall() * gleichGut.length)];
}
