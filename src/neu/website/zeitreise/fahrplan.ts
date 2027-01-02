/* Was die Zeitreise wann zeigt: Stationen, Besitz, Orte und der Weg der Kamera. Längen in Kartenpunkten. */

type Punkt = [number, number];

/** Eine Station der Reise. Zeiten in Bildschirmhöhen, die seit dem Anfang gerollt sind. */
export interface Station {
  /** Verbindet die Station mit ihrem Text in der Seite. */
  name: string;
  jahr: number;
  ankunft: number;
  nah: number;
  abfahrt: number;
  /** Davor zeigt die Karte das ganze damalige „Deutschland“. */
  mitUebersicht?: boolean;
  /** Zwischenhalt: kleinere Marke auf dem Zeitstrahl. */
  kurz?: boolean;
}

/** Am Ende der Reise steht die Karte still, bis der nächste Abschnitt kommt. */
export const ENDE = 8.6;
/** Hier beginnt die Reise; davor läge im Fahrplan noch der Anflug auf die erste Station. */
export const ANFANG = 1.75;

export const STATIONEN: Station[] = [
  { name: "1300", jahr: 1300, ankunft: 1.45, nah: 1.95, abfahrt: 2.45, mitUebersicht: true },
  { name: "1355", jahr: 1355, ankunft: 2.65, nah: 2.65, abfahrt: 3, kurz: true },
  { name: "1381", jahr: 1381, ankunft: 3.2, nah: 3.2, abfahrt: 3.55, kurz: true },
  { name: "1544", jahr: 1544, ankunft: 3.75, nah: 3.75, abfahrt: 4.1, kurz: true },
  { name: "1744", jahr: 1744, ankunft: 4.3, nah: 4.3, abfahrt: 4.65, kurz: true },
  { name: "1803", jahr: 1803, ankunft: 4.85, nah: 4.85, abfahrt: 5.2, kurz: true },
  { name: "1813", jahr: 1813, ankunft: 5.4, nah: 5.4, abfahrt: 5.8, kurz: true },
  { name: "1815", jahr: 1815, ankunft: 6.05, nah: 6.4, abfahrt: 6.75, mitUebersicht: true },
  { name: "1866", jahr: 1866, ankunft: 6.95, nah: 6.95, abfahrt: 7.3, kurz: true },
  { name: "1916", jahr: 1916, ankunft: 7.5, nah: 7.8, abfahrt: 8.1, mitUebersicht: true },
  { name: "heute", jahr: new Date().getFullYear(), ankunft: 8.3, nah: 8.3, abfahrt: ENDE },
];

/** Lage auf dem Zeitstrahl, nur ungefähr nach Jahren: 1803 und 1815 dürfen sich auch am Handy nicht berühren. */
export const PLATZ = [0, 0.1, 0.18, 0.28, 0.39, 0.46, 0.52, 0.59, 0.69, 0.79, 1];

export const NASSAU = "#1d4f8c";
/** Nebenlinien und verlorene Gebiete. */
export const ZWEIG = "#6f9ed8";
export const NORD = "#a9bfd8";
/** Ab 1544 das Haus Oranien. */
export const ORANIEN = "#d9731a";
/** Gebiet, das die Linien gemeinsam regierten. */
export const GEMEINSAM = "#5d86b8";
/** Die preußische Provinz Hessen-Nassau. */
export const PROVINZ = "#2b2925";
export const HESSEN = "#ffc124";

/**
 * Nassauischer Besitz: Umriss, Farbe und Deckkraft an jeder Station. Blau sind
 * die Linien südlich der Lahn und das spätere Herzogtum.
 */
export const BESITZ: [string, string, number[]][] = [
  ["ot13", NORD, [1]],
  ["wb13", NASSAU, [1]],
  ["id13", NASSAU, [1]],
  ["ot14", NORD, [0, 1, 1]],
  ["wb14", ZWEIG, [0, 1, 1]],
  ["id14", NASSAU, [0, 1, 1]],
  ["ot18", ORANIEN, [0, 0, 0, 1, 1, 1, 1]],
  ["via", ORANIEN, [0, 0, 0, 1, 1]],
  ["saar", ZWEIG, [0, 0, 1, 1, 1]],
  ["srw", ZWEIG, [0, 0, 0, 1, 1]],
  ["stauf", ZWEIG, [0, 0, 0, 1, 1]],
  ["wb18", ZWEIG, [0, 0, 0, 1, 1]],
  ["us18", ZWEIG, [0, 0, 0, 1]],
  ["us18", NASSAU, [0, 0, 0, 0, 1]],
  ["id18", NASSAU, [0, 0, 0, 1, 1]],
  ["gem", GEMEINSAM, [1, 1, 1, 1, 1]],
  ["ge03", ZWEIG, [0, 0, 0, 0, 0, 1]],
  ["st03", NASSAU, [0, 0, 0, 0, 0, 1]],
  ["hz13", NASSAU, [0, 0, 0, 0, 0, 0, 1]],
  ["n1916", PROVINZ, [0, 0, 0, 0, 0, 0, 0, 0, 0.2, 0.92]],
  ["n1815", NASSAU, [0, 0, 0, 0, 0, 0, 0, 1, 0.95]],
];

/** 1803 links des Rheins verloren; danach nur noch gestrichelt. */
export const VERLOREN = ["saar", "srw", "stauf"];

/** Pfeile von einer Residenz zur nächsten: Nummer der Station, Anfang, Scheitel, Ende. */
export const BOEGEN: [number, Punkt, Punkt, Punkt][] = [
  [2, [210.1, 291.8], [170, 315], [162.7, 361.3]],
  [4, [219.7, 300.6], [201.5, 304], [208.4, 317]],
  [5, [162.7, 361.3], [199, 341], [204.3, 317.5]],
  [6, [211.4, 277.3], [120, 262], [75.7, 194]],
];

