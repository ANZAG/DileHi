/** Die beiden, die würfeln; gespielt wird an einem Gerät. */
export type Werfer = "erster" | "zweiter";

export const WERFER: Record<Werfer, string> = { erster: "Erster", zweiter: "Zweiter" };
const andererWerfer = (w: Werfer): Werfer => (w === "erster" ? "zweiter" : "erster");
const summe = (augen: readonly number[]) => augen.reduce((a, b) => a + b, 0);

/** Der Stand eines Würfelspiels nach dem letzten Wurf. */
export interface Wuerfelstand {
  dran: Werfer;
  /** So viele Würfel fallen als Nächstes. */
  anzahl: number;
  /** Was auf dem Tisch liegt. */
  liegt: readonly number[];
  /** Die Zahl, auf die jeder wartet. */
  chance: Partial<Record<Werfer, number>>;
  punkte: Partial<Record<Werfer, number>>;
  meldung: string;
  /** Wer gewonnen hat; `null` ist unentschieden. */
  sieger?: Werfer | null;
}

export interface Wuerfelspiel {
  anfang: (beginnt: Werfer) => Wuerfelstand;
  wirf: (stand: Wuerfelstand, augen: number[]) => Wuerfelstand;
}

const leer = (dran: Werfer, anzahl: number, meldung: string): Wuerfelstand => ({ dran, anzahl, liegt: [], chance: {}, punkte: {}, meldung });
const gewinnt = (stand: Wuerfelstand, sieger: Werfer, warum: string): Wuerfelstand => ({ ...stand, sieger, meldung: `${warum} ${WERFER[sieger]} gewinnt.` });

/** Die meisten Augen mit drei Würfeln. */
const meistwurf: Wuerfelspiel = {
  anfang: (dran) => leer(dran, 3, `${WERFER[dran]} wirft alle drei Würfel.`),
  wirf: (stand, augen) => {
    const ich = stand.dran;
    const du = andererWerfer(ich);
    const neu = { ...stand, liegt: augen, punkte: { ...stand.punkte, [ich]: summe(augen) } };
    const gegen = stand.punkte[du];
    if (gegen === undefined) return { ...neu, dran: du, meldung: `${WERFER[ich]} hat ${summe(augen)} Augen. Jetzt ${WERFER[du]}.` };
    if (gegen === summe(augen)) return { ...neu, punkte: {}, dran: du, meldung: `Beide haben ${gegen} Augen. Werft noch einmal.` };
    return gewinnt(neu, summe(augen) > gegen ? ich : du, `${summe(augen)} gegen ${gegen}.`);
  },
};

/** Mit zwei Würfeln genau so viel wie mit dem ersten. */
const einsWieZwei: Wuerfelspiel = {
  anfang: (dran) => leer(dran, 1, `${WERFER[dran]} wirft einen Würfel.`),
  wirf: (stand, augen) => {
    const ich = stand.dran;
    if (stand.anzahl === 1) {
      const neu = { ...stand, liegt: augen, chance: { [ich]: augen[0] } };
      return augen[0] === 1 ? gewinnt(neu, ich, "Eine Eins gewinnt sofort.") : { ...neu, anzahl: 2, meldung: `Jetzt die beiden anderen: Zusammen müssen sie ${augen[0]} ergeben.` };
    }
    const zahl = stand.chance[ich]!;
    const neu = { ...stand, liegt: [zahl, ...augen] };
    if (summe(augen) === zahl) return gewinnt(neu, ich, `${augen.join(" und ")} sind ${zahl}.`);
    const du = andererWerfer(ich);
    return { ...neu, anzahl: 1, chance: {}, dran: du, meldung: `${augen.join(" und ")} sind ${summe(augen)}, nicht ${zahl}. Jetzt ${WERFER[du]}.` };
  },
};

/** Erst ein Pasch mit zwei Würfeln, dann der dritte dazu. */
const riffa: Wuerfelspiel = {
  anfang: (dran) => leer(dran, 2, `${WERFER[dran]} wirft zwei Würfel, bis beide gleich sind.`),
  wirf: (stand, augen) => {
    const ich = stand.dran;
    const du = andererWerfer(ich);
    if (stand.anzahl === 2) {
      return augen[0] === augen[1]
        ? { ...stand, liegt: augen, anzahl: 1, meldung: `Pasch! Jetzt wirft ${WERFER[ich]} den dritten Würfel dazu.` }
        : { ...stand, liegt: augen, meldung: `Noch kein Pasch. ${WERFER[ich]} wirft weiter.` };
    }
    const alle = [...stand.liegt, ...augen];
    const neu = { ...stand, liegt: alle, anzahl: 2, punkte: { ...stand.punkte, [ich]: summe(alle) } };
    const gegen = stand.punkte[du];
    if (gegen === undefined) return { ...neu, dran: du, meldung: `${WERFER[ich]} hat ${summe(alle)} Augen. Jetzt ${WERFER[du]}.` };
    if (gegen === summe(alle)) return { ...neu, sieger: null, meldung: `Beide haben ${gegen} Augen: unentschieden.` };
    return gewinnt(neu, summe(alle) > gegen ? ich : du, `${summe(alle)} gegen ${gegen}.`);
  },
};

