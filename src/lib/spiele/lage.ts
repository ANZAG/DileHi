import { ZABEL, brettVon, type Brettart } from "./bretter";
import { HAND, WARTET, WEG, ZIEL, andere, type Farbe, type Stein } from "./typen";

/** Höhe der Ablage über und unter dem Brett, in Millimetern. */
export const ablagehoehe = (brett: Brettart): number => 2 * brettVon(brett).stein + 6;

/** So viele Steine stehen auf einem Haus nebeneinander, bevor sie zusammenrücken. */
const OHNE_GEDRAENGE = 5;
/** Was auf einem anderen Stein liegt, ragt ein wenig hervor. */
const OBENAUF = 2.4;

/** Liegt ein Stein neben dem Brett, in der Hand oder geschlagen? */
export const liegtDaneben = (s: Stein): boolean => s.ort === HAND || s.ort === WEG || s.ort === ZIEL;

/**
 * Wo jeder Stein gezeichnet wird, in Millimetern. Oben liegt die Ablage von
 * Dunkel, unten die von Hell: links, was noch in der Hand ist, rechts, was der
 * Spieler genommen oder hinausgewürfelt hat.
 *
 * @param paarweise Die zwei Steine eines Hauses liegen aufeinander statt nebeneinander.
 */
export function steinlagen(art: Brettart, steine: readonly Stein[], paarweise = false): Map<string, { x: number; y: number; dreh?: number }> {
  const brett = brettVon(art);
  const r = brett.stein;
  const jeOrt = new Map<string, Stein[]>();
  for (const s of steine) {
    const ort = s.ort === HAND || s.ort === WARTET || s.ort === WEG || s.ort === ZIEL ? `${s.ort} ${s.farbe}` : s.ort;
    jeOrt.set(ort, [...(jeOrt.get(ort) ?? []), s]);
  }
  const lagen = new Map<string, { x: number; y: number; dreh?: number }>();
  const ablage = (farbe: Farbe) => (farbe === "hell" ? brett.hoehe + ablagehoehe(art) / 2 : -ablagehoehe(art) / 2);
  for (const gruppe of jeOrt.values()) {
    const [{ ort, farbe }] = gruppe;
    const amRand = ort === HAND || ort === WEG || ort === ZIEL;
    const platz = Math.min(2 * r + 1, (brett.breite * 0.46 - 2 * r) / Math.max(1, gruppe.length - 1));
    gruppe.forEach((s, i) => {
      if (amRand) {
        const wessen = ort === WEG ? andere(farbe) : farbe;
        lagen.set(s.id, { x: ort === HAND ? r + 2 + i * platz : brett.breite - r - 2 - i * platz, y: ablage(wessen) });
      } else if (ort === WARTET) lagen.set(s.id, { x: brett.breite / 2, y: brett.hoehe / 2 + (farbe === "hell" ? 1 : -1) * (r + 2 + i * r) });
      else {
        const punkt = brett.punkte.get(ort.replace(/\+$/, ""))!;
        if (art !== "zabel") return lagen.set(s.id, punkt);
        const nachInnen = punkt.y > brett.hoehe / 2 ? -1 : 1;
        const abstand = Math.min(2 * r, (2 * r * OHNE_GEDRAENGE) / gruppe.length);
        const vom = paarweise ? r + (ort.endsWith("+") ? 2 * r + 2 : i * OBENAUF) : r + i * abstand;
        return lagen.set(s.id, { x: punkt.x, y: punkt.y + nachInnen * vom });
      }
    });
  }
  return lagen;
}

/** Ein Dreieck des Wurfzabelbretts als Eckpunkte für SVG. */
export function dreieck(haus: number): string {
  const brett = brettVon("zabel");
  const { x, y } = brett.punkte.get(String(haus))!;
  const spitze = y + (y > brett.hoehe / 2 ? -1 : 1) * 2 * brett.stein * OHNE_GEDRAENGE;
  return `${x - ZABEL.haus / 2 + 0.6},${y} ${x + ZABEL.haus / 2 - 0.6},${y} ${x},${spitze}`;
}
