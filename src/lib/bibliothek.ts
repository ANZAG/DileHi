/**
 * Daten der Wissensbibliothek. Alles kommt aus der Datenbank, nichts aus dem
 * Build – sonst läge es ohne Anmeldung auf dem Webspace.
 */

export interface Darstellung {
  id: string;
  title: string;
  epoch: string | null;
  period: string | null;
  levels: string[];
  areas: Record<string, string>;
  chapters: Kapitel[];
  roles: Rolle[];
  image: string | null;
  body: string | null;
  as_of: string | null;
}

export interface Kapitel {
  nr: number;
  titel: string;
  status?: "bereit" | "entwurf" | "recherche" | "nicht-relevant";
  text?: string;
}

export interface Rolle {
  id: string;
  titel: string;
  text?: string;
}

export interface Thema {
  id: string;
  presentation_id: string;
  title: string;
  chapter: number;
  parent_id: string | null;
  sort_order: number;
  grp: string | null;
  keywords: string[];
  roles: string[];
  cards: string[];
  plates: string[];
  tree: BaumKnoten[] | null;
  frame: RahmenZeile[] | null;
  summary: string | null;
  body: string | null;
  as_of: string | null;
  updated_at: string;
}

export interface Karte {
  id: string;
  presentation_id: string;
  area: number;
  statement: string;
  grade: Stufe;
  grade_note: string | null;
  level: string | null;
  valid_for: string | null;
  keywords: string[];
  topics: string[];
  roles: string[];
  status: KartenStatus;
  as_of: string | null;
  body: string | null;
  updated_at: string;
}

export interface Fundstelle {
  id: string;
  card_id: string;
  position: number;
  source_id: string | null;
  plate_id: string | null;
  page: string | null;
  pdf_page: number | null;
  quote: string | null;
  quote_note: string | null;
  pointer_image: string | null;
  page_image: string | null;
}

export interface Quelle {
  id: string;
  kind: string | null;
  title: string;
  place_publisher: string | null;
  year: string | null;
  note: string | null;
  original: string | null;
  level: string | null;
  rights: string | null;
  rights_status: Rechte;
  evaluated: string | null;
  title_page: string | null;
  body: string | null;
  collection_source_id: string | null;
  public_source_id: string | null;
}

export interface Tafel {
  id: string;
  presentation_id: string;
  title: string;
  file: string | null;
  object: string | null;
  dating: string | null;
  reproduction: string | null;
  readable: string | null;
  not_readable: string | null;
  unit: string | null;
  rights: string | null;
  rights_status: Rechte;
  year: number | null;
  dating_origin: string | null;
  situation: string | null;
  shows: { thema: string; merkmal: string; anzahl?: number }[];
  /** 3D-Modelle, in Anzeigereihenfolge; `datei` ohne Ordner. */
  models: { datei: string; titel: string }[];
  as_of: string | null;
  body: string | null;
}

/** Ein Bild oder 3D-Modell aus dem Ordner der Bibliothek in SharePoint. */
export interface Bild {
  path: string;
  width: number | null;
  height: number | null;
}

/** Ein 3D-Modell, das sich ansehen lässt. */
export interface Modell {
  pfad: string;
  titel: string;
}

/**
 * Die ansehbaren 3D-Modelle einer Tafel.
 *
 * @param verzeichnet Was dieser Person offensteht. Ein Modell, das im Ordner
 *   noch fehlt oder das ein Gast nicht sehen darf, steht nicht darin.
 */
export function modelleVon(tafel: Pick<Tafel, "presentation_id" | "models">, verzeichnet: ReadonlyMap<string, Bild>): Modell[] {
  return (tafel.models ?? [])
    .map((m) => ({ pfad: `${tafel.presentation_id}/${m.datei}`, titel: m.titel }))
    .filter((m) => verzeichnet.has(m.pfad));
}

/** Wo der Browser ein Bild holt: die ganze Datei und eine Vorschau mit 800 px. */
export interface BildAdresse {
  /** Fehlt, solange nur die Vorschau gefragt oder schon da ist. */
  full: string | null;
  preview: string | null;
}

export interface Seite {
  slug: string;
  title: string;
  body: string | null;
  sort_order: number;
  frequent: string[];
}

export interface Treffer {
  kind: "topic" | "card" | "source" | "plate";
  id: string;
  presentation_id: string | null;
  title: string;
  summary: string | null;
  rank: number;
}
/**
 * Wissensbibliothek: Begriffe, Beschriftungen und Regeln des Standards
 * (docs/wissensbibliothek-standard.md).
 *
 * Die Datenbank speichert englische Werte (`checked`, `internal`), die Kopfdaten
 * der Dateien deutsche; übersetzt wird beim Einspielen (library_import).
 */

