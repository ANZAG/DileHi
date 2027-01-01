/** Die fünf Bretter des Bandes, gezeichnet in Millimetern, damit sie sich in wahrer Größe drucken lassen. */
export type Spielbrett = "muehle-klein" | "muehle" | "alquerque" | "zabel" | "schach";

/** Dazu zwei freie Flächen für alles ohne Brett: draußen auf der Wiese und auf dem Tisch. */
export type Brettart = Spielbrett | "platz" | "tisch";

export const istFlaeche = (art: Brettart): art is "platz" | "tisch" => art === "platz" || art === "tisch";

interface Punktlage {
  x: number;
  y: number;
  /** Drehung im Uhrzeigersinn, in Grad; nur auf freien Flächen. */
  dreh?: number;
}

export interface Brett {
  breite: number;
  hoehe: number;
  /** Halber Durchmesser eines Steins. */
  stein: number;
  punkte: ReadonlyMap<string, Punktlage>;
  linien: readonly [number, number, number, number][];
  /** Wohin ein Stein von einem Punkt aus mit einem Schritt kommt. */
  nachbarn: ReadonlyMap<string, readonly string[]>;
  /** Drei Punkte, die eine Mühle bilden. */
  reihen: readonly (readonly [string, string, string])[];
}

const RAND = 15;
const SPALTEN = "abcdefgh";

/** Der Name eines Punkts: Spalte als Buchstabe von links, Reihe als Zahl von unten, wie beim Schach. */
export const punktname = (spalte: number, reihe: number): string => `${SPALTEN[spalte]}${reihe + 1}`;

/** Spalte und Reihe zu einem Punktnamen, beide ab 0. */
export const spalteReihe = (punkt: string): [number, number] => [SPALTEN.indexOf(punkt[0]), Number(punkt.slice(1)) - 1];

/** Ein Liniennetz aus Wegen; auf jedem Weg liegen die Punkte in ihrer Reihenfolge. */
function netz(groesse: number, schritt: number, stein: number, wege: [number, number][][], reihen: Brett["reihen"]): Brett {
  const mass = 2 * RAND + (groesse - 1) * schritt;
  const lage = ([spalte, reihe]: [number, number]): Punktlage => ({ x: RAND + spalte * schritt, y: mass - RAND - reihe * schritt });
  const punkte = new Map<string, Punktlage>();
  const nachbarn = new Map<string, string[]>();
  const verbinde = (von: string, nach: string) => nachbarn.set(von, [...(nachbarn.get(von) ?? []), nach]);
  for (const weg of wege) {
    weg.forEach((p) => punkte.set(punktname(...p), lage(p)));
    for (let i = 1; i < weg.length; i++) {
      const [a, b] = [punktname(...weg[i - 1]), punktname(...weg[i])];
      verbinde(a, b);
      verbinde(b, a);
    }
  }
  const linien = wege.map((weg): [number, number, number, number] => {
    const [a, b] = [lage(weg[0]), lage(weg[weg.length - 1])];
    return [a.x, a.y, b.x, b.y];
  });
  return { breite: mass, hoehe: mass, stein, punkte, linien, nachbarn, reihen };
}

const reihe = (weg: [number, number][]) => weg.map((p) => punktname(...p)) as [string, string, string];

function kleineMuehle(): Brett {
  const gerade = [0, 1, 2].flatMap((i): [number, number][][] => [[[0, i], [1, i], [2, i]], [[i, 0], [i, 1], [i, 2]]]);
  const wege: [number, number][][] = [...gerade, [[0, 0], [1, 1], [2, 2]], [[0, 2], [1, 1], [2, 0]]];
  return netz(3, 60, 10, wege, wege.map(reihe));
}

