import { kennungenImText } from "@/lib/bibliothek";
import { kurzname } from "@/lib/kurzname";
import { anleitungMaengel, type Spielanleitung } from "@/lib/spiele/anleitung";
import { uebungsMaengel, type Uebungsbuch } from "@/lib/uebungen";

/**
 * Ausgearbeitete Kapitel: der Aufbau ihrer Dateien und was die Seite daraus liest.
 *
 * Der Text ist Markdown mit eingestreuten Blöcken (```` ```bilder ````,
 * ```` ```zeitleiste ```` …); Figur, Auslage, Liste, Modelle, Blätter, Spiele und
 * Übungen stehen als Daten im Kopf der Datei. Standard: docs/wissensbibliothek-standard.md, „Ausgearbeitete Kapitel“.
 */

export type Urteil = "passt" | "möglich" | "begründete Abweichung" | "passt nicht" | "noch offen";

/** Wie ein Urteil heißt, mit dem ein Satz oder ein Schild beginnt. */
export const URTEIL: Record<Urteil, string> = {
  passt: "Passt",
  "möglich": "Möglich",
  "begründete Abweichung": "Begründete Abweichung",
  "passt nicht": "Passt nicht",
  "noch offen": "Noch offen",
};

/** Ein Punkt oder Weg im Raum der Figur: rechts, hoch, vor, in Zentimetern. */
export type Punkt = [number, number, number];

/** Woher die Kamera schaut. */
export interface Blick {
  /** Drehung der Figur im Bogenmaß. */
  dreh: number;
  /** Worauf die Kamera zielt. */
  ziel: Punkt;
  /** Wie viele Zentimeter in die Höhe des Bildes passen. */
  hoch: number;
}

/** Ein Bild mit seiner Unterschrift. */
export interface Bildangabe {
  bild: string;
  text?: string;
}

/** Ein Stück, das die Figur trägt; zugleich ein Schritt beim Ankleiden. */
export interface Figurstueck {
  /** Anfang der Knotennamen im Modell, z. B. `kopf` für `kopf/stahlhelm`. */
  id: string;
  /** Kurz, für die Reiter. */
  name: string;
  /** Auf dem Schild, wenn die Figur zerlegt ist. Ohne Angabe der Name. */
  schild?: string;
  titel: string;
  text: string;
  /** Die Form, mit der die Figur beginnt. */
  form?: string;
  blick: Blick;
  /** Wohin das Stück beim Zerlegen rückt. */
  weg?: Punkt;
  /** Wo sein Schild ansetzt. */
  punkt?: Punkt;
  foto?: Bildangabe;
  /** Aufzählungen unter dem Text, etwa was in den Tornister kommt. */
  listen?: { titel: string; punkte: string[] }[];
  /** Wohin es von hier weitergeht: `#wahl`, eine Stelle im Band oder eine Adresse. */
  links?: { text: string; ziel: string }[];
}

/** Eine Kleinigkeit an einer Ausführung, die man an- und ausschalten kann. */
export interface Schalter {
  id: string;
  name: string;
  an: string;
  aus: string;
  /** Nur bei diesen Anlässen wählbar; sonst legt eine Regel fest, was gilt. */
  bei?: string[];
}

/** Eine Ausführung, die statt der ersten am Platz sitzen kann. */
export interface Ausfuehrung {
  form: string;
  name: string;
  auch?: string;
  /** Je Anlass das Urteil; `*` gilt für alle übrigen. */
  urteil: Record<string, { urteil: Urteil; text: string }>;
  schalter?: Schalter[];
  mehr?: string;
  /** Auf dem Schild des Stücks, solange diese Ausführung gewählt ist. */
  schild?: string;
  /** Was an anderen Plätzen mit umspringt, z. B. `rock: feldrock`. */
  setzt?: Record<string, string>;
}

/** Die Auswahl „Was geht noch?“. */
export interface Figurwahl {
  titel?: string;
  text?: string;
  anlaesse?: { id: string; name: string }[];
  /**
   * `stueck` ist ein Stück der Figur oder ein eigener Name für eine Wahl, die
   * mehrere Stücke betrifft, etwa `kompanie`; die Regeln setzen sie dann um.
   */
  plaetze: { stueck: string; name: string; arten: Ausfuehrung[] }[];
}

/**
 * Wann ein Stück eine andere Form annimmt als gewählt oder wegbleibt. Alle
 * Bedingungen müssen gelten; die erste passende Regel zählt.
 */
