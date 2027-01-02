import { OHNE_GEDRAENGE, ZABEL, brettVon, type Brettart, type Hausbrett } from "./bretter";
import { HAND, WARTET, WEG, ZIEL, andere, type Farbe, type Stein } from "./typen";

/** Höhe der Ablage über und unter dem Brett, in Millimetern. */
export const ablagehoehe = (brett: Brettart): number => 2 * brettVon(brett).stein + 6;

/** Was auf einem anderen Stein liegt, ragt ein wenig hervor. */
const OBENAUF = 2.4;

/** Liegt ein Stein neben dem Brett, in der Hand oder geschlagen? */
export const liegtDaneben = (s: Stein): boolean => s.ort === HAND || s.ort === WEG || s.ort === ZIEL;

const AUSSEN_OHNE_RAND: readonly Brettart[] = ["welt", "planeten", "sphaeren", "platz", "tisch"];
/** Liegen Steine über und unter dem Brett? Runde Bretter haben dafür Platz in den Ecken oder brauchen keinen. */
export const hatRand = (art: Brettart): boolean => !AUSSEN_OHNE_RAND.includes(art);
/** Ist dieser Stein zu sehen? Ohne Ablage ist ein geschlagener einfach fort. */
export const istZuSehen = (art: Brettart, s: Stein): boolean => !liegtDaneben(s) || hatRand(art) || !!brettVon(art).ablagen;

/** Geschlagene Steine warten in der Mitte, jede Farbe auf ihrer Seite. */
function wartelage(art: Brettart, farbe: Farbe, i: number) {
  const { breite, hoehe, stein, ablagen } = brettVon(art);
  const eigene = ablagen?.[farbe];
  if (!eigene) return { x: breite / 2, y: hoehe / 2 + (farbe === "hell" ? 1 : -1) * (stein + 2 + i * stein) };
  return { x: breite / 2 + Math.sign(eigene.x - breite / 2) * (stein + 3 + i * stein), y: hoehe / 2 + Math.sign(eigene.y - hoehe / 2) * (stein + 3) };
}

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
      const eigene = brett.ablagen?.[farbe];
      if (amRand && eigene) lagen.set(s.id, { x: eigene.x + i * eigene.schritt[0], y: eigene.y + i * eigene.schritt[1] });
      else if (amRand) {
        const wessen = ort === WEG ? andere(farbe) : farbe;
        lagen.set(s.id, { x: ort === HAND ? r + 2 + i * platz : brett.breite - r - 2 - i * platz, y: ablage(wessen) });
      } else if (ort === WARTET) lagen.set(s.id, wartelage(art, farbe, i));
      else {
        const punkt = brett.punkte.get(ort.replace(/\+$/, ""))!;
        if (!punkt.innen) return lagen.set(s.id, punkt);
        const abstand = Math.min(2 * r, (2 * r * OHNE_GEDRAENGE[art as Hausbrett]) / gruppe.length);
        const vom = paarweise ? r + (ort.endsWith("+") ? 2 * r + 2 : i * OBENAUF) : r + i * abstand;
        return lagen.set(s.id, { x: punkt.x + punkt.innen[0] * vom, y: punkt.y + punkt.innen[1] * vom });
      }
    });
  }
  return lagen;
}

/** Ein Dreieck des Wurfzabelbretts als Eckpunkte für SVG. */
export function dreieck(art: "zabel" | "zabel-28", haus: string): string {
  const brett = brettVon(art);
  const { x, y, innen } = brett.punkte.get(haus)!;
  const spitze = y + innen![1] * 2 * brett.stein * OHNE_GEDRAENGE[art];
  return `${x - ZABEL.haus / 2 + 0.6},${y} ${x + ZABEL.haus / 2 - 0.6},${y} ${x},${spitze}`;
}
