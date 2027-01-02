import { FELDER, punktname, spalteReihe, type Schachbrett } from "./bretter";
import { GANGARTEN, erlaubt, type Gangart } from "./gangarten";
import { NAME, WEG, andere, aufBrett, dreimal, gezaehlt, mit, type Ausgang, type Brettspiel, type Farbe, type Figurenart, type Lage, type Stein, type Zug } from "./typen";

interface Schachregel {
  brett: Schachbrett;
  /** Die Sprünge von König und Königin bei ihrem allerersten Zug; bei Aufgaben fallen sie weg. */
  ersteSpruenge: boolean;
  /** Ein König ohne Figuren hat verloren. */
  blosserKoenigVerliert: boolean;
  aufstellung: () => Stein[];
  /** Ein Wurf bestimmt die Figur, die Eins zieht die erste der Liste. Schach gibt es dann nicht, der König wird geschlagen. */
  wurffiguren?: readonly Figurenart[];
  /** Wer schlagen kann, muss schlagen. */
  zwang?: boolean;
  /** Wozu ein Bauer am Ende des Bretts wird; ohne Angabe zur Königin. */
  wandelt?: (spalte: number) => Figurenart;
  tiefe: number;
  /** Steht am Anfang über dem Brett. */
  vorweg?: string;
}

/** Welche Zahl beim Schach mit Würfeln welche Figur zieht. */
export const WURF_FIGUR: readonly Figurenart[] = ["Vende", "Alter", "Ritter", "Roch", "Königin", "König"];
const GROSSE_WURFFIGUREN: readonly Figurenart[] = ["Bauer", "Giraffe", "Krokodil", "Löwe", "Turm", "Nashorn", "Anqa", "König"];

/** Was eine Figur wert ist, wenn ein Bauer hundert zählt. */
export const WERTE: Record<Figurenart, number> = {
  "König": 0, "Königin": 180, Alter: 130, Ritter: 320, Roch: 500, Vende: 100,
  Kurier: 340, Rat: 300, Schleich: 160, Turm: 500, "Löwe": 280, Nashorn: 480, Giraffe: 240, Krokodil: 380, Anqa: 900, Bauer: 100, Pferd: 320, Elefant: 130, Berater: 180,
};
const BAUERN: readonly (Figurenart | undefined)[] = ["Vende", "Bauer"];
const REIHE: Figurenart[] = ["Roch", "Ritter", "Alter", "Königin", "König", "Alter", "Ritter", "Roch"];
const KURIERREIHE: Figurenart[] = ["Roch", "Ritter", "Alter", "Kurier", "Rat", "König", "Königin", "Schleich", "Kurier", "Alter", "Ritter", "Roch"];
const GROSSE_REIHE: Figurenart[] = ["Turm", "Löwe", "Nashorn", "Giraffe", "Krokodil", "Anqa", "König", "Krokodil", "Giraffe", "Nashorn", "Löwe", "Turm"];

/** Stellt eine Liste von Figuren auf; jede Farbe bekommt dieselbe Aufstellung, gespiegelt. */
function gespiegelt(hell: [Figurenart, string][], brett: Schachbrett = "schach"): Stein[] {
  const gegenueber = (feld: string) => { const [s, r] = spalteReihe(feld); return punktname(s, FELDER[brett][1] - 1 - r); };
  return (["hell", "dunkel"] as const).flatMap((farbe) => hell.map(([art, feld], i): Stein => ({ id: `${farbe}${i + 1}`, farbe, art, ort: farbe === "hell" ? feld : gegenueber(feld) })));
}
const reihe = (arten: readonly Figurenart[], r: number) => arten.map((art, s): [Figurenart, string] => [art, punktname(s, r)]);
const volles = () => gespiegelt([...reihe(REIHE, 0), ...reihe(REIHE.map(() => "Vende"), 1)]);
const kurzes = () => gespiegelt([["Roch", "c1"], ["König", "e1"], ["Roch", "f1"], ["Vende", "c2"], ["Vende", "d2"], ["Vende", "e2"], ["Vende", "f2"]]);
/** Vor der Königin und beiden Rochen sind die Venden nach den drei festen Zügen schon zwei Felder weiter. */
const VORGERUECKT = [0, 6, 11];
const kuriere = () => gespiegelt([...reihe(KURIERREIHE, 0), ...KURIERREIHE.map((_, s): [Figurenart, string] => ["Vende", punktname(s, VORGERUECKT.includes(s) ? 3 : 1)])], "kurier");
const grosses = () => gespiegelt([...reihe(GROSSE_REIHE, 0), ...reihe(GROSSE_REIHE.map(() => "Bauer"), 3)], "schach-12");