/** Zwei gleiche und dazu eine Eins. */
const paschMitEins: Wuerfelspiel = {
  anfang: (dran) => leer(dran, 3, `${WERFER[dran]} wirft alle drei Würfel.`),
  wirf: (stand, augen) => {
    const neu = { ...stand, liegt: augen };
    if (new Set(augen).size < 3 && augen.includes(1) && (augen.filter((a) => a === 1).length !== 2)) return gewinnt(neu, stand.dran, "Ein Pasch und eine Eins!");
    return { ...neu, dran: andererWerfer(stand.dran), meldung: `Das war es nicht. Jetzt ${WERFER[andererWerfer(stand.dran)]}.` };
  },
};

interface Chancenregel {
  wuerfel: number;
  /** Diese Summen gewinnen sofort. */
  sofort: readonly number[];
  /** Drei gleiche Zahlen gewinnen auch sofort. */
  drilling?: boolean;
  /** Der erste Wurf gehört dem anderen; sonst behält ihn, wer ihn geworfen hat. */
  ersteFuerDenAnderen: boolean;
}

const AZAR_SUMMEN = [3, 4, 5, 6, 15, 16, 17, 18];

/** Die Spiele mit einer „Chance“: Jeder wartet auf seine Zahl. */
function chancenspiel(regel: Chancenregel): Wuerfelspiel {
  const sofort = (augen: readonly number[]) => regel.sofort.includes(summe(augen)) || (!!regel.drilling && new Set(augen).size === 1);
  const fallen = (stand: Wuerfelstand) => `Erster wartet auf die ${stand.chance.erster}, Zweiter auf die ${stand.chance.zweiter}.`;
  return {
    anfang: (dran) => leer(dran, regel.wuerfel, `${WERFER[dran]} wirft ${regel.wuerfel === 2 ? "zwei" : "drei"} Würfel.`),
    wirf: (stand, augen) => {
      const ich = stand.dran;
      const du = andererWerfer(ich);
      const zahl = summe(augen);
      const neu = { ...stand, liegt: augen };
      const { erster, zweiter } = stand.chance;
      if (erster !== undefined && zweiter !== undefined) {
        const trifft = zahl === erster ? "erster" : zahl === zweiter ? "zweiter" : null;
        return trifft ? gewinnt(neu, trifft, `Die ${zahl} ist gefallen.`) : { ...neu, dran: du, meldung: `${zahl}. ${fallen(stand)}` };
      }
      const eine = erster ?? zweiter;
      if (eine === undefined) {
        if (sofort(augen)) return gewinnt(neu, ich, `${zahl} gewinnt sofort.`);
        return regel.ersteFuerDenAnderen
          ? { ...neu, chance: { [du]: zahl }, meldung: `Die ${zahl} gehört dem anderen. ${WERFER[ich]} wirft noch einmal.` }
          : { ...neu, chance: { [ich]: zahl }, dran: du, meldung: `Die ${zahl} ist die Zahl für ${WERFER[ich]}. Jetzt ${WERFER[du]}.` };
      }
      if (regel.ersteFuerDenAnderen) {
        if (sofort(augen)) return gewinnt(neu, du, `${zahl}: Beim zweiten Wurf verliert das.`);
        if (zahl === eine) return regel.wuerfel === 2 ? gewinnt(neu, ich, `Wieder die ${zahl}.`) : { ...neu, chance: {}, meldung: `Wieder die ${zahl}, das heißt „Treffen“. ${WERFER[ich]} fängt von vorn an.` };
      } else {
        if (zahl === eine) return gewinnt(neu, du, `Dieselbe Zahl, die ${zahl}.`);
        if (sofort(augen)) return gewinnt(neu, ich, `${zahl} gewinnt sofort.`);
      }
      const voll = { ...neu, chance: { ...stand.chance, [ich]: zahl } };
      return { ...voll, dran: du, meldung: fallen(voll) };
    },
  };
}

/** Bei Guirguiesca wirft derselbe weiter, bis eine der beiden Zahlen fällt. */
function einerWirftWeiter(spiel: Wuerfelspiel): Wuerfelspiel {
  return { ...spiel, wirf: (stand, augen) => ({ ...spiel.wirf(stand, augen), dran: stand.dran }) };
}

export const WUERFELSPIELE = {
  meistwurf,
  "eins-wie-zwei": einsWieZwei,
  riffa,
  "pasch-mit-eins": paschMitEins,
  azar: chancenspiel({ wuerfel: 3, sofort: AZAR_SUMMEN, ersteFuerDenAnderen: true }),
  triga: chancenspiel({ wuerfel: 3, sofort: AZAR_SUMMEN, drilling: true, ersteFuerDenAnderen: false }),
  guirguiesca: einerWirftWeiter(chancenspiel({ wuerfel: 2, sofort: [2, 3, 11, 12], ersteFuerDenAnderen: true })),
} satisfies Record<string, Wuerfelspiel>;

export type Wuerfelspielart = keyof typeof WUERFELSPIELE;

/** Wie oft jede Summe unter allen Würfen fällt. */
export function haeufigkeit(wuerfel: number): Map<number, number> {
  let stand = new Map([[0, 1]]);
  for (let i = 0; i < wuerfel; i++) {
    const neu = new Map<number, number>();
    for (const [zahl, oft] of stand) for (let auge = 1; auge <= 6; auge++) neu.set(zahl + auge, (neu.get(zahl + auge) ?? 0) + oft);
    stand = neu;
  }
  return stand;
}
