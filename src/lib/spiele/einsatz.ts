import type { Brettart } from "./bretter";
import { andere, type Brettspiel, type Farbe, type Lage } from "./typen";

/** Der Spieltisch für zwei, die Spielmünzen setzen. Sie haben keinen Wert und gelten nur, solange die Seite offen ist. */
export interface Tisch<S extends string> {
  /** Was jeder noch im Beutel hat. */
  beutel: Record<S, number>;
  /** Was jeder schon auf den Tisch gelegt hat. */
  liegt: Record<S, number>;
  /** Einer hat erhöht, der andere muss mitgehen oder aufgeben. */
  gebot?: { von: S; mehr: number };
}

export const IM_BEUTEL = 20;
const HOECHSTER_ERSTER_EINSATZ = 5;

type Paar<S extends string> = readonly [S, S];
const gegenueber = <S extends string>([a, b]: Paar<S>, wer: S): S => (wer === a ? b : a);
const beide = <S extends string>([a, b]: Paar<S>, was: (wer: S) => number) => ({ [a]: was(a), [b]: was(b) }) as Record<S, number>;

export const leererTisch = <S extends string>(spieler: Paar<S>, beutel: Record<S, number> = beide(spieler, () => IM_BEUTEL)): Tisch<S> => ({ beutel, liegt: beide(spieler, () => 0) });

/** Alles, was auf dem Tisch liegt. */
export const aufDemTisch = <S extends string>(tisch: Tisch<S>): number => (Object.values(tisch.liegt) as number[]).reduce((a, b) => a + b, 0);

/**
 * Wie viel einer höchstens setzen darf: nie mehr, als der andere halten kann, und
 * beim Nachsetzen höchstens so viel, wie schon auf dem Tisch liegt.
 */
export function hoechstens<S extends string>(tisch: Tisch<S>, spieler: Paar<S>, wer: S): number {
  const schuldig = tisch.gebot && tisch.gebot.von !== wer ? tisch.gebot.mehr : 0;
  const grenze = aufDemTisch(tisch) ? aufDemTisch(tisch) + schuldig : HOECHSTER_ERSTER_EINSATZ;
  return Math.max(0, Math.min(grenze, tisch.beutel[wer] - schuldig, tisch.beutel[gegenueber(spieler, wer)]));
}

const lege = <S extends string>(tisch: Tisch<S>, wer: S, wieViel: number): Tisch<S> => ({
  ...tisch, beutel: { ...tisch.beutel, [wer]: tisch.beutel[wer] - wieViel }, liegt: { ...tisch.liegt, [wer]: tisch.liegt[wer] + wieViel },
});

/** Setzt oder setzt nach; der andere ist gefragt. Steht noch ein Gebot von ihm offen, gilt es damit als gehalten. */
export function biete<S extends string>(tisch: Tisch<S>, von: S, mehr: number): Tisch<S> {
  const gehalten = tisch.gebot && tisch.gebot.von !== von ? haltMit(tisch, von) : tisch;
  return { ...lege(gehalten, von, mehr), gebot: { von, mehr } };
}

/** Geht mit: legt dasselbe dazu. */
export const haltMit = <S extends string>(tisch: Tisch<S>, wer: S): Tisch<S> => ({ ...lege(tisch, wer, tisch.gebot?.mehr ?? 0), gebot: undefined });

/**
 * Räumt den Tisch.
 *
 * @param sieger Bekommt alles; `null` gibt jedem seinen Einsatz zurück.
 */
export function zahleAus<S extends string>(tisch: Tisch<S>, spieler: Paar<S>, sieger: S | null): Tisch<S> {
  const alles = aufDemTisch(tisch);
  return leererTisch(spieler, beide(spieler, (wer) => tisch.beutel[wer] + (sieger === null ? tisch.liegt[wer] : sieger === wer ? alles : 0)));
}

/** Verteilt beim Panquist: Der Sieger bekommt so viel, wie sein Wurf bringt, den Rest nimmt zurück, wer gesetzt hat. */
export function zahleAnteil<S extends string>(tisch: Tisch<S>, spieler: Paar<S>, sieger: S, ertrag: number): Tisch<S> {
  const gewinn = Math.min(ertrag, aufDemTisch(tisch));
  const gesetzt = spieler.find((wer) => tisch.liegt[wer]) ?? sieger;
  return leererTisch(spieler, beide(spieler, (wer) => tisch.beutel[wer] + (wer === sieger ? gewinn : 0) + (wer === gesetzt ? aufDemTisch(tisch) - gewinn : 0)));
}

/** Einer allein stellt den ganzen Einsatz auf; niemand muss mitgehen. */
export const stelleAuf = <S extends string>(tisch: Tisch<S>, wer: S, wieViel: number): Tisch<S> => lege(tisch, wer, Math.min(wieViel, tisch.beutel[wer]));

const SICHER = 0.68;
const UNVERZAGT = 0.06;
/** So oft setzt das Gerät wirklich nach, wenn es könnte; sonst fragte es in jedem Zug. */
const WIE_OFT = 0.3;

/**
 * Was das Gerät zu einem Gebot sagt. Es geht mit, wenn sich das bei seinen
 * Aussichten lohnt, und erhöht selbst, wenn es sich sicher fühlt.
 *
 * @param chance Wie wahrscheinlich das Gerät gewinnt, 0 bis 1.
 * @returns `null` gibt auf, sonst so viele Münzen legt es über das Gebot hinaus dazu.
 */
export function geraetAntwortet<S extends string>(tisch: Tisch<S>, spieler: Paar<S>, geraet: S, chance: number, zufall: () => number = Math.random): number | null {
  const mehr = tisch.gebot?.mehr ?? 0;
  const noetig = mehr / (aufDemTisch(tisch) + mehr);
  if (chance + UNVERZAGT < noetig) return null;
  return geraetSetzt(tisch, spieler, geraet, chance, zufall);
}

/** Wie viele Münzen das Gerät von sich aus setzen will; 0 heißt: keine. */
export function geraetSetzt<S extends string>(tisch: Tisch<S>, spieler: Paar<S>, geraet: S, chance: number, zufall: () => number = Math.random): number {
  const grenze = hoechstens(tisch, spieler, geraet);
  if (!aufDemTisch(tisch)) return Math.min(grenze, 1 + Math.floor(zufall() * 3));
  return chance > SICHER && zufall() < WIE_OFT ? Math.min(grenze, 1 + Math.floor(zufall() * Math.ceil(grenze / 2))) : 0;
}

/** Wie weit der Wert einer Stellung auf diesem Brett üblicherweise streut, ermittelt an Partien des Geräts gegen sich selbst. */
const SPANNE: Partial<Record<Brettart, number>> = { "muehle-klein": 60, muehle: 160, alquerque: 380, zabel: 70, "zabel-28": 17, schach: 900, kurier: 900, "schach-12": 900 };

/** Wie wahrscheinlich eine Farbe in einem Brettspiel zu zweit gewinnt, geschätzt nach der Stellung; 0 bis 1. */
export function brettaussicht(spiel: Brettspiel, lage: Lage, fuer: Farbe): number {
  const vorsprung = spiel.wert(lage, fuer) - spiel.wert(lage, andere(fuer));
  return 1 / (1 + Math.exp(-vorsprung / (spiel.spanne ?? SPANNE[spiel.brett] ?? Infinity)));
}