/** Die Steine, die noch auf dem Brett stehen. */
export const amBrett = (steine: readonly Stein[], farbe?: Farbe) => steine.filter((s) => s.ort !== WEG && (!farbe || s.farbe === farbe));

/** Prüft, ob eine Figur den König einer Farbe angreift; ohne König auf dem Brett tut es keine. */
function bedroht(steine: readonly Stein[], farbe: Farbe, gang: Gangart): (s: Stein) => boolean {
  const besetzt = aufBrett(amBrett(steine));
  const koenig = steine.find((s) => s.farbe === farbe && s.art === "König" && s.ort !== WEG);
  return (s) => !!koenig && s.farbe !== farbe && s.ort !== WEG && gang(s, besetzt, false).some((z) => z.feld === koenig.ort && erlaubt(z, s, besetzt));
}

/** Die Figuren, die den König einer Farbe angreifen. */
export const angreifer = (steine: readonly Stein[], farbe: Farbe, gang: Gangart): Stein[] => steine.filter(bedroht(steine, farbe, gang));
/** Steht der König einer Farbe im Schach? */
export const stehtImSchach = (steine: readonly Stein[], farbe: Farbe, gang: Gangart): boolean => steine.some(bedroht(steine, farbe, gang));

/** Die Züge einer Farbe nach der Gangart ihrer Figuren, ohne auf den eigenen König zu achten. */
export function figurenzuege(steine: readonly Stein[], farbe: Farbe, gang: Gangart, ersteSpruenge: boolean, art?: Figurenart): (Zug & { erster?: boolean })[] {
  const besetzt = aufBrett(amBrett(steine));
  return amBrett(steine, farbe).filter((s) => !art || s.art === art).flatMap((s) => gang(s, besetzt, ersteSpruenge).filter((z) => erlaubt(z, s, besetzt)).map((z) => {
    const dort = besetzt.get(z.feld);
    return { stein: s.id, nach: z.feld, ...(dort && { schlaegt: [dort.id] }), ...(z.erster && { erster: true }) };
  }));
}