export interface Formregel {
  stueck: string;
  form?: string;
  /** Die Figur trägt das Stück dann nicht. */
  abgelegt?: boolean;
  /**
   * `anlass`, `zerlegt` (ja), `ohne` (Stück, das gerade nicht getragen wird),
   * ein Schalter (ja/nein) oder ein Stück mit der Form, die es haben muss.
   */
  wenn: Record<string, string>;
}

export interface Figurdaten {
  modell: string;
  /** Zeigt die Figur, bis jemand das Modell öffnet, und wenn der Browser kein 3D kann. */
  standbild: string;
  beschreibung?: string;
  titel: string;
  text: string;
  /** Der Knoten, der immer zu sehen ist. */
  koerper: string;
  blicke: { ganz: Blick; zerlegt: Blick };
  stuecke: Figurstueck[];
  wahl?: Figurwahl;
  regeln?: Formregel[];
}

/** Lage auf dem Tisch: Mitte x und y, Breite (Tausendstel der Tischbreite), Drehung in Grad. */
export type Tischplatz = [number, number, number, number];

export interface Auslagestueck {
  id: string;
  name: string;
  bild: string;
  urteil?: Urteil;
  text: string;
  /** Die Zeile der Liste, zu der das Stück gehört, ab 1. */
  zeile?: number;
  /** Das Stück der Figur, an dem es zu sehen ist. */
  figur?: string;
  breit: Tischplatz;
  schmal: Tischplatz;
}

export interface Auslagedaten {
  /** Höhe des breiten und des schmalen Tisches in Tausendsteln der Breite. */
  hoehe: { breit: number; schmal: number };
  stuecke: Auslagestueck[];
}

/** Eine Zeile der Liste zum Abhaken. */
export interface Listenzeile {
  name: string;
  text?: string;
  /** Ein Stück der Figur oder `wahl`. */
  figur?: string;
  /** Wo im Band mehr dazu steht, z. B. `#kapitel-8-tunika`. */
  ziel?: string;
}

/** Ein Satz mit einem Stichwort davor, etwa „Belegt“ oder „Angenommen“. */
export interface Angabe {
  name: string;
  text: string;
}

/** Ein Teil eines Modells, das sich einzeln hervorheben lässt, etwa ein Schnittteil. */
export interface Modellteil {
  name: string;
  /** Auf dem Schild am Modell. Ohne Angabe der Name, bei mehreren Knoten der des Knotens. */
  schild?: string;
  anzahl?: number;
  mass?: string;
  herkunft?: string;
  /** Namen der Knoten im Modell; gleiche Teile teilen sich einen Namen. */
  knoten: string[];
}

/** Eine Ansicht eines Stücks. Ansichten mit derselben Datei gehen weich ineinander über. */
export interface Modellblick {
  name: string;
  modell: string;
  /** Die Gestalt im Modell, die hier gilt; welche es gibt, steht in der Datei unter `gestalten`. Ohne Angabe der Anfang. */
  gestalt?: string;
  /** Knoten, die in dieser Ansicht fehlen. */
  verborgen?: string[];
  /** Die Teile tragen Schilder. */
  schilder?: boolean;
  /** Von vorn statt schräg, für flach Ausgelegtes. */
  vorn?: boolean;
  /** Fast von der Seite statt schräg von oben, für Langes und Schmales. */
  laengs?: boolean;
  /** Wie groß es im Bild steht; 1 lässt ringsum Luft, 1.2 ist ein Fünftel größer. */
  fuellt?: number;
  /**
   * Welche Stelle in der Bildmitte steht, als Anteile der Länge, Höhe und Tiefe
   * (von links, unten und hinten). Ohne Angabe die Mitte.
   */
  auf?: [laenge: number, hoehe: number, tiefe: number];
  text?: string;
}

/** Ein Gerät oder Gewand zum Drehen. */
export interface Schaustueck {
  id: string;
  name: string;
  /** Was es von anderen Stücken gleichen Namens unterscheidet, etwa die Länge. Sie teilen sich einen Reiter. */
  fassung?: string;
  text?: string;
  angaben?: Angabe[];
  /** Die Bildtafel mit den Quellen. */
  tafel?: string;
  teile?: Modellteil[];
  ansichten: Modellblick[];
}