export type Stufe = "Q" | "F" | "A";
export type KartenStatus = "draft" | "checked" | "image_missing" | "image_replace";
export type Rechte = "free" | "internal" | "open";

/**
 * Die Belegstufen, bewusst zurückhaltend dargestellt: gedeckte Schrift, keine Fläche.
 * „A“ heisst auch „Analogie“, weil viele A-Karten Übertragungen von anderen
 * Einheiten sind, keine freien Annahmen.
 */
export const STUFE: Record<Stufe, { kurz: string; label: string; farbe: string }> = {
  Q: { kurz: "Q", label: "Belegt", farbe: "text-green-800" },
  F: { kurz: "F", label: "Forschungsmeinung", farbe: "text-sky-800" },
  A: { kurz: "A", label: "Annahme oder Analogie", farbe: "text-amber-800" },
};

const STAERKE: Record<Stufe, number> = { A: 0, F: 1, Q: 2 };

/** Die schwächste Stufe – eine Zeile im Rahmen ist so sicher wie ihre schwächste Karte. */
function schwaechsteStufe(stufen: (Stufe | null | undefined)[]): Stufe | null {
  const da = stufen.filter((s): s is Stufe => !!s);
  if (!da.length) return null;
  return da.reduce((a, b) => (STAERKE[b] < STAERKE[a] ? b : a));
}

export const STATUS: Record<KartenStatus, { label: string; farbe: string }> = {
  draft: { label: "Entwurf", farbe: "bg-muted text-muted-foreground" },
  checked: { label: "Geprüft", farbe: "bg-green-100 text-green-800" },
  image_missing: { label: "Bild fehlt", farbe: "bg-amber-100 text-amber-800" },
  image_replace: { label: "Bild ersetzen", farbe: "bg-red-100 text-red-800" },
};

export const RECHTE: Record<Rechte, { label: string; farbe: string; erklaerung: string }> = {
  free: {
    label: "frei",
    farbe: "bg-green-100 text-green-800",
    erklaerung: "Darf vollständig in die Bibliothek und später in die PDF-Fassung.",
  },
  internal: {
    label: "intern",
    farbe: "bg-amber-100 text-amber-800",
    erklaerung: "Nur im Verein zeigen, nicht weitergeben und nicht veröffentlichen.",
  },
  open: {
    label: "offen",
    farbe: "bg-red-100 text-red-800",
    erklaerung: "Rechtslage nicht geklärt. Nur die zitierten Seiten, nur intern.",
  },
};

export const BEREICHE = [1, 2, 3, 4, 5, 6, 7, 8, 9] as const;

/**
 * Eine Kennung im Fliesstext: Karte („PI21-0042“), Bildtafel („PI21-T27“)
 * oder Themenseite („PI21-ausruestung-kopfbedeckung“).
 */
const KENNUNG = /\b([A-Z][A-Z0-9]{1,9})-(\d{4}|T\d+|[a-z][a-z0-9]*(?:-[a-z0-9]+)*)\b/g;

export type KennungsArt = "karte" | "tafel" | "thema";

function artDerKennung(rest: string): KennungsArt {
  return /^\d{4}$/.test(rest) ? "karte" : /^T\d+$/.test(rest) ? "tafel" : "thema";
}

/** Alle Kennungen in einem Text, nach Art. */
export function kennungenImText(text: string | null | undefined): Record<KennungsArt, string[]> {
  const funde: Record<KennungsArt, Set<string>> = { karte: new Set(), tafel: new Set(), thema: new Set() };
  for (const m of (text ?? "").matchAll(KENNUNG)) funde[artDerKennung(m[2])].add(m[0]);
  return { karte: [...funde.karte], tafel: [...funde.tafel], thema: [...funde.thema] };
}

/**
 * Macht Kennungen von Karten, Bildtafeln und Themenseiten im Text zu
 * Markdown-Links. Bestehende Links und Code bleiben, wie sie sind.
 */
