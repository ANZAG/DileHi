import { kennungenImText } from "@/lib/bibliothek";
import { kurzname } from "@/lib/kurzname";

/**
 * Ausgearbeitete Kapitel: der Aufbau ihrer Dateien und was die Seite daraus liest.
 *
 * Der Text ist Markdown mit eingestreuten Blöcken (```` ```bilder ````,
 * ```` ```zeitleiste ```` …); Figur, Auslage und Liste stehen als Daten im Kopf
 * der Datei. Standard: docs/wissensbibliothek-standard.md, „Ausgearbeitete Kapitel“.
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

/** Eine Ausführung, die statt der ersten am Platz sitzen kann. */
export interface Ausfuehrung {
  form: string;
  name: string;
  auch?: string;
  /** Je Anlass das Urteil; `*` gilt für alle übrigen. */
  urteil: Record<string, { urteil: Urteil; text: string }>;
  schalter?: { id: string; name: string; an: string; aus: string }[];
  mehr?: string;
}

/** Die Auswahl „Was geht noch?“. */
export interface Figurwahl {
  titel?: string;
  text?: string;
  anlaesse: { id: string; name: string }[];
  plaetze: { stueck: string; name: string; arten: Ausfuehrung[] }[];
}

/**
 * Wann ein Stück eine andere Form annimmt als gewählt. Alle Bedingungen müssen
 * gelten; die erste passende Regel zählt.
 */
export interface Formregel {
  stueck: string;
  form: string;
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
}

/** Ein ausgearbeitetes Kapitel; Kapitel 0 ist der Einstieg in den Band. */
export interface Kapiteltext {
  id: string;
  presentation_id: string;
  chapter: number;
  status: "draft" | "ready";
  body: string | null;
  data: { figur?: Figurdaten; auslage?: Auslagedaten; liste?: Listenzeile[] };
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
}

/** Wie Bilder stehen: nebeneinander, am Rand des nächsten Absatzes, schmal, randlos groß oder freigestellt. */
export type Bildweise = "reihe" | "rand" | "schmal" | "gross" | "frei";

/** Ein Stück des Kapiteltexts. */
export type Kapitelblock =
  | { art: "text"; text: string }
  | { art: "ueberschrift"; text: string; anker: string }
  | { art: "bilder"; weise: Bildweise; bilder: Blockbild[] }
  | { art: "zeitleiste" | "meldungen"; zeilen: { wann: string; text: string }[] }
  | { art: "vergleich"; seiten: { name: string; bild: string; text: string }[] }
  | { art: "figur" | "auslage" | "liste" };

const WEISEN: readonly string[] = ["reihe", "rand", "schmal", "gross", "frei"] satisfies Bildweise[];
const ZAUN = /^```([a-zäöü]+)[ \t]*([^\n]*)\n([\s\S]*?)^```[ \t]*$/gm;
const BILDPFAD = /^[A-Za-z0-9][A-Za-z0-9-]*\/[A-Za-z0-9][\w.-]*\.(?:jpe?g|png|webp|gif)$/i;
const TAFEL = /^[A-Z][A-Z0-9]{1,9}-T\d+$/;

/** Die Adresse einer Überschrift innerhalb ihres Kapitels. */
export const ankerVon = (titel: string): string => kurzname(titel, { laenge: 120 });

const felder = (zeile: string) => zeile.split("|").map((f) => f.trim());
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

function blockLesen(name: string, zusatz: string, inhalt: string): Kapitelblock | null {
  switch (name) {
    case "bilder":
      return {
        art: "bilder",
        weise: WEISEN.includes(zusatz) ? (zusatz as Bildweise) : "reihe",
        bilder: zeilenVon(inhalt).map((z) => {
          const [bild, unterschrift = "", quelle = "", alt = ""] = felder(z);
          return { bild, text: unterschrift, quelle, alt };
        }),
      };
    case "zeitleiste":
    case "meldungen":
      return { art: name, zeilen: zeilenVon(inhalt).map((z) => { const [wann, ...rest] = felder(z); return { wann, text: rest.join(" | ") }; }) };
    case "vergleich":
      return { art: name, seiten: zeilenVon(inhalt).map((z) => { const [titel, bild = "", ...rest] = felder(z); return { name: titel, bild, text: rest.join(" | ") }; }) };
    case "figur":
    case "auslage":
    case "liste":
      return { art: name };
    default:
      return null;
  }
}