/** Modelle zum Aussuchen und Drehen, alle auf derselben Bühne. */
export interface Modellschau {
  titel?: string;
  text?: string;
  /** Zeigt das erste Stück, bis jemand ein Modell öffnet. */
  standbild?: string;
  gruppen: {
    id: string;
    name: string;
    /** Das Standbild, wenn ein Block nur diese Gruppe zeigt. */
    standbild?: string;
    /** Wonach sich die Fassungen unterscheiden, etwa „Länge der Tunika“. */
    fassungen?: string;
    stuecke: Schaustueck[];
  }[];
}

/** Was zuletzt gewählt wurde. Es bleibt gemerkt, auch wenn ein Stück dazwischen es nicht hat. */
export interface Schauwahl {
  stueck: Schaustueck;
  fassung?: string;
  /** Name der Ansicht. */
  ansicht?: string;
}

/** Alle Fassungen eines Stücks, ohne weitere nur es selbst. */
export const fassungenVon = (stuecke: Schaustueck[], stueck: Schaustueck): Schaustueck[] =>
  stueck.fassung ? stuecke.filter((s) => s.fassung && s.name === stueck.name) : [stueck];

const hatAnsicht = (stueck: Schaustueck, name: string | undefined) => stueck.ansichten.some((a) => a.name === name);

/**
 * Sucht Fassung und Ansicht, die der Wahl am nächsten kommen.
 *
 * Fehlt die gewählte Ansicht, gilt die letzte davor: Eine Tunika ohne Kapuze
 * steht „getragen“ da, wenn am Skapulier die Kapuze abgesetzt war.
 */
export function zurWahl(stuecke: Schaustueck[], wahl: Schauwahl): { stueck: Schaustueck; ansicht: Modellblick | undefined } {
  const fassungen = fassungenVon(stuecke, wahl.stueck);
  const gewuenscht = fassungen.filter((s) => s.fassung === wahl.fassung);
  const mitAnsicht = (s: Schaustueck) => hatAnsicht(s, wahl.ansicht);
  const stueck = gewuenscht.find(mitAnsicht) ?? fassungen.find(mitAnsicht) ?? gewuenscht[0] ?? wahl.stueck;
  const reihe = stuecke.find(mitAnsicht)?.ansichten.map((a) => a.name) ?? [];
  const davor = reihe.slice(0, reihe.indexOf(wahl.ansicht ?? "") + 1).reverse();
  const name = davor.find((n) => hatAnsicht(stueck, n));
  return { stueck, ansicht: stueck.ansichten.find((a) => a.name === name) ?? stueck.ansichten[0] };
}

/** Ein Blatt zum Nachzeichnen, Schritt für Schritt. */
export interface Zeichenblatt {
  nr: number;
  titel: string;
  text?: string;
  tafel?: string;
  angaben?: Angabe[];
  schritte: { bild: string; text: string }[];
}

/** Zeichenblätter, nach Übungen geordnet. */
export interface Zeichenbuch {
  titel?: string;
  text?: string;
  gruppen: { id: string; name: string; blaetter: Zeichenblatt[] }[];
}

/** Das große Bild der Titelseite; es steht beim Einstieg in den Band. */
export interface Titelbild {
  /** Pfad im Ordner `bilder/`. */
  bild: string;
  /** Der kurze Satz unter dem Titel; die Beschreibung des Bandes steht dann im Einstieg. */
  satz?: string;
  /** Die Unterschrift. Sie erscheint, sobald das Bild die Seite füllt. */
  text?: string;
  /** Für Vorleseprogramme; ohne Angabe die Unterschrift. */
  alt?: string;
  /** Welche Stelle immer zu sehen bleibt, in Prozent von links und oben, z. B. „66 40“. */
  ausschnitt?: string;
}

/** Eine Zeichnung, in der Linien beim Scrollen entstehen, etwa Flüsse auf einer Karte. */
export interface Linienbild {
  /** Das fertige Bild, wie es auch im Text steht. */
  bild: string;
  /** Dasselbe Bild ohne diese Linien. */
  ohne: string;
  /** Das Feld, in dem die Wege gemessen sind: links, oben, Breite, Höhe. */
  feld: [number, number, number, number];
  /** Je Linie der Weg wie in SVG und wie breit sie mit etwas Rand ist. */
  wege: { d: string; breite: number }[];
  /** Wie weit das Bild durch das Fenster gewandert ist, wenn die Linien stehen, in Prozent; ohne Angabe 48. */
  bis?: number;
}

