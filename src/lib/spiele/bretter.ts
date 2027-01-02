import { JAHRESZEITEN, PLANETEN, type Farbe } from "./farben";

/** Bretter mit Feldern wie beim Schach. */
export type Schachbrett = "schach" | "schach-vier" | "kurier" | "schach-12";
/** Bretter, auf deren Häusern mehrere Steine stehen. */
export type Hausbrett = "zabel" | "zabel-28" | "welt" | "planeten";
/** Die Bretter des Bandes, gezeichnet in Millimetern, damit sie sich in wahrer Größe drucken lassen. */
export type Spielbrett = "muehle-klein" | "muehle" | "alquerque" | "sphaeren" | Schachbrett | Hausbrett;

/** Dazu zwei freie Flächen für alles ohne Brett: draußen auf der Wiese und auf dem Tisch. */
export type Brettart = Spielbrett | "platz" | "tisch";

export const istFlaeche = (art: Brettart): art is "platz" | "tisch" => art === "platz" || art === "tisch";

interface Punktlage {
  x: number;
  y: number;
  /** Drehung im Uhrzeigersinn, in Grad; nur auf freien Flächen. */
  dreh?: number;
  /** In diese Richtung stapeln sich die Steine eines Hauses; der Punkt liegt dann am Rand. */
  innen?: [number, number];
}

/** Wo neben oder auf dem Brett liegt, was eine Farbe in der Hand oder schon draußen hat. */
interface Ablage {
  x: number;
  y: number;
  /** Abstand von einem Stein zum nächsten. */
  schritt: [number, number];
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
  /** Nur bei Brettern für mehr als zwei; sonst liegen die Steine über und unter dem Brett. */
  ablagen?: Partial<Record<Farbe, Ablage>>;
}

const RAND = 15;
const SPALTEN = "abcdefghijkl";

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
const FELDRAND = 9;
/** Wie viele Spalten und Reihen die Bretter mit Feldern haben. */
export const FELDER: Record<Schachbrett, [spalten: number, reihen: number]> = { schach: [8, 8], "schach-vier": [8, 8], kurier: [12, 8], "schach-12": [12, 12] };

function felderbrett(art: Schachbrett): Brett {
  const [spalten, reihen] = FELDER[art];
  const [breite, hoehe] = [spalten * FELD + 2 * FELDRAND, reihen * FELD + 2 * FELDRAND];
  const punkte = new Map<string, Punktlage>();
  for (let s = 0; s < spalten; s++) for (let r = 0; r < reihen; r++) punkte.set(punktname(s, r), { x: FELDRAND + (s + 0.5) * FELD, y: hoehe - FELDRAND - (r + 0.5) * FELD });
  const schritt = FELD * 0.42;
  const ecke = (x: number, y: number): Ablage => ({ x: x < 0 ? FELD / 2 : breite - FELD / 2, y: y < 0 ? -FELD / 2 - 2 : hoehe + FELD / 2 + 2, schritt: [-x * schritt, 0] });
  const ablagen = art === "schach-vier" ? { gruen: ecke(1, -1), rot: ecke(-1, -1), schwarz: ecke(-1, 1), weiss: ecke(1, 1) } : undefined;
  return { breite, hoehe, stein: 8.6, punkte, linien: [], nachbarn: new Map(), reihen: [], ablagen };
}

/** Breite eines Hauses, des Stegs in der Mitte und des Randes beim Wurfzabelbrett. */
export const ZABEL = { haus: 20.5, steg: 9, rand: 11 };
/** So viele Steine stehen auf einem Haus nebeneinander, bevor sie zusammenrücken. */
export const OHNE_GEDRAENGE: Record<Hausbrett, number> = { zabel: 5, "zabel-28": 5, welt: 3, planeten: 3 };

export const istHausbrett = (art: Brettart): art is Hausbrett => art in OHNE_GEDRAENGE;
export const istSchachbrett = (art: Brettart): art is Schachbrett => art in FELDER;

/** Die Häuser: unten von rechts nach links, oben weiter von links nach rechts; je Seite zwei Felder. */
function zabel(jeFeld: number): Brett {
  const { haus, steg, rand } = ZABEL;
  const jeSeite = 2 * jeFeld;
  const breite = 2 * rand + jeSeite * haus + steg;
  const hoehe = 190;
  const punkte = new Map<string, Punktlage>();
  for (let n = 1; n <= 2 * jeSeite; n++) {
    const unten = n <= jeSeite;
    const spalte = unten ? jeSeite - n : n - jeSeite - 1;
    punkte.set(String(n), { x: rand + (spalte + 0.5) * haus + (spalte >= jeFeld ? steg : 0), y: unten ? hoehe - rand : rand, innen: [0, unten ? -1 : 1] });
  }
  return { breite, hoehe, stein: 8, punkte, linien: [], nachbarn: new Map(), reihen: [] };
}

/** Ein Punkt auf einem Kreis; der Winkel zählt in Grad gegen den Uhrzeigersinn ab rechts. */
export function imKreis(mitte: number, radius: number, grad: number): { x: number; y: number } {
  const winkel = (grad * Math.PI) / 180;
  return { x: mitte + radius * Math.cos(winkel), y: mitte - radius * Math.sin(winkel) };
}