export function kartenVerlinken(text: string): string {
  return text.replace(
    /(\[[^\]]*\]\([^)]*\)|`[^`]*`)|\b([A-Z][A-Z0-9]{1,9})-(\d{4}|T\d+|[a-z][a-z0-9]*(?:-[a-z0-9]+)*)\b/g,
    (ganz, geschuetzt, kuerzel, rest) =>
      geschuetzt ? ganz : `[${kuerzel}-${rest}](/intern/bibliothek/${artDerKennung(rest)}/${kuerzel}-${rest})`
  );
}

const BELEG = String.raw`\b[A-Z][A-Z0-9]{1,9}-(?:\d{4}|T\d+)\b`;
const BELEGE_IN_KLAMMERN = new RegExp(
  String.raw`\s*\(\s*(${BELEG}(?:\s*(?:[,;]|und)\s*${BELEG})*)\s*\)`,
  "g"
);

const KEIN_UMBRUCH = "\u2060";

/**
 * Macht aus Kartennummern und Tafeln im Lesetext Fußnoten: Eine Klammer, in
 * der nur Kennungen von Karten und Tafeln stehen, fällt weg, die Kennungen
 * rücken ans vorige Wort und werden als Fußnote verlinkt (Linktitel
 * „fussnote“). Kennungen, die Teil eines Satzes sind („PI21-0055 nennt …“),
 * bleiben sichtbar – dort trägt die Kennung den Satz. Themenseiten in
 * Klammern bleiben Links.
 */
export function belegeAlsFussnoten(text: string): string {
  return text.replace(BELEGE_IN_KLAMMERN, (_ganz, liste: string, stelle: number) => {
    const fussnoten = (liste.match(new RegExp(BELEG, "g")) ?? [])
      .map((id) => `[${id}](/intern/bibliothek/${/-T\d+$/.test(id) ? "tafel" : "karte"}/${id} "fussnote")`)
      .join("");
    // Ein Ausrufezeichen direkt vor der eckigen Klammer wäre in Markdown ein Bild.
    return (text[stelle - 1] === "!" ? KEIN_UMBRUCH : "") + fussnoten;
  });
}

/** Derselbe Text ohne Kartennummern und Tafeln in Klammern, etwa für den Druck. */
export const ohneBelege = (text: string): string => text.replace(BELEGE_IN_KLAMMERN, "").replace(/ +([.,;:!?])/g, "$1");

/** Das Kennzeichen eines Satzes ohne Karte, wie es im Lesetext für Pflegende steht. */
export const EINORDNUNG_LINK = "#einordnung";

/**
 * Nimmt Arbeitsvermerke aus dem Lesetext: die Herkunftszeile „Aus dem
 * Themenpaket …“, das Etikett „Einordnung:“ vor einem Absatz und das
 * Kennzeichen „(Einordnung)“ am Satz. Die Datei bleibt unverändert; die
 * Prüfung beim Einlesen braucht beides weiter.
 *
 * @param einordnungZeigen Für Pflegende: „(Einordnung)“ bleibt als Link auf
 *   `EINORDNUNG_LINK`, den der Lesetext dezent darstellt.
 */
export function fuerLesende(text: string | null | undefined, { einordnungZeigen = false } = {}): string {
  return (text ?? "")
    .replace(/^\s*\*?Aus dem Themenpaket[^\n]*$/gm, "")
    .replace(/^\s*\*\*Einordnung:?\*\*:?\s*/gm, "")
    .replace(/[ \t]*\(Einordnung\)/g, einordnungZeigen ? ` [(Einordnung)](${EINORDNUNG_LINK})` : "")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

/** Die zehn Kapitel, wenn die Darstellung keine eigenen Bezeichnungen hat. */
const KAPITEL_VORGABE: { nr: number; titel: string }[] = [
  { nr: 1, titel: "Region" },
  { nr: 2, titel: "Zeitgeist" },
  { nr: 3, titel: "Weg in die Rolle" },
  { nr: 4, titel: "Rollen und Ränge" },
  { nr: 5, titel: "Gliederung" },
  { nr: 6, titel: "Sonderformen" },
  { nr: 7, titel: "Eigenheiten" },
  { nr: 8, titel: "Kleidung und Ausrüstung" },
  { nr: 9, titel: "Dienst und Alltag" },
  { nr: 10, titel: "Nebeninfos" },
];

/** Das Kapitel, dessen Seiten der Rollenfilter betrifft. */
export const KAPITEL_AUSRUESTUNG = 8;

/** Die zehn Kapitel, mit den eigenen Bezeichnungen der Darstellung, wo es sie gibt. */
export function kapitelDer(
  chapters: { nr: number; titel: string; status?: string; text?: string }[] | null | undefined
): { nr: number; titel: string; status?: string; text?: string }[] {
  const eigene = new Map((chapters ?? []).map((k) => [k.nr, k]));
  return KAPITEL_VORGABE.map((k) => ({ ...k, ...eigene.get(k.nr), titel: eigene.get(k.nr)?.titel ?? k.titel }));
}

/**
 * Die obersten Seiten eines Kapitels nach ihrer Gruppe (Feld `gruppe`), in der
 * Reihenfolge, in der die Gruppen zuerst vorkommen. Seiten ohne Gruppe stehen
 * vorne, ohne Zwischentitel.
 */
export function nachGruppe<T extends { thema: { grp: string | null } }>(knoten: T[]): { gruppe: string | null; knoten: T[] }[] {
  const gruppen: { gruppe: string | null; knoten: T[] }[] = [];
  for (const k of knoten) {
    const g = k.thema.grp?.trim() || null;
    let eintrag = gruppen.find((x) => x.gruppe === g);
    if (!eintrag) {
      eintrag = { gruppe: g, knoten: [] };
      if (g === null) gruppen.unshift(eintrag);
      else gruppen.push(eintrag);
    }
    eintrag.knoten.push(k);
  }
  return gruppen;
}

/** Wie der Arbeitsstand eines Kapitels heisst – nie „noch keine Seite“, das klingt nach Fehler. */
export const KAPITEL_STATUS: Record<string, string> = {
  bereit: "Bereit",
  entwurf: "Im Entwurf",
  recherche: "Recherche geplant",
  "nicht-relevant": "Für diese Darstellung nicht relevant",
};

/**
 * Die festen Abschnitte einer Themenseite, in der Reihenfolge der Seite. Die
 * längeren Überschriften in `GLEICHWERTIG` gelten ebenfalls.
 */
const ABSCHNITTE = [
  "Kurzantwort",
  "Historischer Hintergrund",
  "Unsere Darstellung",
  "Quellen",
  "Befund",
  "Offen",
  "Arbeitsliste",
] as const;

export type AbschnittName = (typeof ABSCHNITTE)[number];

const GLEICHWERTIG: Record<string, AbschnittName> = {
  "kurzantwort": "Kurzantwort",
  "historischer hintergrund": "Historischer Hintergrund",
  "unsere darstellung": "Unsere Darstellung",
  "was das für uns heißt": "Unsere Darstellung",
  "was das für uns heisst": "Unsere Darstellung",
  "quellen": "Quellen",
  "was die quellen sagen": "Quellen",
  "befund": "Befund",
  "was sich in der realität findet": "Befund",
  "offen": "Offen",
  "offene fragen": "Offen",
  // Recherche-Aufgaben (beschaffen, am Seitenbild prüfen). Sie bleiben in der
  // Datei bei ihrer Seite, sind aber nur für die sichtbar, die pflegen.
  "arbeitsliste": "Arbeitsliste",
};

/** Der Abschnitt, den eine Überschrift meint – oder null, wenn sie nicht zum Standard gehört. */
export const abschnittName = (ueberschrift: string): AbschnittName | null =>
  GLEICHWERTIG[ueberschrift.trim().toLowerCase()] ?? null;

export interface Abschnitt {
  /** Die Überschrift, wie sie in der Datei steht. */
  titel: string;
  /** Der Abschnitt des Standards, den sie meint. */
  name: AbschnittName | null;
  text: string;
}

/**
 * Der Text einer Themenseite, zerlegt an den Überschriften „## …“. Was vor der
 * ersten Überschrift steht, kommt als Abschnitt ohne Titel.
 */
export function abschnitte(body: string | null | undefined): Abschnitt[] {
  const zeilen = (body ?? "").replace(/\r\n/g, "\n").split("\n");
  const liste: Abschnitt[] = [];
  let aktuell: Abschnitt = { titel: "", name: null, text: "" };
  for (const z of zeilen) {
    const m = z.match(/^##\s+(.+?)\s*$/);
    if (m) {
      if (aktuell.titel || aktuell.text.trim()) liste.push(aktuell);
      aktuell = { titel: m[1], name: abschnittName(m[1]), text: "" };
    } else {
      aktuell.text += `${z}\n`;
    }
  }
  if (aktuell.titel || aktuell.text.trim()) liste.push(aktuell);
  return liste.map((a) => ({ ...a, text: a.text.trim() }));
}

/** Der Text eines Abschnitts, gleich unter welcher der gültigen Überschriften er steht. */
export const abschnitt = (body: string | null | undefined, name: AbschnittName) =>
  abschnitte(body).find((a) => a.name === name)?.text || null;

/** Teilt einen Abschnitt „Offen“ in einzelne Fragen: Absätze oder Listenpunkte. */
export function offeneFragen(text: string | null | undefined): string[] {
  return (text ?? "")
    .split(/\n\s*\n|\n(?=\s*[-*]\s)/)
    .map((t) => t.replace(/^\s*[-*]\s+/, "").trim())
    .filter(Boolean);
}

/** Ein Absatz der Einleitung eines Kapitels, nach seiner Art. */
export interface EinleitungsAbsatz {
  /** `offen` erscheint wie „Was wir noch nicht wissen“, `arbeitsliste` sehen nur Pflegende. */
  art: "text" | "offen" | "arbeitsliste";
  /** Markdown, bei `offen` und `arbeitsliste` ohne das Etikett davor. */
  text: string;
}

/** Der Text einer Darstellungsdatei, zerlegt in Beschreibung und Einleitungen der Kapitel. */
export interface DarstellungsText {
  /** Alles vor dem ersten „## Kapitel“. */
  beschreibung: string | null;
  /** Je Kapitelnummer (1–10) die Absätze der Einleitung. */
  einleitungen: Map<number, EinleitungsAbsatz[]>;
  /** Überschriften „## Kapitel n“ mit n ausserhalb 1–10; ihr Text erscheint nirgends. */
  ausserhalb: string[];
  /** Andere Überschriften „## …“; sie bleiben im Text, in dem sie stehen. */
  fremde: string[];
}

const KAPITEL_UEBERSCHRIFT = /^Kapitel\s+(\d+)(?!\d|\.\d)/i;
const ETIKETT = /^\s*\*\*(Offen|Arbeitsliste):?\*\*:?\s*/i;

/** Teilt eine Einleitung in Absätze; aufeinanderfolgende Textabsätze bleiben ein Block. */
export function einleitungsAbsaetze(text: string): EinleitungsAbsatz[] {
  const liste: EinleitungsAbsatz[] = [];
  for (const roh of text.split(/\n\s*\n/)) {
    const absatz = roh.trim();
    if (!absatz) continue;
    const etikett = absatz.match(ETIKETT);
    const art = etikett ? (etikett[1].toLowerCase() as "offen" | "arbeitsliste") : "text";
    const inhalt = etikett ? absatz.slice(etikett[0].length).trim() : absatz;
    const vorher = liste[liste.length - 1];
    if (art === "text" && vorher?.art === "text") vorher.text += `\n\n${inhalt}`;
    else if (inhalt) liste.push({ art, text: inhalt });
  }
  return liste;
}

/**
 * Zerlegt den Text einer Darstellung an den Überschriften „## Kapitel <nr>“.
 * Ein Titel nach der Nummer („## Kapitel 8: Ausrüstung“) zählt nicht; der
 * Name des Kapitels kommt aus `kapitel`.
 */
export function darstellungsText(body: string | null | undefined): DarstellungsText {
  const teile: { kapitel: number | null; ueberschrift: string; text: string }[] = [{ kapitel: null, ueberschrift: "", text: "" }];
  const ausserhalb: string[] = [];
  const fremde: string[] = [];
  for (const zeile of (body ?? "").replace(/\r\n/g, "\n").split("\n")) {
    const m = zeile.match(/^##\s+(.+?)\s*$/);
    const nr = m?.[1].match(KAPITEL_UEBERSCHRIFT);
    if (m && nr) {
      const n = Number(nr[1]);
      if (n < 1 || n > 10) ausserhalb.push(m[1]);
      teile.push({ kapitel: n >= 1 && n <= 10 ? n : -1, ueberschrift: m[1], text: "" });
      continue;
    }
    if (m) fremde.push(m[1]);
    teile[teile.length - 1].text += `${zeile}\n`;
  }
  const einleitungen = new Map<number, EinleitungsAbsatz[]>();
  for (const t of teile) {
    if (t.kapitel == null || t.kapitel < 0) continue;
    const absaetze = einleitungsAbsaetze(t.text);
    // Steht ein Kapitel zweimal in der Datei, gilt beides, in dieser Reihenfolge.
    if (absaetze.length) einleitungen.set(t.kapitel, [...(einleitungen.get(t.kapitel) ?? []), ...absaetze]);
  }
  return { beschreibung: teile[0].text.trim() || null, einleitungen, ausserhalb, fremde };
}

/**
 * Was von der Einleitung eines Kapitels zu sehen ist. Ist das Kapitel nicht
 * `bereit`, nur bei eingeschalteten Entwürfen – so lässt sich eine Einleitung
 * schreiben und ansehen, bevor das Kapitel freigegeben ist.
 */
export function sichtbareEinleitung(
  absaetze: EinleitungsAbsatz[] | undefined,
  status: string | undefined,
  { entwuerfe, pflegen }: { entwuerfe: boolean; pflegen: boolean }
): EinleitungsAbsatz[] {
  if (!absaetze?.length || (status !== "bereit" && !entwuerfe)) return [];
  return absaetze.filter((a) => a.art !== "arbeitsliste" || pflegen);
}

/**
 * So kennzeichnet man einen Satz ohne Karte als redaktionelle Einordnung:
 * „(Einordnung)“ am Satzende, vor oder nach dem Satzzeichen.
 */
const EINORDNUNG = /\(Einordnung\)[.!?;:…"“”)]*\s*$|^\**Einordnung:?\**:?/;

const ABKUERZUNG = /(?:\b(?:z|u|d|o|v|s|vgl|bzw|ca|Nr|Abb|Bd|Jh|Hrsg|Anm|Kp|Btl|Rgt|Div|Inf|Pi|Gen|Lt|Hptm|Uffz|Gefr|Ers|Res|usw|etc|ff|[Hh]ll?|St|Dr|Prof|Hg|[A-ZÄÖÜ])\.|\d\.)$/;

/** Teilt einen Text grob in Sätze, ohne an „z. B.“, „Nr.“ oder „29.“ zu brechen. */
function saetze(text: string): string[] {
  const ergebnis: string[] = [];
  for (const absatz of text.split(/\n\s*\n/)) {
    const flach = absatz.replace(/\s+/g, " ").trim();
    if (!flach) continue;
    let anfang = 0;
    const re = /[.!?](?=\s+[A-ZÄÖÜ„“(*\d])/g;
    let m: RegExpExecArray | null;
    while ((m = re.exec(flach))) {
      const bis = m.index + 1;
      if (ABKUERZUNG.test(flach.slice(anfang, bis))) continue;
      // Vor einer Zahl endet ein Satz nur nach einer Klammer sicher: „(Karte). 1306 ist …“,
      // aber nicht bei „Nov. 1306“.
      if (/^\s+\d/.test(flach.slice(bis)) && flach[m.index - 1] !== ")") continue;
      ergebnis.push(flach.slice(anfang, bis).trim());
      anfang = bis;
    }
    const rest = flach.slice(anfang).trim();
    if (rest) ergebnis.push(rest);
  }
  return ergebnis;
}

/**
 * Sätze im Historischen Hintergrund, die weder eine Karte nennen noch als
 * Einordnung gekennzeichnet sind – der Hintergrund soll kein Schlupfloch für
 * ungeprüftes Wissen werden.
 */
export function hintergrundOhneBeleg(text: string | null | undefined): string[] {
  if (!text) return [];
  let absatzEinordnung = false;
  const ohne: string[] = [];
  for (const absatz of text.split(/\n\s*\n/)) {
    absatzEinordnung = /^\s*\**Einordnung:?\**:?/.test(absatz);
    for (const satz of saetze(absatz)) {
      if (absatzEinordnung || EINORDNUNG.test(satz) || kennungenImText(satz).karte.length || kennungenImText(satz).tafel.length) continue;
      ohne.push(satz);
    }
  }
  return ohne;
}

export type RahmenStatus = "pflicht" | "bevorzugt" | "variante" | "offen" | "nicht-empfohlen";

export interface RahmenZeile {
  lage?: string;
  gegenstand: string;
  status: RahmenStatus;
  text?: string;
  karten?: string[];
  rollen?: string[];
  stufe?: Stufe;
}

export const RAHMEN_STATUS: Record<RahmenStatus, { label: string; farbe: string }> = {
  pflicht: { label: "Pflicht", farbe: "text-foreground" },
  bevorzugt: { label: "Bevorzugt", farbe: "text-foreground" },
  variante: { label: "Variante", farbe: "text-sky-800" },
  offen: { label: "Offen", farbe: "text-muted-foreground" },
  "nicht-empfohlen": { label: "Nicht empfohlen", farbe: "text-red-800" },
};

/** Die Stufe einer Zeile: ausdrücklich gesetzt, sonst die schwächste ihrer Karten. */
export function rahmenStufe(zeile: RahmenZeile, stufeVon: (karte: string) => Stufe | null | undefined): Stufe | null {
  return zeile.stufe ?? schwaechsteStufe((zeile.karten ?? []).map(stufeVon));
}

/** Welche Zeilen die gewählte Rolle sieht. Leer heisst: für alle. */
export const rahmenFuerRolle = (rahmen: RahmenZeile[] | null | undefined, rolle: string | null) =>
  (rahmen ?? []).filter((z) => fuerRolle(z.rollen, rolle));

/** Ab dieser Länge zeigt die Pflege einen Hinweis zum Kernsatz (Faustregel 120–180 Zeichen). */
export const KERNSATZ_HINWEIS = 250;

/** Sieht die gewählte Rolle das? Leer heisst: für alle. */
export const fuerRolle = (rollen: string[] | null | undefined, rolle: string | null) =>
  !rolle || !rollen?.length || rollen.includes(rolle);

export interface ThemaKurz {
  id: string;
  title: string;
  chapter: number;
  parent_id: string | null;
  sort_order: number;
}

export interface ThemaImBaum<T extends ThemaKurz> {
  thema: T;
  kinder: ThemaImBaum<T>[];
  /** Die Elternseite ist angegeben, aber nicht da – die Seite steht deshalb oben. */
  elternFehlt: boolean;
}

/** Die Themenseiten eines Kapitels als Baum; fehlt die Elternseite, steht die Seite oben. */
export function themenBaum<T extends ThemaKurz>(themen: T[], kapitel: number): ThemaImBaum<T>[] {
  const imKapitel = themen.filter((t) => t.chapter === kapitel);
  const ids = new Set(imKapitel.map((t) => t.id));
  const sortiert = (liste: T[]) =>
    [...liste].sort((a, b) => a.sort_order - b.sort_order || a.title.localeCompare(b.title, "de"));
  const knoten = (t: T, besucht: Set<string>): ThemaImBaum<T> => ({
    thema: t,
    elternFehlt: !!t.parent_id && !ids.has(t.parent_id),
    kinder: besucht.has(t.id)
      ? []
      : sortiert(imKapitel.filter((k) => k.parent_id === t.id)).map((k) => knoten(k, new Set([...besucht, t.id]))),
  });
  return sortiert(imKapitel.filter((t) => !t.parent_id || !ids.has(t.parent_id))).map((t) => knoten(t, new Set()));
}

/** Der Baum in Lesereihenfolge, flach – für Prüfliste und Navigation. */
export function inReihenfolge<T extends ThemaKurz>(baum: ThemaImBaum<T>[]): T[] {
  return baum.flatMap((k) => [k.thema, ...inReihenfolge(k.kinder)]);
}

export interface BaumKnoten {
  id: string;
  titel: string;
  ebene?: string | null;
  stufe?: string | null;
  text?: string | null;
  belege?: string[] | null;
  kinder?: BaumKnoten[] | null;
  darstellung?: boolean;
  fremd?: boolean;
}

/** Alle Karten-Kennungen in einem Gliederungsbaum. */
export function baumBelege(baum: BaumKnoten[] | null | undefined): string[] {
  return (baum ?? []).flatMap((k) => [...(k.belege ?? []), ...baumBelege(k.kinder)]);
}

/** Die Kennungen der Knoten auf dem Weg zur eigenen Einheit (`darstellung: true`). */
export function pfadZurEigenenEinheit(baum: BaumKnoten[] | null | undefined): string[] {
  for (const k of baum ?? []) {
    if (k.darstellung) return [k.id];
    const unten = pfadZurEigenenEinheit(k.kinder);
    if (unten.length) return [k.id, ...unten];
  }
  return [];
}

/**
 * Das Jahr einer Tafel für Leser, z. B. „1916“ oder „wohl 1916“, wenn nichts es
 * belegt. Woran die Datierung hängt, steht auf der Seite der Tafel.
 */
export const datierungText = (t: { year: number | null; dating_origin: string | null }) =>
  t.year ? `${t.dating_origin === "keine" ? "wohl " : ""}${t.year}` : "";

/** Nur diese Herkunft einer Datierung trägt eine Zählung. */
const BELASTBAR = ["rueckseite", "aufschrift", "poststempel", "beschriftung"] as const;

export const DATIERUNG: Record<string, string> = {
  rueckseite: "Rückseite",
  aufschrift: "Aufschrift",
  poststempel: "Poststempel",
  beschriftung: "Beschriftung",
  dateiname: "Dateiname",
  objekt: "nur durch ein abgebildetes Stück",
  literatur: "Fachliteratur",
  keine: "keine",
};

export const LAGE: Record<string, string> = {
  front: "Front",
  ruhe: "Ruhe",
  heimat: "Heimat",
  uebungsplatz: "Übungsplatz",
  atelier: "Atelier",
  unbekannt: "unbekannt",
};

export interface ZaehlTafel {
  id: string;
  title: string;
  year: number | null;
  dating_origin: string | null;
  situation: string | null;
  shows: { thema: string; merkmal: string; anzahl?: number }[];
}

/** Liest die Jahre aus „November 1916 – März 1917“, mit einem Jahr Luft auf jeder Seite. */
export function zeitraumJahre(period: string | null | undefined): [number, number] | null {
  const jahre = [...(period ?? "").matchAll(/\b(1\d{3}|20\d{2})\b/g)].map((m) => Number(m[1]));
  if (!jahre.length) return null;
  return [Math.min(...jahre) - 1, Math.max(...jahre) + 1];
}

export interface Zaehlung<T extends ZaehlTafel> {
  merkmale: string[];
  lagen: string[];
  /** Anzahl der Tafeln je `${merkmal}|${lage}` */
  zellen: Map<string, number>;
  gezaehlt: T[];
  nichtGezaehlt: { tafel: T; grund: string }[];
}

/**
 * Die Zähltabelle einer Themenseite: Merkmal × Lage, Anzahl der Tafeln.
 *
 * Nur belastbar datierte Tafeln zählen; eine nur über ein abgebildetes Stück
 * datierte Tafel bestätigte sonst die eigene Annahme. Mit Zeitraum zählen nur
 * Tafeln mit Jahr darin.
 */
export function zaehlen<T extends ZaehlTafel>(tafeln: T[], themaId: string, zeitraum: [number, number] | null): Zaehlung<T> {
  const zellen = new Map<string, number>();
  const merkmale: string[] = [];
  const lagen = new Set<string>();
  const gezaehlt: T[] = [];
  const nichtGezaehlt: { tafel: T; grund: string }[] = [];

  for (const t of tafeln) {
    const eintraege = t.shows.filter((z) => z.thema === themaId);
    if (!eintraege.length) continue;
    if (!t.dating_origin || !(BELASTBAR as readonly string[]).includes(t.dating_origin)) {
      nichtGezaehlt.push({ tafel: t, grund: `Datierung: ${DATIERUNG[t.dating_origin ?? "keine"] ?? t.dating_origin}` });
      continue;
    }
    if (zeitraum && (t.year == null || t.year < zeitraum[0] || t.year > zeitraum[1])) {
      nichtGezaehlt.push({ tafel: t, grund: t.year == null ? "ohne Jahr" : `${t.year}, ausserhalb des Zeitraums` });
      continue;
    }
    gezaehlt.push(t);
    const lage = t.situation ?? "unbekannt";
    lagen.add(lage);
    for (const m of new Set(eintraege.map((z) => z.merkmal))) {
      if (!merkmale.includes(m)) merkmale.push(m);
      zellen.set(`${m}|${lage}`, (zellen.get(`${m}|${lage}`) ?? 0) + 1);
    }
  }
  const lagenSortiert = Object.keys(LAGE).filter((l) => lagen.has(l)).concat([...lagen].filter((l) => !(l in LAGE)));
  return { merkmale, lagen: lagenSortiert, zellen, gezaehlt, nichtGezaehlt };
}

export interface ThemaVerweise extends ThemaKurz {
  cards: string[];
  body: string | null;
  tree: BaumKnoten[] | null;
}

/**
 * Welche Themenseiten eine Karte nennen oder auf welche sie zeigt: über
 * `karten`, den Text, den Gliederungsbaum und das Feld `thema` der Karte.
 */
export function themenDerKarte(
  karte: { id: string; topics: string[] },
  themen: ThemaVerweise[]
): ThemaVerweise[] {
  return themen.filter((t) => karte.topics.includes(t.id) || kartenDerThemenseite(t).has(karte.id));
}

const genannteKarten = new WeakMap<ThemaVerweise, Set<string>>();

/**
 * Die Karten, die eine Themenseite nennt. Gemerkt je Seite: Die Pflege fragt
 * für jede Karte jede Themenseite, und deren Text bei jeder Frage neu zu
 * durchsuchen hält die Seite sekundenlang an.
 */
function kartenDerThemenseite(t: ThemaVerweise): Set<string> {
  let karten = genannteKarten.get(t);
  if (!karten) {
    karten = new Set([...t.cards, ...kennungenImText(t.body).karte, ...baumBelege(t.tree)]);
    genannteKarten.set(t, karten);
  }
  return karten;
}

/** „1 Karte“, „3 Karten“ – die Zahl steht meist als Beiwerk unter einem Titel. */
export function kartenZahl(anzahl: number): string {
  return `${anzahl} ${anzahl === 1 ? "Karte" : "Karten"}`;
}