/** Ein ausgearbeitetes Kapitel; Kapitel 0 ist der Einstieg in den Band. */
export interface Kapiteltext {
  id: string;
  presentation_id: string;
  chapter: number;
  status: "draft" | "ready";
  body: string | null;
  data: {
    figur?: Figurdaten; auslage?: Auslagedaten; liste?: Listenzeile[]; modelle?: Modellschau; blaetter?: Zeichenbuch; spiele?: Spielanleitung[]; uebungen?: Uebungsbuch;
    titelbild?: Titelbild; linien?: Linienbild[];
    /** Zu Bildern mit kleiner Schrift, etwa Karten, die Fassung fürs Handy: Pfad zu Pfad. */
    handybilder?: Record<string, string>;
  };
  as_of: string;
  updated_at: string;
}

/** Ein Bild im Text. */
export interface Blockbild {
  /** Kennung einer Bildtafel oder Pfad im Ordner `bilder/`. */
  bild: string;
  text: string;
  quelle: string;
  /** Für Vorleseprogramme; ohne Angabe die Unterschrift. */
  alt: string;
  /** Die andere Seite, zu der man es umdreht; nur bei `bilder wenden`. */
  rueckseite?: string;
}

/**
 * Wie Bilder stehen: nebeneinander, am Rand des nächsten Absatzes, schmal, als
 * kleine Zeichnungen, als Figuren mit ihren Merkmalen, randlos groß, zum Umdrehen oder mit einem hohen Bild am
 * Ende. `frei`, `karte`, `stueck` und `schnitt` stehen neben der Überschrift und
 * dem Text über ihnen, `neben` neben den Listen, die folgen.
 */
export type Bildweise = "reihe" | "rand" | "schmal" | "klein" | "figuren" | "gross" | "frei" | "wenden" | "erkennen" | "karte" | "stueck" | "schnitt" | "neben";

/** Was als Daten im Kopf der Datei steht und im Text nur seinen Platz hat. */
export const DATENBLOECKE = ["figur", "auslage", "liste", "modelle", "blaetter", "uebungen"] as const;
type Datenblock = (typeof DATENBLOECKE)[number];
/** Datenblöcke, in denen keine weitere Angabe steht. */
type LeererBlock = Exclude<Datenblock, "modelle">;

/** Ein Stück des Kapiteltexts. */
export type Kapitelblock =
  | { art: "text"; text: string }
  | { art: "ueberschrift"; text: string; anker: string }
  | { art: "bilder"; weise: Bildweise; zeilen?: boolean; bilder: Blockbild[] }
  | { art: "zeitleiste" | "meldungen"; zeilen: { wann: string; text: string }[] }
  | { art: "vergleich"; seiten: { name: string; bild: string; text: string }[] }
  /** Ein Bild mit Nummern; x und y in Prozent der Breite und Höhe. */
  | { art: "stellen"; bild: Blockbild; stellen: { x: number; y: number; name: string; text: string }[] }
  /** Von oben nach unten, je Stufe einer oder mehrere. */
  | { art: "stufen"; stufen: { name: string; text: string; hervor: boolean }[][] }
  | { art: "anzahl"; zeilen: { name: string; zahl: number }[] }
  /** Ein kleiner Satz zu dem, was darüber steht, etwa unter einer Zeichnung. */
  | { art: "hinweis"; text: string }
  /** Kurze Listen nebeneinander, jede mit ihrer kleinen Überschrift. */
  | { art: "spalten"; spalten: string[] }
  /** Vom Großen ins Kleine: je Glied ein Band aus Teilen, das hervorgehobene öffnet sich zum nächsten Glied. */
  | { art: "kette"; glieder: { name: string; text: string; teile: { name: string; breite: number; hervor: boolean }[] }[] }
  /** Spiele aus den Kopfdaten, nach ihren Kennungen; stehen mehrere da, wählt man eins aus. */
  | { art: "spiel"; spiele: string[] }
  /** Modelle aus den Kopfdaten; mit Kennungen nur diese Gruppen. */
  | { art: "modelle"; gruppen: string[] }
  | { art: LeererBlock };

const WEISEN: readonly string[] = ["reihe", "rand", "schmal", "klein", "figuren", "gross", "frei", "wenden", "erkennen", "karte", "stueck", "schnitt", "neben"] satisfies Bildweise[];
const ZAUN = /^```([a-zäöü]+)[ \t]*([^\n]*)\n([\s\S]*?)^```[ \t]*$/gm;
const BILDPFAD = /^[A-Za-z0-9][A-Za-z0-9-]*\/[A-Za-z0-9][\w.-]*\.(?:jpe?g|png|webp|gif)$/i;
const TAFEL = /^[A-Z][A-Z0-9]{1,9}-T\d+$/;

