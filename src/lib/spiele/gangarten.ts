import { FELDER, istSchachbrett, punktname, spalteReihe, type Brettart, type Schachbrett } from "./bretter";
import type { Figurenart, Stein } from "./typen";

/** Nach welchen Regeln die Figuren des gewöhnlichen Schachs ziehen. */
export type Schachzeit = "1300" | "heute";

/** Ein Feld, auf das eine Figur gehen kann, und was dabei gilt. */
export interface Schachziel {
  feld: string;
  /** `schlag`: nur wenn dort etwas steht; `still`: nur wenn dort nichts steht. */
  nur?: "schlag" | "still";
  /** Ein Sprung, den es nur beim allerersten Zug gibt. */
  erster?: boolean;
}

type Besetzt = ReadonlyMap<string, Stein>;
type Weg = readonly [spalten: number, reihen: number];

/** Alle Felder, die eine Figur erreicht, ohne auf Schach zu achten. */
export type Gangart = (stein: Stein, besetzt: Besetzt, ersteSpruenge?: boolean) => Schachziel[];

const GERADE: readonly Weg[] = [[1, 0], [-1, 0], [0, 1], [0, -1]];
const SCHRAEG: readonly Weg[] = [[1, 1], [1, -1], [-1, 1], [-1, -1]];
const RUNDUM = [...GERADE, ...SCHRAEG];
/** Alle acht Sprünge mit so vielen Feldern in die eine und die andere Richtung. */
const roesselsprung = (weit: number, seitlich: number): readonly Weg[] => SCHRAEG.flatMap(([a, b]): Weg[] => [[a * weit, b * seitlich], [a * seitlich, b * weit]]);
const doppelt = (wege: readonly Weg[]) => wege.map(([s, r]): Weg => [2 * s, 2 * r]);

/** Felder in festem Abstand, was auch dazwischen steht. */
interface Sprung extends Omit<Schachziel, "feld"> {
  wege: readonly Weg[];
}
const ERSTER = { nur: "still", erster: true } as const;
const SPRUNG = {
  koenig: { wege: RUNDUM }, schritt: { wege: SCHRAEG }, schleich: { wege: GERADE }, alter: { wege: doppelt(SCHRAEG) },
  ritter: { wege: roesselsprung(2, 1) }, giraffe: { wege: roesselsprung(4, 1) }, loewe: { wege: roesselsprung(3, 2) },
  // König und Königin überspringen beim ersten Zug ein Feld; dabei schlagen sie nicht.
  koenigErst: { wege: [...doppelt(RUNDUM), ...roesselsprung(2, 1)], ...ERSTER }, koeniginErst: { wege: doppelt(RUNDUM), ...ERSTER }, koeniginGerade: { wege: doppelt(GERADE), ...ERSTER },
} satisfies Record<string, Sprung>;

/** Die Schritte eines Bauern, der in diese Richtung läuft: vor, schräg geschlagen, am Anfang zwei Felder. */
const bauernschritte = ([s, r]: Weg) => ({
  vor: [s, r] as Weg, still: { wege: [[s, r]], nur: "still" } as Sprung, schlag: { wege: [[s + r, r + s], [s - r, r - s]], nur: "schlag" } as Sprung, doppelt: { wege: [[2 * s, 2 * r]], ...ERSTER } as Sprung,
});
const BAUER: Record<string, ReturnType<typeof bauernschritte>> = Object.fromEntries(GERADE.map((w) => [w.join(), bauernschritte(w)]));
const bauerVon = (stein: Stein) => BAUER[stein.lauf ? stein.lauf.join() : stein.farbe === "hell" ? "0,1" : "0,-1"];

// Der Gegner am Gerät fragt viele tausend Male nach denselben Sprüngen.
const sprungfelder = new WeakMap<Sprung, Map<string, Schachziel[]>>();