/** Schach in einer seiner Fassungen. */
export function schachspiel(regel: Schachregel): Brettspiel {
  const gang = GANGARTEN[regel.brett];
  const [spalten, reihen] = FELDER[regel.brett];
  const ziehen = (steine: readonly Stein[], zug: Zug): Stein[] => {
    const stein = steine.find((s) => s.id === zug.stein)!;
    const [spalte, r] = spalteReihe(zug.nach);
    const amEnde = BAUERN.includes(stein.art) && (r === 0 || r === reihen - 1);
    return mit(steine, {
      ...Object.fromEntries((zug.schlaegt ?? []).map((id) => [id, { ort: WEG }])),
      // Eine neue Königin hat wieder einen ersten Sprung.
      [zug.stein]: { ort: zug.nach, ...(amEnde ? { art: regel.wandelt?.(spalte) ?? "Königin", gezogen: false } : { gezogen: true }) },
    });
  };
  const imSchach = (steine: readonly Stein[], farbe: Farbe) => stehtImSchach(steine, farbe, gang);
  const figurZu = (lage: Lage) => (regel.wurffiguren && lage.wuerfel ? regel.wurffiguren[lage.wuerfel[0] - 1] : undefined);

  // Anzeige, Ausgang und Gegner fragen nach denselben Zügen; auf großen Brettern dauert das Rechnen.
  const gemerkt = new WeakMap<Lage, Zug[]>();
  const alle = (lage: Lage): Zug[] => {
    const schon = gemerkt.get(lage) ?? berechne(lage);
    gemerkt.set(lage, schon);
    return schon;
  };
  const berechne = (lage: Lage): Zug[] => {
    const zuege = ungeprueft(lage);
    return regel.wurffiguren ? zuege : zuege.filter(schuetztKoenig(lage));
  };
  const ungeprueft = (lage: Lage) => figurenzuege(lage.steine, lage.dran, gang, regel.ersteSpruenge, figurZu(lage));
  const schuetztKoenig = (lage: Lage) => {
    const schach = imSchach(lage.steine, lage.dran);
    const koenig = lage.steine.find((s) => s.farbe === lage.dran && s.art === "König")?.id;
    return (z: Zug & { erster?: boolean }) => !(schach && z.erster && z.stein === koenig) && !imSchach(ziehen(lage.steine, z), lage.dran);
  };
  /** Ob es überhaupt einen Zug gibt, ist viel schneller beantwortet als welche. */
  const kannZiehen = (lage: Lage) => (gemerkt.get(lage)?.length ?? 0) > 0 || ungeprueft(lage).some(schuetztKoenig(lage));
  const zuege = (lage: Lage) => {
    if (regel.wurffiguren && !lage.wuerfel) return [];
    const moeglich = alle(lage);
    const schlagend = regel.zwang ? moeglich.filter((z) => z.schlaegt) : [];
    return schlagend.length ? schlagend : moeglich;
  };

  function ausgang(lage: Lage): Ausgang | null {
    const gegner = andere(lage.dran);
    for (const farbe of [lage.dran, gegner]) {
      const figuren = amBrett(lage.steine, farbe);
      if (regel.wurffiguren && !figuren.some((s) => s.art === "König")) return { sieger: andere(farbe), grund: `Der König von ${NAME[farbe]} ist geschlagen.` };
      if (regel.blosserKoenigVerliert && figuren.length === 1 && amBrett(lage.steine, andere(farbe)).length > 1) return { sieger: andere(farbe), grund: `${NAME[farbe]} hat nur noch den König.` };
    }
    if (regel.wurffiguren) return null;
    if (!kannZiehen(lage)) {
      return imSchach(lage.steine, lage.dran) ? { sieger: gegner, grund: `${NAME[lage.dran]} ist matt.` } : { sieger: null, grund: `${NAME[lage.dran]} kann nicht ziehen und steht nicht im Schach: unentschieden.` };
    }
    if (amBrett(lage.steine).length === 2) return { sieger: null, grund: "Nur noch zwei Könige: unentschieden." };
    if (dreimal(lage)) return { sieger: null, grund: "Dreimal dieselbe Stellung: unentschieden." };
    return lage.ruhig >= 100 ? { sieger: null, grund: "50 Züge lang ist nichts geschlagen worden: unentschieden." } : null;
  }

  return {
    brett: regel.brett,
    ...(regel.wurffiguren && { wuerfel: 1, flaechen: regel.wurffiguren.length }),
    tiefe: regel.tiefe,
    anfang: () => gezaehlt({ steine: regel.aufstellung(), dran: "hell", wuerfel: null, gesehen: {}, ruhig: 0, meldung: regel.vorweg }),
    zuege,
    ziehe: (lage, zug) => {
      const ruhig = zug.schlaegt || BAUERN.includes(lage.steine.find((s) => s.id === zug.stein)?.art) ? 0 : lage.ruhig + 1;
      // Was vor einem Bauernzug oder Schlag stand, kommt nicht wieder.
      return gezaehlt({ ...lage, steine: ziehen(lage.steine, zug), dran: andere(lage.dran), wuerfel: null, ruhig, gesehen: ruhig ? lage.gesehen : {}, meldung: undefined });
    },
    wirf: regel.wurffiguren && ((lage, augen) => {
      const neu = { ...lage, wuerfel: augen, meldung: undefined };
      return zuege(neu).length ? neu : { ...neu, wuerfel: null, dran: andere(lage.dran), meldung: `${NAME[lage.dran]} hat ${augen[0]} geworfen und kann damit nicht ziehen (${figurZu(neu)}).` };
    }),
    ausgang,
    ansage: (lage) => {
      const wer = NAME[lage.dran];
      if (regel.wurffiguren) return lage.wuerfel ? `${wer} hat ${lage.wuerfel[0]} geworfen und zieht: ${figurZu(lage)}.` : `${wer} würfelt.`;
      if (imSchach(lage.steine, lage.dran)) return `„Schach dâ!“ ${wer} muss den König retten.`;
      return regel.zwang && zuege(lage)[0]?.schlaegt ? `${wer} muss schlagen.` : `${wer} ist dran.`;
    },
    wert: (lage, fuer) => amBrett(lage.steine).reduce((n, s) => {
      const [spalte, r] = spalteReihe(s.ort);
      const vor = BAUERN.includes(s.art) ? 6 * (s.farbe === "hell" ? r - 1 : reihen - 2 - r) : 0;
      const mitte = s.art === "König" ? 0 : (spalten + reihen - 4) / 2 - Math.abs((spalten - 1) / 2 - spalte) - Math.abs((reihen - 1) / 2 - r);
      const wert = (regel.wurffiguren && s.art === "König" ? 9000 : WERTE[s.art!]) + vor + 2 * mitte;
      return n + (s.farbe === fuer ? wert : -wert);
    }, 0),
  };
}

