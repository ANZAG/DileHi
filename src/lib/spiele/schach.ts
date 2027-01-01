import { punktname, spalteReihe } from "./bretter";
import { NAME, WEG, andere, aufBrett, dreimal, gezaehlt, mit, type Ausgang, type Brettspiel, type Farbe, type Figurenart, type Lage, type Stein, type Zug } from "./typen";

/** Nach welchen Regeln die Figuren ziehen. */
export type Schachzeit = "1300" | "heute";

interface Schachregel {
  zeit: Schachzeit;
  /** Die Sprünge von König und Königin bei ihrem allerersten Zug; bei Aufgaben fallen sie weg. */
  ersteSpruenge: boolean;
  /** Ein König ohne Figuren hat verloren. */
  blosserKoenigVerliert: boolean;
  aufstellung: () => Stein[];
  /** Ein Wurf bestimmt die Figur; Schach gibt es nicht, der König wird geschlagen. */
  mitWuerfel?: boolean;
  /** Wer schlagen kann, muss schlagen. */
  zwang?: boolean;
}

/** Welche Zahl beim Schach mit Würfeln welche Figur zieht. */
export const WURF_FIGUR: readonly Figurenart[] = ["Vende", "Alter", "Ritter", "Roch", "Königin", "König"];

const GERADE = [[1, 0], [-1, 0], [0, 1], [0, -1]];
const SCHRAEG = [[1, 1], [1, -1], [-1, 1], [-1, -1]];
const SPRINGER = [[1, 2], [2, 1], [-1, 2], [-2, 1], [1, -2], [2, -1], [-1, -2], [-2, -1]];
const DOPPELT = (wege: number[][]) => wege.map(([s, r]) => [2 * s, 2 * r]);
const LANG: Record<Schachzeit, Partial<Record<Figurenart, number[][]>>> = {
  "1300": { Roch: GERADE },
  heute: { Roch: GERADE, "Königin": [...GERADE, ...SCHRAEG], Alter: SCHRAEG },
};
const KURZ: Record<Schachzeit, Partial<Record<Figurenart, number[][]>>> = {
  "1300": { "König": [...GERADE, ...SCHRAEG], "Königin": SCHRAEG, Alter: DOPPELT(SCHRAEG), Ritter: SPRINGER },
  heute: { "König": [...GERADE, ...SCHRAEG], Ritter: SPRINGER },
};
/** Womit König und Königin beim ersten Zug ein Feld überspringen; dabei schlagen sie nicht. */
const ERSTER_SPRUNG: Partial<Record<Figurenart, number[][]>> = {
  "König": [...DOPPELT([...GERADE, ...SCHRAEG]), ...SPRINGER], "Königin": DOPPELT([...GERADE, ...SCHRAEG]),
};

type Besetzt = ReadonlyMap<string, Stein>;

/** Ein Feld, auf das eine Figur gehen kann, und was dabei gilt. */
export interface Schachziel {
  feld: string;
  /** `schlag`: nur wenn dort etwas steht; `still`: nur wenn dort nichts steht. */
  nur?: "schlag" | "still";
  /** Ein Sprung, den es nur beim allerersten Zug gibt. */
  erster?: boolean;
}

/** Alle Felder, die eine Figur nach ihrer Gangart erreicht, ohne auf Schach zu achten. */
export function schachziele(stein: Stein, besetzt: Besetzt, zeit: Schachzeit, ersteSpruenge = true): Schachziel[] {
  const art = stein.art!;
  const [s0, r0] = spalteReihe(stein.ort);
  const feld = ([ds, dr]: number[]) => (s0 + ds >= 0 && s0 + ds < 8 && r0 + dr >= 0 && r0 + dr < 8 ? punktname(s0 + ds, r0 + dr) : null);
  const drauf = (wege: number[][], mehr: Omit<Schachziel, "feld"> = {}) => wege.flatMap((w): Schachziel[] => { const f = feld(w); return f ? [{ feld: f, ...mehr }] : []; });
  if (art === "Vende") {
    const vor = stein.farbe === "hell" ? 1 : -1;
    const eins = feld([0, vor]);
    const amAnfang = r0 === (stein.farbe === "hell" ? 1 : 6);
    return [
      ...drauf([[0, vor]], { nur: "still" }),
      ...(amAnfang && eins && !besetzt.has(eins) ? drauf([[0, 2 * vor]], { nur: "still", erster: true }) : []),
      ...drauf([[1, vor], [-1, vor]], { nur: "schlag" }),
    ];
  }
  const weit = (LANG[zeit][art] ?? []).flatMap(([ds, dr]) => {
    const ziele: Schachziel[] = [];
    for (let n = 1; n < 8; n++) {
      const f = feld([ds * n, dr * n]);
      if (!f) break;
      ziele.push({ feld: f });
      if (besetzt.has(f)) break;
    }
    return ziele;
  });
  const sprung = zeit === "1300" && ersteSpruenge && !stein.gezogen ? (ERSTER_SPRUNG[art] ?? []) : [];
  return [...drauf(KURZ[zeit][art] ?? []), ...weit, ...drauf(sprung, { nur: "still", erster: true })];
}