/** Was sich auf einem Brett von einem Feld aus erreichen lässt. */
function ab(stein: Stein, besetzt: Besetzt, brett: Schachbrett) {
  const [s0, r0] = spalteReihe(stein.ort);
  const [spalten, reihen] = FELDER[brett];
  const feld = (s: number, r: number) => (s >= 0 && s < spalten && r >= 0 && r < reihen ? punktname(s, r) : null);
  const gleite = (s: number, r: number, richtungen: readonly Weg[]): Schachziel[] => {
    const ziele: Schachziel[] = [];
    for (const [ds, dr] of richtungen) {
      for (let n = 1; ; n++) {
        const f = feld(s0 + s + ds * n, r0 + r + dr * n);
        if (!f) break;
        ziele.push({ feld: f });
        if (besetzt.has(f)) break;
      }
    }
    return ziele;
  };
  return {
    frei: ([s, r]: Weg) => { const f = feld(s0 + s, r0 + r); return !!f && !besetzt.has(f); },
    springt: (sprung: Sprung): Schachziel[] => {
      const jeFeld = sprungfelder.get(sprung) ?? new Map<string, Schachziel[]>();
      const schluessel = brett + stein.ort;
      const schon = jeFeld.get(schluessel);
      if (schon) return schon;
      const { wege, ...mehr } = sprung;
      const ziele = wege.flatMap(([s, r]) => { const f = feld(s0 + s, r0 + r); return f ? [{ feld: f, ...mehr }] : []; });
      sprungfelder.set(sprung, jeFeld.set(schluessel, ziele));
      return ziele;
    },
    /** So weit, wie frei ist. */
    zieht: (wege: readonly Weg[]) => gleite(0, 0, wege),
    /** Erst ein Feld, von dort aus weiter. */
    knickt: ([s, r]: Weg, dann: readonly Weg[]) => gleite(s, r, dann),
  };
}

/** Alle Felder, die eine Figur des gewöhnlichen Schachs erreicht, um 1300 oder heute. */
export function schachziele(stein: Stein, besetzt: Besetzt, zeit: Schachzeit, ersteSpruenge = true): Schachziel[] {
  const von = ab(stein, besetzt, "schach");
  const damals = zeit === "1300";
  const springtErst = damals && ersteSpruenge && !stein.gezogen;
  switch (stein.art) {
    case "Vende": {
      const { vor, still, schlag, doppelt: zwei } = bauerVon(stein);
      const amAnfang = spalteReihe(stein.ort)[1] === (stein.farbe === "hell" ? 1 : 6);
      return [...von.springt(still), ...von.springt(schlag), ...(amAnfang && von.frei(vor) ? von.springt(zwei) : [])];
    }
    case "König": return springtErst ? [...von.springt(SPRUNG.koenig), ...von.springt(SPRUNG.koenigErst)] : von.springt(SPRUNG.koenig);
    case "Königin": return !damals ? von.zieht(RUNDUM) : springtErst ? [...von.springt(SPRUNG.schritt), ...von.springt(SPRUNG.koeniginErst)] : von.springt(SPRUNG.schritt);
    case "Alter": return damals ? von.springt(SPRUNG.alter) : von.zieht(SCHRAEG);
    case "Ritter": return von.springt(SPRUNG.ritter);
    default: return von.zieht(GERADE);
  }
}

const einFeldVor = (stein: Stein, von: ReturnType<typeof ab>): Schachziel[] => { const { still, schlag } = bauerVon(stein); return [...von.springt(still), ...von.springt(schlag)]; };

/** Das Kurierspiel nach dem Druck von 1617. */
const kuriergang: Gangart = (stein, besetzt, ersteSpruenge = true) => {
  const von = ab(stein, besetzt, "kurier");
  switch (stein.art) {
    case "König": case "Rat": return von.springt(SPRUNG.koenig);
    case "Königin": return von.springt(ersteSpruenge && !stein.gezogen ? SPRUNG.koeniginGerade : SPRUNG.schritt);
    case "Schleich": return von.springt(SPRUNG.schleich);
    case "Kurier": return von.zieht(SCHRAEG);
    case "Alter": return von.springt(SPRUNG.alter);
    case "Ritter": return von.springt(SPRUNG.ritter);
    case "Roch": return von.zieht(GERADE);
    default: return einFeldVor(stein, von);
  }
};