/** Die Stellen eines Kapitels, zu denen man springen kann. */
export const kapitelstellen = (bloecke: Kapitelblock[]): { anker: string; titel: string }[] =>
  bloecke.flatMap((b) => (b.art === "ueberschrift" ? [{ anker: b.anker, titel: b.text }] : b.art === "figur" ? [{ anker: FIGUR_ANKER, titel: "Ankleiden" }] : []));

/** Unter dieser Adresse im Kapitel steht die Figur. */
export const FIGUR_ANKER = "ankleiden";

/** Was die Figur gerade zeigt. */
export interface Figurzustand {
  getragen: string[];
  /** Gewählte Form je Stück. */
  wahl: Record<string, string>;
  anlass: string;
  schalter: Record<string, boolean>;
  zerlegt: boolean;
}

/** Die Anfangsform jedes Stücks. */
export const anfangsformen = (figur: Figurdaten): Record<string, string> =>
  Object.fromEntries(figur.stuecke.map((s) => [s.id, s.form ?? "standard"]));

/** Welche Form jedes Stück im Modell annimmt, nach Wahl und Regeln. */
export function formenFuer(figur: Figurdaten, zustand: Figurzustand): Record<string, string> {
  const gewaehlt = { ...anfangsformen(figur), ...zustand.wahl };
  const gilt = ([schluessel, wert]: [string, string]) => {
    if (schluessel === "anlass") return zustand.anlass === wert;
    if (schluessel === "zerlegt") return zustand.zerlegt === (wert === "ja");
    if (schluessel === "ohne") return !zustand.getragen.includes(wert);
    if (schluessel in zustand.schalter) return zustand.schalter[schluessel] === (wert === "ja");
    return gewaehlt[schluessel] === wert;
  };
  return Object.fromEntries(Object.entries(gewaehlt).map(([id, form]) => [
    id, figur.regeln?.find((r) => r.stueck === id && Object.entries(r.wenn).every(gilt))?.form ?? form,
  ]));
}

/** Das Urteil über eine Ausführung zu einem Anlass. */
export const urteilFuer = (art: Ausfuehrung, anlass: string) => art.urteil[anlass] ?? art.urteil["*"];

/** Die Bilder und das Modell, die ein Kapitel nennt: Pfade im Ordner `bilder/`, dazu Kennungen von Tafeln. */
export function genannteBilder(bloecke: Kapitelblock[], data: Kapiteltext["data"]): { pfade: string[]; tafeln: string[] } {
  const alle = bloecke.flatMap((b) => (b.art === "bilder" ? b.bilder.map((x) => x.bild) : b.art === "vergleich" ? b.seiten.map((s) => s.bild) : []));
  const { figur, auslage } = data;
  if (figur) alle.push(figur.modell, figur.standbild, ...(figur.stuecke ?? []).flatMap((s) => (s.foto ? [s.foto.bild] : [])));
  alle.push(...(auslage?.stuecke ?? []).map((s) => s.bild));
  const eindeutig = [...new Set(alle.filter(Boolean))];
  return { pfade: eindeutig.filter((b) => !TAFEL.test(b)), tafeln: eindeutig.filter((b) => TAFEL.test(b)) };
}

/** Was an den Blöcken und Angaben eines Kapitels nicht stimmt, in Sätzen für die Hinweisliste. */
export function kapitelMaengel(bloecke: Kapitelblock[], data: Kapiteltext["data"]): string[] {
  const maengel: string[] = [];
  for (const b of bloecke) {
    if (b.art === "bilder") {
      const falsch = b.bilder.filter((x) => !TAFEL.test(x.bild) && !BILDPFAD.test(x.bild)).map((x) => x.bild);
      if (falsch.length) maengel.push(`bilder: „${falsch.join("“, „")}“ ist weder eine Bildtafel noch ein Bild unter bilder/<ordner>/.`);
    }
    if (b.art === "vergleich" && b.seiten.length !== 2) maengel.push("vergleich: Es braucht genau zwei Zeilen.");
    if ((b.art === "figur" || b.art === "auslage" || b.art === "liste") && !data[b.art]) maengel.push(`${b.art}: Der Block steht im Text, aber „${b.art}“ fehlt in den Kopfdaten.`);
  }
  const ids = new Set((data.figur?.stuecke ?? []).map((s) => s.id));
  const fremd = [
    ...(data.figur?.wahl?.plaetze ?? []).map((p) => p.stueck),
    ...(data.figur?.regeln ?? []).map((r) => r.stueck),
    ...(data.auslage?.stuecke ?? []).flatMap((s) => (s.figur ? [s.figur] : [])),
    ...(data.liste ?? []).flatMap((z) => (z.figur && z.figur !== "wahl" ? [z.figur] : [])),
  ].filter((id) => !ids.has(id));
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