export const WIESBADEN: Punkt = [208.7, 314.5];

/** Eine Beschriftung auf der Karte. */
export interface Schild {
  /** Deutscher Name; wie der Ort in den anderen Sprachen heißt, steht in `namen.ts`. */
  name: string;
  ort: Punkt;
  /** Je Station „1“, wenn das Schild dort steht. */
  wann: string;
  klasse?: string;
  /** Links neben dem Punkt statt rechts. */
  links?: boolean;
  /** Ohne Punkt, mittig auf seiner Stelle. */
  mittig?: boolean;
  /** Steht immer da und nicht erst, wenn die Karte nah herangeht. */
  immer?: boolean;
  /** Ein Reich: nur in der Übersicht, nah verschwindet es. */
  reich?: boolean;
  /** Am Handy ist dafür kein Platz. */
  amHandyOhne?: boolean;
}

export const HESSEN_HEUTE = "Hessen heute";

export const SCHILDER: Schild[] = [
  { name: "Wiesbaden", ort: WIESBADEN, wann: "11111011111", klasse: "ohne" },
  { name: "Burg Nassau", ort: [193.2, 300.9], wann: "10000000000", links: true },
  { name: "Weilburg", ort: [210.1, 291.8], wann: "11101001000" },
  { name: "Idstein", ort: [209.9, 306.8], wann: "11000000000" },
  { name: "Usingen", ort: [219.7, 300.6], wann: "00001000000" },
  { name: "Biebrich", ort: [208.4, 317], wann: "00001000000", links: true },
  { name: "Limburg", ort: [202.8, 297.1], wann: "10000001000", links: true, amHandyOhne: true },
  { name: "Frankfurt", ort: [224.7, 313.2], wann: "10000001000", amHandyOhne: true },
  { name: "Koblenz", ort: [186.1, 298.4], wann: "10000001001", links: true },
  { name: "Kassel", ort: [254.6, 245.9], wann: "00000000111" },
  { name: HESSEN_HEUTE, ort: [245, 281], wann: "11111111110", klasse: "ohne hh", mittig: true, immer: true },
  { name: "Saarbrücken", ort: [162.7, 361.3], wann: "00100100000" },
  { name: "Dillenburg", ort: [211.4, 277.3], wann: "00010010000", links: true },
  { name: "Höchst", ort: [219.8, 313.7], wann: "00000100000" },
  { name: "Königstein", ort: [217.1, 309.1], wann: "00000100000", amHandyOhne: true },
  { name: "Eltville", ort: [204.3, 317.5], wann: "00000100000", links: true },
  { name: "Ottonische Linie", ort: [204, 272], wann: "10000000000", klasse: "ohne gebiet", mittig: true, amHandyOhne: true },
  { name: "Nassau-Dillenburg", ort: [203.6, 267.5], wann: "00010000000", klasse: "ohne gebiet hell", mittig: true },
  { name: "Nassau-Oranien", ort: [202.6, 284.2], wann: "00001000000", klasse: "ohne gebiet hell", mittig: true },
  { name: "Walramische Linie", ort: [226, 302.5], wann: "10000000000", klasse: "ohne gebiet", mittig: true, amHandyOhne: true },
  { name: "Den Haag", ort: [75.7, 194], wann: "00000010000" },
  { name: "Niederlande", ort: [108, 178], wann: "00000010000", klasse: "ohne leis", mittig: true },
  { name: "Hessen", ort: [243, 280], wann: "00000000001", klasse: "ohne hh", mittig: true, immer: true },
  { name: "Rheinland-Pfalz", ort: [186, 325], wann: "00000000001", klasse: "ohne leis", mittig: true, amHandyOhne: true },
  { name: "Heiliges Römisches Reich", ort: [330, 360], wann: "10000000000", klasse: "ohne reich", mittig: true, reich: true },
  { name: "Deutscher Bund", ort: [330, 352], wann: "00000001000", klasse: "ohne reich", mittig: true, reich: true },
  { name: "Deutsches Reich", ort: [320, 345], wann: "00000000010", klasse: "ohne reich", mittig: true, reich: true },
];

/** Kartenmitte und gezeigte Höhe, je einmal für quer und für hochkant. */
export type Blick = { mitte: Punkt; hoehe: number };
type Blickpaar = { quer: Blick; hoch: Blick };

const blick = (x: number, y: number, hoehe: number): Blick => ({ mitte: [x, y], hoehe });
const paar = (quer: Blick, hoch = quer): Blickpaar => ({ quer, hoch });

/** Der nahe Blick je Station. */
export const NAH: Blickpaar[] = [
  paar(blick(213, 293, 96), blick(213, 297, 80)),
  paar(blick(212, 300, 62)),
  paar(blick(204, 318, 124), blick(192, 322, 120)),
  paar(blick(212, 290, 84)),
  paar(blick(212, 302, 58)),
  paar(blick(201, 321, 126), blick(190, 327, 116)),
  paar(blick(142, 250, 210), blick(161, 262, 225)),
  paar(blick(211, 298, 86)),
  paar(blick(228, 280, 128)),
  paar(blick(236, 262, 190)),
  paar(blick(232, 284, 172)),
];

const REICH = paar(blick(222, 292, 470), blick(262, 290, 470));
/** Die Übersicht vor einer Station. */
export const WEIT: Record<number, Blickpaar> = { 0: REICH, 7: REICH, 9: paar(blick(240, 270, 470), blick(262, 270, 470)) };