/** Die Adresse einer Überschrift innerhalb ihres Kapitels. */
export const ankerVon = (titel: string): string => kurzname(titel, { laenge: 120 });

const felder = (zeile: string) => zeile.split("|").map((f) => f.trim());
const bildAus = ([bild, text = "", quelle = "", alt = "", rueckseite]: string[]): Blockbild => ({ bild, text, quelle, alt, ...(rueckseite && { rueckseite }) });
const zeilenVon = (inhalt: string) => inhalt.split("\n").map((z) => z.trim()).filter(Boolean);

function textbloecke(text: string): Kapitelblock[] {
  return text.split(/^(###[ \t]+.+)$/m).flatMap((teil): Kapitelblock[] => {
    const titel = teil.match(/^###[ \t]+(.+?)\s*$/)?.[1];
    if (titel) return [{ art: "ueberschrift", text: titel, anker: ankerVon(titel) }];
    return teil.trim() ? [{ art: "text", text: teil.trim() }] : [];
  });
}

/**
 * Zerlegt den Text eines Kapitels in seine Blöcke. Ein Block mit unbekanntem
 * Namen bleibt Text; so geht kein Inhalt verloren.
 */
export function kapitelbloecke(body: string | null | undefined): Kapitelblock[] {
  const text = (body ?? "").replace(/\r\n/g, "\n");
  const bloecke: Kapitelblock[] = [];
  let ende = 0;
  for (const fund of text.matchAll(ZAUN)) {
    const block = blockLesen(fund[1], fund[2].trim(), fund[3]);
    if (!block) continue;
    bloecke.push(...textbloecke(text.slice(ende, fund.index)), block);
    ende = fund.index + fund[0].length;
  }
  return [...bloecke, ...textbloecke(text.slice(ende))];
}

/** Dieselben Blöcke mit jedem Absatz für sich, damit sich einer davon anmerken lässt. */
export const absatzweise = (bloecke: Kapitelblock[]): Kapitelblock[] =>
  bloecke.flatMap((b): Kapitelblock[] => (b.art === "text" ? b.text.split(/\n[ \t]*\n(?=\S)/).map((text) => ({ art: "text", text: text.trim() })) : [b]));

const istDatenblock = (name: string): name is Datenblock => (DATENBLOECKE as readonly string[]).includes(name);

function blockLesen(name: string, zusatz: string, inhalt: string): Kapitelblock | null {
  switch (name) {
    case "bilder":
      return {
        art: "bilder",
        weise: (zusatz.split(/\s+/).find((w) => WEISEN.includes(w)) as Bildweise | undefined) ?? "reihe",
        ...(/\bzeilen\b/.test(zusatz) && { zeilen: true }),
        bilder: zeilenVon(inhalt).map((z) => bildAus(felder(z))),
      };
    case "zeitleiste":
    case "meldungen":
      return { art: name, zeilen: zeilenVon(inhalt).map((z) => { const [wann, ...rest] = felder(z); return { wann, text: rest.join(" | ") }; }) };
    case "vergleich":
      return { art: name, seiten: zeilenVon(inhalt).map((z) => { const [titel, bild = "", ...rest] = felder(z); return { name: titel, bild, text: rest.join(" | ") }; }) };
    case "stellen": {
      const [bild = "", ...zeilen] = zeilenVon(inhalt);
      return {
        art: name,
        bild: bildAus(felder(bild)),
        stellen: zeilen.map((z) => {
          const [lage, titel = "", ...rest] = felder(z);
          const [x, y] = lage.split(/\s+/).map((wert) => Number(wert.replace(",", ".")));
          return { x, y, name: titel, text: rest.join(" | ") };
        }),
      };
    }
    case "stufen":
      return {
        art: name,
        stufen: zeilenVon(inhalt).map((z) => felder(z).filter(Boolean).map((eintrag) => {
          const [titel, ...rest] = eintrag.split(/:\s+/);
          return { name: titel.replace(/\*\*/g, ""), text: rest.join(": "), hervor: titel.startsWith("**") };
        })),
      };
    case "anzahl":
      return { art: name, zeilen: zeilenVon(inhalt).map((z) => { const [titel, zahl] = felder(z); return { name: titel, zahl: Number(zahl) }; }) };
    case "hinweis":
      return { art: name, text: inhalt.trim() };
    case "spalten":
      return { art: name, spalten: inhalt.split(/^(?=####[ \t])/m).map((s) => s.trim()).filter(Boolean) };
    case "kette":
      return {
        art: name,
        glieder: zeilenVon(inhalt).map((z) => {
          const [titel, text = "", teile = ""] = felder(z);
          return {
            name: titel, text,
            teile: teile.split(/\s+\/\s+/).filter(Boolean).map((teil) => {
              const [, bezeichnung, breite] = teil.match(/^(.*?)(?:\s+(\d+))?$/) ?? [];
              return { name: (bezeichnung ?? teil).replace(/\*\*/g, ""), breite: Number(breite ?? 1), hervor: teil.startsWith("**") };
            }),
          };
        }),
      };
    case "spiel":
      return { art: name, spiele: zeilenVon(inhalt) };
    case "modelle":
      return { art: name, gruppen: zeilenVon(inhalt) };
    default:
      return istDatenblock(name) ? { art: name as LeererBlock } : null;
  }
}

/** Hält in einer Stufe einen Platz frei, damit das Hervorgehobene in der Mitte steht und die nächste Stufe an ihm hängt. */
export const FREIER_PLATZ = "–";

/** Unter diesen Adressen im Kapitel stehen Figur, Modelle, Blätter und Übungen. */
export const FIGUR_ANKER = "ankleiden";
export const MODELLE_ANKER = "modelle";
export const BLAETTER_ANKER = "blaetter";
export const UEBUNGEN_ANKER = "uebungen";

/** Die Stellen eines Kapitels, zu denen man springen kann. */
export const kapitelstellen = (bloecke: Kapitelblock[], data: Kapiteltext["data"] = {}): { anker: string; titel: string }[] =>
  bloecke.flatMap((b) => {
    if (b.art === "ueberschrift") return [{ anker: b.anker, titel: b.text }];
    if (b.art === "figur") return [{ anker: FIGUR_ANKER, titel: "Ankleiden" }];
    if (b.art === "modelle" && data.modelle?.titel) return [{ anker: MODELLE_ANKER, titel: data.modelle.titel }];
    if (b.art === "blaetter" && data.blaetter?.titel) return [{ anker: BLAETTER_ANKER, titel: data.blaetter.titel }];
    if (b.art === "uebungen" && data.uebungen?.titel) return [{ anker: UEBUNGEN_ANKER, titel: data.uebungen.titel }];
    return [];
  });

/** Was die Figur gerade zeigt. */
export interface Figurzustand {
  getragen: string[];
  /** Gewählte Form je Stück. */
  wahl: Record<string, string>;
  anlass: string;
  schalter: Record<string, boolean>;
  zerlegt: boolean;
}

/** Die Anfangsform jedes Stücks und die erste Wahl an jedem eigenen Platz. */
export const anfangsformen = (figur: Figurdaten): Record<string, string> => ({
  ...Object.fromEntries((figur.wahl?.plaetze ?? []).map((p) => [p.stueck, p.arten[0]?.form ?? "standard"])),
  ...Object.fromEntries(figur.stuecke.map((s) => [s.id, s.form ?? "standard"])),
});

const gewaehlteFormen = (figur: Figurdaten, zustand: Figurzustand) => ({ ...anfangsformen(figur), ...zustand.wahl });

/** Die erste Regel der Art, die für ein Stück gerade gilt. */
function regelFuer(figur: Figurdaten, zustand: Figurzustand, stueck: string, art: (regel: Formregel) => boolean): Formregel | undefined {
  const gewaehlt = gewaehlteFormen(figur, zustand);
  const gilt = ([schluessel, wert]: [string, string]) => {
    if (schluessel === "anlass") return zustand.anlass === wert;
    if (schluessel === "zerlegt") return zustand.zerlegt === (wert === "ja");
    if (schluessel === "ohne") return !zustand.getragen.includes(wert);
    if (schluessel in zustand.schalter) return zustand.schalter[schluessel] === (wert === "ja");
    return gewaehlt[schluessel] === wert;
  };
  return figur.regeln?.find((r) => r.stueck === stueck && art(r) && Object.entries(r.wenn).every(gilt));
}

/** Welche Form jedes Stück im Modell annimmt, nach Wahl und Regeln. */
export const formenFuer = (figur: Figurdaten, zustand: Figurzustand): Record<string, string> =>
  Object.fromEntries(Object.entries(gewaehlteFormen(figur, zustand)).map(([id, form]) => [
    id, regelFuer(figur, zustand, id, (r) => r.form !== undefined)?.form ?? form,
  ]));

/** Was die Figur nach den Regeln tatsächlich trägt. */
export const getrageneStuecke = (figur: Figurdaten, zustand: Figurzustand): string[] =>
  zustand.getragen.filter((id) => !regelFuer(figur, zustand, id, (r) => r.abgelegt === true));

/** Das Urteil über eine Ausführung zu einem Anlass. */
export const urteilFuer = (art: Ausfuehrung, anlass: string) => art.urteil[anlass] ?? art.urteil["*"];

/** Die Schalter, die eine Ausführung zu einem Anlass anbietet. */
export const schalterFuer = (art: Ausfuehrung, anlass: string): Schalter[] =>
  (art.schalter ?? []).filter((s) => !s.bei || s.bei.includes(anlass));

/** Die Bilder und das Modell, die ein Kapitel nennt: Pfade im Ordner `bilder/`, dazu Kennungen von Tafeln. */
export function genannteBilder(bloecke: Kapitelblock[], data: Kapiteltext["data"]): { pfade: string[]; tafeln: string[] } {
  const alle = bloecke.flatMap((b) => {
    if (b.art === "bilder") return b.bilder.flatMap((x) => [x.bild, x.rueckseite ?? ""]);
    if (b.art === "vergleich") return b.seiten.map((s) => s.bild);
    return b.art === "stellen" ? [b.bild.bild] : [];
  });
  const { figur, auslage, modelle, blaetter, uebungen, titelbild, linien, handybilder } = data;
  const schaustuecke = (modelle?.gruppen ?? []).flatMap((g) => g.stuecke ?? []);
  const blattliste = (blaetter?.gruppen ?? []).flatMap((g) => g.blaetter ?? []);
  if (figur) alle.push(figur.modell, figur.standbild, ...(figur.stuecke ?? []).flatMap((s) => (s.foto ? [s.foto.bild] : [])));
  alle.push(
    titelbild?.bild ?? "", ...(linien ?? []).map((l) => l.ohne), ...Object.values(handybilder ?? {}),
    ...(auslage?.stuecke ?? []).map((s) => s.bild),
    modelle?.standbild ?? "", ...(modelle?.gruppen ?? []).map((g) => g.standbild ?? ""), ...schaustuecke.flatMap((s) => [s.tafel ?? "", ...(s.ansichten ?? []).map((a) => a.modell)]),
    uebungen?.standbild ?? "", ...(uebungen?.gruppen ?? []).flatMap((g) => g.uebungen ?? []).flatMap((u) => [u.modell, u.tafel ?? ""]),
    ...blattliste.flatMap((b) => [b.tafel ?? "", ...(b.schritte ?? []).map((s) => s.bild)]),
  );
  const eindeutig = [...new Set(alle.filter(Boolean))];
  return { pfade: eindeutig.filter((b) => !TAFEL.test(b)), tafeln: eindeutig.filter((b) => TAFEL.test(b)) };
}

/** Was an den Blöcken und Angaben eines Kapitels nicht stimmt, in Sätzen für die Hinweisliste. */
export function kapitelMaengel(bloecke: Kapitelblock[], data: Kapiteltext["data"]): string[] {
  const maengel: string[] = [];
  for (const b of bloecke) {
    if (b.art === "bilder" || b.art === "stellen") {
      const falsch = (b.art === "bilder" ? b.bilder : [b.bild]).flatMap((x) => [x.bild, ...(x.rueckseite ? [x.rueckseite] : [])]).filter((x) => !TAFEL.test(x) && !BILDPFAD.test(x));
      if (falsch.length) maengel.push(`${b.art}: „${falsch.join("“, „")}“ ist weder eine Bildtafel noch ein Bild unter bilder/<ordner>/.`);
    }
    if (b.art === "bilder" && b.weise === "wenden" && b.bilder.some((x) => !x.rueckseite)) maengel.push("bilder wenden: In jeder Zeile steht als fünfte Angabe das Bild der Rückseite.");
    if (b.art === "vergleich" && b.seiten.length !== 2) maengel.push("vergleich: Es braucht genau zwei Zeilen.");
    if (b.art === "stellen" && b.stellen.some(({ x, y }) => !(x >= 0 && x <= 100 && y >= 0 && y <= 100))) {
      maengel.push("stellen: Jede Zeile nach dem Bild beginnt mit zwei Zahlen von 0 bis 100, x und y in Prozent.");
    }
    if (b.art === "kette" && b.glieder.some((g) => g.teile.length > 0 && g.teile.filter((x) => x.hervor).length !== 1)) maengel.push("kette: In jedem Glied mit Teilen ist genau ein Teil mit ** hervorgehoben.");
    if (b.art === "anzahl" && b.zeilen.some((z) => !Number.isInteger(z.zahl) || z.zahl < 0)) maengel.push("anzahl: Hinter dem Strich steht je Zeile eine ganze Zahl.");
    if (istDatenblock(b.art) && !data[b.art]) maengel.push(`${b.art}: Der Block steht im Text, aber „${b.art}“ fehlt in den Kopfdaten.`);
  }
  const modellgruppen = new Set((data.modelle?.gruppen ?? []).map((g) => g.id));
  const gezeigt = bloecke.flatMap((b) => (b.art === "modelle" ? (b.gruppen.length ? b.gruppen : [...modellgruppen]) : []));
  for (const id of gezeigt) if (!modellgruppen.has(id)) maengel.push(`modelle: Die Gruppe „${id}“ fehlt in den Kopfdaten.`);
  const imKopf = new Set((data.spiele ?? []).map((s) => s.id));
  const gespielt = new Set(bloecke.flatMap((b) => (b.art === "spiel" ? b.spiele : [])));
  for (const id of gespielt) if (!imKopf.has(id)) maengel.push(`spiel: „${id}“ fehlt unter „spiele“ in den Kopfdaten.`);
  for (const s of data.spiele ?? []) maengel.push(...anleitungMaengel(s), ...(gespielt.has(s.id) ? [] : [`spiele: ${s.name} steht in den Kopfdaten, aber nicht im Text.`]));
  const imText = new Set(bloecke.flatMap((b) => (b.art === "bilder" ? b.bilder.map((x) => x.bild) : [])));
  for (const l of data.linien ?? []) {
    if (!imText.has(l.bild)) maengel.push(`linien: Das Bild „${l.bild}“ steht nicht im Text.`);
    if (!l.ohne || !(l.feld?.[2] > 0 && l.feld[3] > 0) || !l.wege?.length) maengel.push(`linien: „${l.bild}“ braucht „ohne“, „feld“ und „wege“.`);
  }
  if (data.uebungen) maengel.push(...uebungsMaengel(data.uebungen));
  const ids = new Set((data.figur?.stuecke ?? []).map((s) => s.id));
  const geregelt = new Set((data.figur?.regeln ?? []).flatMap((r) => Object.keys(r.wenn ?? {})));
  const fremd = [
    ...(data.figur?.wahl?.plaetze ?? []).map((p) => p.stueck).filter((id) => !geregelt.has(id)),
    ...(data.figur?.regeln ?? []).map((r) => r.stueck),
    ...(data.auslage?.stuecke ?? []).flatMap((s) => (s.figur ? [s.figur] : [])),
    ...(data.liste ?? []).flatMap((z) => (z.figur && z.figur !== "wahl" ? [z.figur] : [])),
  ].filter((id) => !ids.has(id));
  const leer = (data.modelle?.gruppen ?? []).flatMap((g) => g.stuecke ?? []).filter((s) => !s.ansichten?.length).map((s) => s.name);
  if (leer.length) maengel.push(`modelle: ${leer.join(", ")} braucht mindestens eine Ansicht mit „modell“.`);
  if (fremd.length) maengel.push(`figur: Das Stück ${[...new Set(fremd)].join(", ")} gibt es an der Figur nicht.`);
  return maengel;
}

/** Jeder Lesetext aus den Kopfdaten eines Kapitels, damit auch dort Kartennummern geprüft werden. */
export const kapitelKennungen = (body: string | null, data: unknown) => kennungenImText(`${body ?? ""}\n${JSON.stringify(data ?? {})}`);

/**
 * Was von den Kapiteln eines Bandes zu sehen ist. Entwürfe liefert die
 * Datenbank nur an Pflegende; `entwuerfe` blendet sie auch dort aus.
 */
export const sichtbareKapitel = (kapitel: Kapiteltext[], band: string, entwuerfe: boolean): Map<number, Kapiteltext> =>
  new Map(kapitel.filter((k) => k.presentation_id === band && (k.status === "ready" || entwuerfe)).map((k) => [k.chapter, k]));