function grosseMuehle(): Brett {
  const seiten = [0, 1, 2].flatMap((k): [number, number][][] => {
    const g = 6 - k;
    return [[[k, k], [3, k], [g, k]], [[k, g], [3, g], [g, g]], [[k, k], [k, 3], [k, g]], [[g, k], [g, 3], [g, g]]];
  });
  const stege: [number, number][][] = [[[0, 3], [1, 3], [2, 3]], [[4, 3], [5, 3], [6, 3]], [[3, 0], [3, 1], [3, 2]], [[3, 4], [3, 5], [3, 6]]];
  const wege = [...seiten, ...stege];
  return netz(7, 26, 9, wege, wege.map(reihe));
}

function alquerque(): Brett {
  const fuenf = [0, 1, 2, 3, 4];
  const wege: [number, number][][] = fuenf.flatMap((i): [number, number][][] => [fuenf.map((n) => [n, i]), fuenf.map((n) => [i, n])]);
  for (const versatz of [-2, 0, 2]) {
    const schraeg = fuenf.filter((n) => n + versatz >= 0 && n + versatz <= 4);
    wege.push(schraeg.map((n) => [n, n + versatz]), schraeg.map((n) => [4 - n, n + versatz]));
  }
  return netz(5, 39, 11, wege, []);
}

const FELD = 21;

function schach(): Brett {
  const rand = 9;
  const mass = 8 * FELD + 2 * rand;
  const punkte = new Map<string, Punktlage>();
  for (let s = 0; s < 8; s++) for (let r = 0; r < 8; r++) punkte.set(punktname(s, r), { x: rand + (s + 0.5) * FELD, y: mass - rand - (r + 0.5) * FELD });
  return { breite: mass, hoehe: mass, stein: 8.6, punkte, linien: [], nachbarn: new Map(), reihen: [] };
}

/** Breite eines Hauses, des Stegs in der Mitte und des Randes beim Wurfzabelbrett. */
export const ZABEL = { haus: 20.5, steg: 9, rand: 11 };

/** Die 24 Häuser: unten von rechts nach links 1 bis 12, oben von links nach rechts 13 bis 24. */
function zabel(): Brett {
  const { haus, steg, rand } = ZABEL;
  const breite = 2 * rand + 12 * haus + steg;
  const hoehe = 190;
  const punkte = new Map<string, Punktlage>();
  for (let n = 1; n <= 24; n++) {
    const spalte = n <= 12 ? 12 - n : n - 13;
    punkte.set(String(n), { x: rand + (spalte + 0.5) * haus + (spalte >= 6 ? steg : 0), y: n <= 12 ? hoehe - rand : rand });
  }
  return { breite, hoehe, stein: 8, punkte, linien: [], nachbarn: new Map(), reihen: [] };
}

const FLAECHE = { breite: 200, hoehe: 130 };

/** Auf einer freien Fläche ist jede Stelle ein Punkt: `x-y`, wahlweise mit Drehung `x-y-90`, gemessen von links oben. */
class FreiePunkte extends Map<string, Punktlage> {
  get(ort: string): Punktlage | undefined {
    const [, x, y, dreh] = ort.match(/^(\d+)-(\d+)(?:-(\d+))?$/) ?? [];
    if (!x || Number(x) > FLAECHE.breite || Number(y) > FLAECHE.hoehe) return undefined;
    return { x: Number(x), y: Number(y), ...(dreh && { dreh: Number(dreh) }) };
  }
  has(ort: string): boolean {
    return !!this.get(ort);
  }
}

const flaeche = (): Brett => ({ ...FLAECHE, stein: 6, punkte: new FreiePunkte(), linien: [], nachbarn: new Map(), reihen: [] });

const gebaut = new Map<Brettart, Brett>();
const BAU: Record<Brettart, () => Brett> = { "muehle-klein": kleineMuehle, muehle: grosseMuehle, alquerque, zabel, schach, platz: flaeche, tisch: flaeche };

/** Das Brett einer Art; jedes wird nur einmal berechnet. */
export function brettVon(art: Brettart): Brett {
  const vorhanden = gebaut.get(art) ?? BAU[art]();
  gebaut.set(art, vorhanden);
  return vorhanden;
}

export const BRETTARTEN = Object.keys(BAU) as Brettart[];