const UM_1300 = { brett: "schach", ersteSpruenge: true, blosserKoenigVerliert: true, aufstellung: volles, tiefe: 3 } as const;
const GROSS = { brett: "schach-12", ersteSpruenge: true, blosserKoenigVerliert: false, aufstellung: grosses, tiefe: 2, wandelt: (spalte: number) => (GROSSE_REIHE[spalte] === "König" ? "Anqa" : GROSSE_REIHE[spalte]) } as const;

export const SCHACH_1300 = schachspiel(UM_1300);
export const SCHACH_KURZ = schachspiel({ ...UM_1300, aufstellung: kurzes });
export const ZWANGSSCHACH = schachspiel({ ...UM_1300, zwang: true });
export const WUERFELSCHACH = schachspiel({ ...UM_1300, blosserKoenigVerliert: false, wurffiguren: WURF_FIGUR });
export const KURIERSPIEL = schachspiel({
  brett: "kurier", ersteSpruenge: true, blosserKoenigVerliert: false, aufstellung: kuriere, tiefe: 2,
  vorweg: "Die drei festen Züge sind schon gemacht: Vor der Königin und den Rochen stehen die Venden zwei Felder weiter.",
});
export const GROSSES_SCHACH = schachspiel(GROSS);
export const GROSSES_WUERFELSCHACH = schachspiel({ ...GROSS, wurffiguren: GROSSE_WURFFIGUREN });

/** Eine Schachaufgabe: eine feste Stellung ohne die Sprünge beim ersten Zug, und auch ein König allein spielt weiter bis zum Matt. */
export const schachaufgabe = (steine: Stein[], dran: Farbe): Brettspiel => {
  const spiel = schachspiel({ ...UM_1300, ersteSpruenge: false, blosserKoenigVerliert: false, aufstellung: () => steine });
  return { ...spiel, anfang: () => ({ ...spiel.anfang(), dran }) };
};