const erlaubt = (ziel: Schachziel, stein: Stein, besetzt: Besetzt) => {
  const dort = besetzt.get(ziel.feld);
  return dort ? dort.farbe !== stein.farbe && ziel.nur !== "still" : ziel.nur !== "schlag";
};

const WERTE: Record<Figurenart, number> = { "König": 0, "Königin": 180, Alter: 130, Ritter: 320, Roch: 500, Vende: 100 };
const REIHE: Figurenart[] = ["Roch", "Ritter", "Alter", "Königin", "König", "Alter", "Ritter", "Roch"];

/** Stellt eine Liste von Figuren auf; jede Farbe bekommt dieselbe Aufstellung, gespiegelt. */
function gespiegelt(hell: [Figurenart, string][]): Stein[] {
  const gegenueber = (feld: string) => { const [s, r] = spalteReihe(feld); return punktname(s, 7 - r); };
  return (["hell", "dunkel"] as const).flatMap((farbe) => hell.map(([art, feld], i): Stein => ({ id: `${farbe}${i + 1}`, farbe, art, ort: farbe === "hell" ? feld : gegenueber(feld) })));
}
const volles = () => gespiegelt([...REIHE.map((art, s): [Figurenart, string] => [art, punktname(s, 0)]), ...REIHE.map((_, s): [Figurenart, string] => ["Vende", punktname(s, 1)])]);
const kurzes = () => gespiegelt([["Roch", "c1"], ["König", "e1"], ["Roch", "f1"], ["Vende", "c2"], ["Vende", "d2"], ["Vende", "e2"], ["Vende", "f2"]]);

const amBrett = (steine: readonly Stein[], farbe?: Farbe) => steine.filter((s) => s.ort !== WEG && (!farbe || s.farbe === farbe));

/** Steht der König einer Farbe im Schach? */
export function imSchach(steine: readonly Stein[], farbe: Farbe, zeit: Schachzeit = "1300"): boolean {
  const besetzt = aufBrett(amBrett(steine));
  const koenig = amBrett(steine, farbe).find((s) => s.art === "König");
  return !!koenig && amBrett(steine, andere(farbe)).some((s) => schachziele(s, besetzt, zeit, false).some((z) => z.feld === koenig.ort && erlaubt(z, s, besetzt)));
}

function ziehen(steine: readonly Stein[], zug: Zug): Stein[] {
  const stein = steine.find((s) => s.id === zug.stein)!;
  const letzteReihe = stein.art === "Vende" && /[18]$/.test(zug.nach);
  return mit(steine, {
    ...Object.fromEntries((zug.schlaegt ?? []).map((id) => [id, { ort: WEG }])),
    // Der Vende wird zur Königin und hat damit wieder einen ersten Sprung.
    [zug.stein]: { ort: zug.nach, ...(letzteReihe ? { art: "Königin", gezogen: false } : { gezogen: true }) },
  });
}