/** Der Ring der 24 Häuser von „Die Welt“: gegen den Uhrzeigersinn, Grün rechts oben beginnt bei 1. */
export const WELT = { mass: 240, ring: 104 };

function welt(): Brett {
  const { mass, ring } = WELT;
  const punkte = new Map<string, Punktlage>();
  for (let n = 1; n <= 24; n++) {
    const grad = (n - 0.5) * 15;
    const { x, y } = imKreis(mass / 2, ring, grad);
    punkte.set(String(n), { x, y, innen: [(mass / 2 - x) / ring, (mass / 2 - y) / ring] });
  }
  const ablagen = Object.fromEntries(JAHRESZEITEN.map((farbe, i) => {
    const { x, y } = imKreis(mass / 2, mass * 0.62, 45 + 90 * i);
    return [farbe, { x, y, schritt: [0, -1.7] }];
  })) as Brett["ablagen"];
  return { breite: mass, hoehe: mass, stein: 7.6, punkte, linien: [], nachbarn: new Map(), reihen: [], ablagen };
}

/** Die sieben Kreise der Planeten, von außen nach innen, mit so vielen Feldern wie im Buch der Spiele. */
export const SPHAEREN = { mass: 260, aussen: 104, innen: 32, felder: [84, 72, 60, 48, 36, 24, 12] };
export const TIERKREIS = ["Widder", "Stier", "Zwillinge", "Krebs", "Löwe", "Jungfrau", "Waage", "Skorpion", "Schütze", "Steinbock", "Wassermann", "Fische"] as const;

/** Wie breit ein Kreis des Sphärenbretts ist. */
export const KREISBREITE = (SPHAEREN.aussen - SPHAEREN.innen) / SPHAEREN.felder.length;

function sphaeren(): Brett {
  const { mass, aussen, felder } = SPHAEREN;
  const punkte = new Map<string, Punktlage>();
  PLANETEN.forEach((planet, kreis) => {
    const anzahl = felder[kreis];
    // Der Widder beginnt ganz oben, von dort geht es gegen den Uhrzeigersinn.
    for (let n = 1; n <= anzahl; n++) punkte.set(`${planet}-${n}`, imKreis(mass / 2, aussen - (kreis + 0.5) * KREISBREITE, 90 + ((n - 0.5) * 360) / anzahl));
  });
  return { breite: mass, hoehe: mass, stein: 6.4, punkte, linien: [], nachbarn: new Map(), reihen: [] };
}

/** Das Siebeneck: jede Seite mit sieben Häusern gehört einem Planeten. */
export const SIEBENECK = { mass: 260, umkreis: 124, seiten: 7, jeSeite: 7 };
/** Die Ecke, an der eine Seite von innen gesehen links beginnt; Saturn sitzt oben. */
export const siebeneckEcke = (n: number) => imKreis(SIEBENECK.mass / 2, SIEBENECK.umkreis, 90 - 180 / SIEBENECK.seiten + (n * 360) / SIEBENECK.seiten);

function planeten(): Brett {
  const { mass, seiten, jeSeite } = SIEBENECK;
  const punkte = new Map<string, Punktlage>();
  for (let seite = 0; seite < seiten; seite++) {
    const [a, b] = [siebeneckEcke(seite), siebeneckEcke(seite + 1)];
    const mitte = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
    const weit = Math.hypot(mass / 2 - mitte.x, mass / 2 - mitte.y);
    const innen: [number, number] = [(mass / 2 - mitte.x) / weit, (mass / 2 - mitte.y) / weit];
    for (let n = 0; n < jeSeite; n++) {
      // An den Ecken rücken die Häuser etwas zusammen, sonst überschneiden sich ihre Stapel.
      const anteil = 0.13 + (0.74 * n) / (jeSeite - 1);
      punkte.set(String(seite * jeSeite + n + 1), { x: a.x + (b.x - a.x) * anteil + innen[0] * 5, y: a.y + (b.y - a.y) * anteil + innen[1] * 5, innen });
    }
  }
  return { breite: mass, hoehe: mass, stein: 6, punkte, linien: [], nachbarn: new Map(), reihen: [] };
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
const BAU: Record<Brettart, () => Brett> = {
  "muehle-klein": kleineMuehle, muehle: grosseMuehle, alquerque, zabel: () => zabel(6), "zabel-28": () => zabel(7), welt, sphaeren, planeten,
  schach: () => felderbrett("schach"), "schach-vier": () => felderbrett("schach-vier"), kurier: () => felderbrett("kurier"), "schach-12": () => felderbrett("schach-12"),
  platz: flaeche, tisch: flaeche,
};

/** Das Brett einer Art; jedes wird nur einmal berechnet. */
export function brettVon(art: Brettart): Brett {
  const vorhanden = gebaut.get(art) ?? BAU[art]();
  gebaut.set(art, vorhanden);
  return vorhanden;
}

export const BRETTARTEN = Object.keys(BAU) as Brettart[];