/** Das Große Schach aus dem Buch der Spiele. */
const grossergang: Gangart = (stein, besetzt, ersteSpruenge = true) => {
  const von = ab(stein, besetzt, "schach-12");
  switch (stein.art) {
    case "König": return ersteSpruenge && !stein.gezogen ? [...von.springt(SPRUNG.koenig), ...von.springt(SPRUNG.koeniginErst)] : von.springt(SPRUNG.koenig);
    case "Anqa": return [...von.springt(SPRUNG.schritt), ...SCHRAEG.flatMap(([s, r]) => (von.frei([s, r]) ? von.knickt([s, r], [[s, 0], [0, r]]) : []))];
    case "Nashorn": return GERADE.flatMap(([s, r]) => (von.frei([s, r]) ? von.knickt([s, r], [[s + r, r + s], [s - r, r - s]]) : []));
    case "Krokodil": return von.zieht(SCHRAEG);
    case "Giraffe": return von.springt(SPRUNG.giraffe);
    case "Löwe": return von.springt(SPRUNG.loewe);
    case "Turm": return von.zieht(GERADE);
    default: return einFeldVor(stein, von);
  }
};

/** Das Schach der vier Jahreszeiten; seine Bauern laufen auf die Nachbarn zu, nicht nach vorn. */
const vierergang: Gangart = (stein, besetzt) => {
  const von = ab(stein, besetzt, "schach-vier");
  switch (stein.art) {
    case "König": return von.springt(SPRUNG.koenig);
    case "Berater": return von.springt(SPRUNG.schritt);
    case "Elefant": return von.springt(SPRUNG.alter);
    case "Pferd": return von.springt(SPRUNG.ritter);
    case "Turm": return von.zieht(GERADE);
    default: return einFeldVor(stein, von);
  }
};

export const GANGARTEN: Record<Schachbrett, Gangart> = {
  schach: (stein, besetzt, ersteSpruenge) => schachziele(stein, besetzt, "1300", ersteSpruenge), kurier: kuriergang, "schach-12": grossergang, "schach-vier": vierergang,
};

const GEWOEHNLICH: readonly Figurenart[] = ["König", "Königin", "Alter", "Ritter", "Roch", "Vende"];
/** Welche Figuren auf welchem Brett stehen. */
export const FIGUREN_AUF: Record<Schachbrett, readonly Figurenart[]> = {
  schach: GEWOEHNLICH,
  kurier: [...GEWOEHNLICH, "Kurier", "Rat", "Schleich"],
  "schach-12": ["König", "Anqa", "Nashorn", "Turm", "Löwe", "Krokodil", "Giraffe", "Bauer"],
  "schach-vier": ["König", "Turm", "Pferd", "Elefant", "Bauer", "Berater"],
};

/** Darf die Figur auf dieses Feld, so wie es gerade besetzt ist? */
export const erlaubt = (ziel: Schachziel, stein: Stein, besetzt: Besetzt): boolean => {
  const dort = besetzt.get(ziel.feld);
  return dort ? dort.farbe !== stein.farbe && ziel.nur !== "still" : ziel.nur !== "schlag";
};

/** Die Felder, auf die eine Figur in dieser Stellung ziehen kann. */
export const erreichbar = (stein: Stein, besetzt: Besetzt, brett: Brettart): string[] =>
  istSchachbrett(brett) ? GANGARTEN[brett](stein, besetzt).filter((z) => erlaubt(z, stein, besetzt)).map((z) => z.feld) : [];
