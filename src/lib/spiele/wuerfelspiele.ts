/** Die beiden, die würfeln; gespielt wird an einem Gerät. */
export type Werfer = "erster" | "zweiter";

export const WERFER: Record<Werfer, string> = { erster: "Erster", zweiter: "Zweiter" };
export const andererWerfer = (w: Werfer): Werfer => (w === "erster" ? "zweiter" : "erster");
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
  /** Was im laufenden Zug schon geschah, wenn der nächste Wurf davon abhängt. */
  davor?: "azar" | "treffer";
  /** Von vier Einsätzen gewinnt der Wurf so viele; sonst immer alles. */
  ertrag?: number;
  /** Wer gewonnen hat; `null` ist unentschieden. */
  sieger?: Werfer | null;
}

export interface Wuerfelspiel {
  /** Darf einer jetzt auf seinen Wurf nachsetzen? Ohne Angabe wird nur vor dem ersten Wurf gesetzt. */
  nachsetzen?: (stand: Wuerfelstand) => boolean;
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
  nachsetzen: (stand) => stand.anzahl === 1,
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

const beideWarten = (stand: Wuerfelstand) => stand.chance.erster !== undefined && stand.chance.zweiter !== undefined;
const AZAR_SUMMEN = [3, 4, 5, 6, 15, 16, 17, 18];

/** Die Spiele mit einer „Chance“: Jeder wartet auf seine Zahl. */
function chancenspiel(regel: Chancenregel): Wuerfelspiel {
  const sofort = (augen: readonly number[]) => regel.sofort.includes(summe(augen)) || (!!regel.drilling && new Set(augen).size === 1);
  const fallen = (stand: Wuerfelstand) => `Erster wartet auf die ${stand.chance.erster}, Zweiter auf die ${stand.chance.zweiter}.`;
  return {
    nachsetzen: beideWarten,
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

const MARLOTA_ZAHLEN = { von: 7, bis: 14 };

interface Zahlenregel {
  /** Nach den beiden Zahlen werfen beide reihum; sonst wirft einer allein weiter. */
  abwechselnd?: boolean;
  /** So viele Einsätze bringt ein Wurf, der trifft. */
  ertrag?: (augen: readonly number[]) => number;
}

/** Erst eine Zahl für den anderen, dann eine für sich, beide von 7 bis 14; es gewinnt, wessen Zahl zuerst fällt. */
function zahlenspiel({ abwechselnd, ertrag }: Zahlenregel): Wuerfelspiel {
  return {
    nachsetzen: ertrag ? undefined : beideWarten,
    anfang: (dran) => leer(dran, 3, `${WERFER[dran]} wirft die Zahl für ${WERFER[andererWerfer(dran)]}.`),
    wirf: (stand, augen) => {
      const ich = stand.dran;
      const du = andererWerfer(ich);
      const zahl = summe(augen);
      const neu = { ...stand, liegt: augen };
      if (beideWarten(stand)) {
        const trifft = zahl === stand.chance.erster ? "erster" : zahl === stand.chance.zweiter ? "zweiter" : null;
        const wieViel = ertrag?.(augen);
        if (trifft) return { ...gewinnt(neu, trifft, `Die ${zahl} ist gefallen${wieViel ? ` und bringt ${wieViel} von 4` : ""}.`), ertrag: wieViel };
        return { ...neu, dran: abwechselnd ? du : ich, meldung: `${zahl}. Erster wartet auf die ${stand.chance.erster}, Zweiter auf die ${stand.chance.zweiter}.` };
      }
      if (zahl < MARLOTA_ZAHLEN.von || zahl > MARLOTA_ZAHLEN.bis) return { ...neu, meldung: `${zahl} zählt nicht. ${WERFER[ich]} wirft noch einmal.` };
      const fremde = stand.chance[du];
      if (fremde === undefined) return { ...neu, chance: { [du]: zahl }, meldung: `Die ${zahl} gehört dem anderen. ${WERFER[ich]} wirft jetzt die eigene Zahl.` };
      if (zahl === fremde) return { ...neu, meldung: `Wieder die ${zahl}. ${WERFER[ich]} wirft die eigene Zahl noch einmal.` };
      return { ...neu, chance: { ...stand.chance, [ich]: zahl }, dran: abwechselnd ? du : ich, meldung: `Die ${zahl} ist die Zahl für ${WERFER[ich]}. Jetzt werft, bis eine der beiden fällt.` };
    },
  };
}

/** Die Liste aus dem Buch der Spiele: wie viele der vier Einsätze ein Wurf bringt, Augen absteigend geschrieben. */
const PANQUIST: Record<string, number> = {
  421: 2, 511: 3, 322: 3, 331: 4, 521: 1, 431: 2, 611: 3, 422: 3, 332: 4, 621: 1, 531: 1, 432: 2, 522: 3, 333: 3, 441: 4, 541: 1, 532: 1, 631: 2, 622: 3, 433: 3, 442: 4,
  632: 1, 542: 1, 641: 2, 551: 3, 443: 3, 533: 4, 651: 1, 642: 1, 543: 2, 552: 3, 444: 3, 633: 4, 652: 1, 643: 2, 661: 3, 553: 3, 544: 4, 653: 2, 662: 3, 554: 3, 644: 4,
};
export const panquistErtrag = (augen: readonly number[]): number => PANQUIST[[...augen].sort((a, b) => b - a).join("")];

/** Halber Azar: Azar ist hier 3 bis 7 und 14 bis 18, alles andere eine Chance. */
function halberAzar(ziel: number, jeder: number): Wuerfelspiel {
  const istAzar = (zahl: number) => zahl <= 7 || zahl >= 14;
  const sagt = (n: number) => `${n * jeder} ${n * jeder === 1 ? "Punkt" : "Punkte"}`;
  return {
    anfang: (dran) => ({ ...leer(dran, 3, `${WERFER[dran]} wirft drei Würfel.`), punkte: { erster: 0, zweiter: 0 } }),
    wirf: (stand, augen) => {
      const ich = stand.dran;
      const du = andererWerfer(ich);
      const zahl = summe(augen);
      const neu: Wuerfelstand = { ...stand, liegt: augen, davor: undefined };
      const punkte = (mehr: number) => ({ ...stand.punkte, [ich]: stand.punkte[ich]! + mehr * jeder });
      const fertig = (danach: Wuerfelstand): Wuerfelstand => (danach.punkte[ich]! >= ziel ? gewinnt(danach, ich, `${danach.punkte[ich]} Punkte.`) : danach);
      const gibAb = (danach: Wuerfelstand, warum: string) => fertig({ ...danach, chance: {}, dran: du, meldung: `${warum} Jetzt ${WERFER[du]}.` });
      const fremde = stand.chance[du];
      if (stand.davor === "treffer") {
        if (istAzar(zahl)) return gibAb({ ...neu, punkte: { [ich]: stand.punkte[ich]! + stand.punkte[du]!, [du]: 0 } }, `${zahl}, ein Azar: ${WERFER[ich]} bekommt alle Punkte.`);
        return zahl === fremde ? gibAb({ ...neu, punkte: { ...stand.punkte, [ich]: 0 } }, `Noch einmal die ${zahl}: ${WERFER[ich]} verliert alle Punkte.`) : gibAb(neu, `${zahl} bringt nichts mehr.`);
      }
      if (fremde === undefined) {
        return istAzar(zahl)
          ? fertig({ ...neu, punkte: punkte(1), meldung: `${zahl}, ein Azar: ${sagt(1)}. ${WERFER[ich]} wirft weiter.` })
          : { ...neu, chance: { [du]: zahl }, meldung: `Die ${zahl} gehört dem anderen. ${WERFER[ich]} wirft weiter.` };
      }
      if (istAzar(zahl)) {
        const bringt = stand.davor === "azar" ? 1 : 4;
        return fertig({ ...neu, davor: "azar", punkte: punkte(bringt), meldung: `${zahl}, ein Azar: ${sagt(bringt)}. ${WERFER[ich]} wirft weiter.` });
      }
      if (zahl === fremde) return fertig({ ...neu, davor: "treffer", punkte: punkte(3), meldung: `Wieder die ${zahl}: ${sagt(3)} und noch ein Wurf. Jetzt geht es um alles.` });
      return gibAb({ ...neu, punkte: punkte(3) }, `Die ${zahl} ist die eigene Zahl: ${sagt(3)}.`);
    },
  };
}

export const WUERFELSPIELE = {
  meistwurf,
  "eins-wie-zwei": einsWieZwei,
  riffa,
  "pasch-mit-eins": paschMitEins,
  azar: chancenspiel({ wuerfel: 3, sofort: AZAR_SUMMEN, ersteFuerDenAnderen: true }),
  marlota: zahlenspiel({}),
  panquist: zahlenspiel({ abwechselnd: true, ertrag: panquistErtrag }),
  "halber-azar": halberAzar(15, 1),
  "gesteigerter-azar": halberAzar(30, 2),
  triga: chancenspiel({ wuerfel: 3, sofort: AZAR_SUMMEN, drilling: true, ersteFuerDenAnderen: false }),
  guirguiesca: einerWirftWeiter(chancenspiel({ wuerfel: 2, sofort: [2, 3, 11, 12], ersteFuerDenAnderen: true })),
} satisfies Record<string, Wuerfelspiel>;

export type Wuerfelspielart = keyof typeof WUERFELSPIELE;

/** So viele Spiele genügen, um eine Aussicht auf wenige Prozent genau zu schätzen. */
const PROBESPIELE = 300;

/** Wie oft einer von diesem Stand aus gewinnt, geschätzt an durchgespielten Partien; 0 bis 1. */
export function aussicht(spiel: Wuerfelspiel, von: Wuerfelstand, wer: Werfer, zufall: () => number = Math.random): number {
  let gewonnen = 0;
  for (let i = 0; i < PROBESPIELE; i++) {
    let stand = von;
    while (stand.sieger === undefined) stand = spiel.wirf(stand, Array.from({ length: stand.anzahl }, () => 1 + Math.floor(zufall() * 6)));
    gewonnen += stand.sieger === wer ? 1 : stand.sieger === null ? 0.5 : 0;
  }
  return gewonnen / PROBESPIELE;
}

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