/** Schach in einer seiner Fassungen. */
export function schachspiel(regel: Schachregel): Brettspiel {
  const alle = (lage: Lage): Zug[] => {
    const besetzt = aufBrett(amBrett(lage.steine));
    const figur = regel.mitWuerfel && lage.wuerfel ? WURF_FIGUR[lage.wuerfel[0] - 1] : null;
    const schach = !regel.mitWuerfel && imSchach(lage.steine, lage.dran, regel.zeit);
    const zuege = amBrett(lage.steine, lage.dran).filter((s) => !figur || s.art === figur).flatMap((s) =>
      schachziele(s, besetzt, regel.zeit, regel.ersteSpruenge).filter((z) => erlaubt(z, s, besetzt) && !(z.erster && s.art === "König" && schach)).map((z): Zug => {
        const dort = besetzt.get(z.feld);
        return { stein: s.id, nach: z.feld, ...(dort && { schlaegt: [dort.id] }) };
      }));
    return regel.mitWuerfel ? zuege : zuege.filter((z) => !imSchach(ziehen(lage.steine, z), lage.dran, regel.zeit));
  };
  const zuege = (lage: Lage) => {
    if (regel.mitWuerfel && !lage.wuerfel) return [];
    const moeglich = alle(lage);
    const schlagend = regel.zwang ? moeglich.filter((z) => z.schlaegt) : [];
    return schlagend.length ? schlagend : moeglich;
  };

  function ausgang(lage: Lage): Ausgang | null {
    const gegner = andere(lage.dran);
    for (const farbe of [lage.dran, gegner]) {
      const figuren = amBrett(lage.steine, farbe);
      if (regel.mitWuerfel && !figuren.some((s) => s.art === "König")) return { sieger: andere(farbe), grund: `Der König von ${NAME[farbe]} ist geschlagen.` };
      if (regel.blosserKoenigVerliert && figuren.length === 1 && amBrett(lage.steine, andere(farbe)).length > 1) return { sieger: andere(farbe), grund: `${NAME[farbe]} hat nur noch den König.` };
    }
    if (regel.mitWuerfel) return null;
    if (!alle(lage).length) {
      return imSchach(lage.steine, lage.dran, regel.zeit) ? { sieger: gegner, grund: `${NAME[lage.dran]} ist matt.` } : { sieger: null, grund: `${NAME[lage.dran]} kann nicht ziehen und steht nicht im Schach: unentschieden.` };
    }
    if (amBrett(lage.steine).length === 2) return { sieger: null, grund: "Nur noch zwei Könige: unentschieden." };
    if (dreimal(lage)) return { sieger: null, grund: "Dreimal dieselbe Stellung: unentschieden." };
    return lage.ruhig >= 100 ? { sieger: null, grund: "50 Züge lang ist nichts geschlagen worden: unentschieden." } : null;
  }

  return {
    brett: "schach",
    wuerfel: regel.mitWuerfel ? 1 : undefined,
    tiefe: 3,
    anfang: () => gezaehlt({ steine: regel.aufstellung(), dran: "hell", wuerfel: null, gesehen: {}, ruhig: 0 }),
    zuege,
    ziehe: (lage, zug) => {
      const ruhig = zug.schlaegt || lage.steine.find((s) => s.id === zug.stein)?.art === "Vende" ? 0 : lage.ruhig + 1;
      return gezaehlt({ ...lage, steine: ziehen(lage.steine, zug), dran: andere(lage.dran), wuerfel: null, ruhig, meldung: undefined });
    },
    wirf: regel.mitWuerfel
      ? (lage, augen) => {
          const neu = { ...lage, wuerfel: augen, meldung: undefined };
          const figur = WURF_FIGUR[augen[0] - 1];
          return zuege(neu).length ? neu : { ...neu, wuerfel: null, dran: andere(lage.dran), meldung: `${NAME[lage.dran]} hat ${augen[0]} geworfen und kann damit nicht ziehen (${figur}).` };
        }
      : undefined,
    ausgang,
    ansage: (lage) => {
      const wer = NAME[lage.dran];
      if (regel.mitWuerfel) return lage.wuerfel ? `${wer} hat ${lage.wuerfel[0]} geworfen und zieht: ${WURF_FIGUR[lage.wuerfel[0] - 1]}.` : `${wer} würfelt.`;
      if (imSchach(lage.steine, lage.dran, regel.zeit)) return `„Schach dâ!“ ${wer} muss den König retten.`;
      return regel.zwang && zuege(lage)[0]?.schlaegt ? `${wer} muss schlagen.` : `${wer} ist dran.`;
    },
    wert: (lage, fuer) => amBrett(lage.steine).reduce((n, s) => {
      const [spalte, reihe] = spalteReihe(s.ort);
      const vor = s.art === "Vende" ? 6 * (s.farbe === "hell" ? reihe - 1 : 6 - reihe) : 0;
      const mitte = s.art === "König" ? 0 : 6 - Math.abs(3.5 - spalte) - Math.abs(3.5 - reihe);
      const wert = (regel.mitWuerfel && s.art === "König" ? 9000 : WERTE[s.art!]) + vor + 2 * mitte;
      return n + (s.farbe === fuer ? wert : -wert);
    }, 0),
  };
}

const UM_1300 = { zeit: "1300", ersteSpruenge: true, blosserKoenigVerliert: true, aufstellung: volles } as const;

export const SCHACH_1300 = schachspiel(UM_1300);
export const SCHACH_KURZ = schachspiel({ ...UM_1300, aufstellung: kurzes });
export const ZWANGSSCHACH = schachspiel({ ...UM_1300, zwang: true });
export const WUERFELSCHACH = schachspiel({ ...UM_1300, blosserKoenigVerliert: false, mitWuerfel: true });

/** Eine Schachaufgabe: eine feste Stellung ohne die Sprünge beim ersten Zug, und auch ein König allein spielt weiter bis zum Matt. */
export const schachaufgabe = (steine: Stein[], dran: Farbe): Brettspiel => {
  const spiel = schachspiel({ ...UM_1300, ersteSpruenge: false, blosserKoenigVerliert: false, aufstellung: () => steine });
  return { ...spiel, anfang: () => ({ ...spiel.anfang(), dran }) };
};
