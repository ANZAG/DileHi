import type { Befund } from "./aufbereitung";
import type { OcrErgebnis, Schrift, SchriftWahl } from "./ocr";
import type { Zuschnitt } from "./verarbeitungKern";
import type { AbschlussStand } from "./abschluss";

/**
 * Der Zwischenspeicher des Scanners im Browser (IndexedDB).
 *
 * Ein Buch zu scannen dauert. Stürzt der Browser ab, geht das Handy in den
 * Ruhezustand oder schliesst jemand aus Versehen den Reiter, soll nicht das
 * halbe Buch weg sein. Deshalb liegt jede Aufnahme sofort hier, bis das PDF
 * hochgeladen ist. Danach wird alles gelöscht.
 *
 * Drei Ablagen: `sitzung` (wo man steht, klein), `dateien` (Bilder) und
 * `text` (was die Texterkennung je Seite gefunden hat).
 */

/** Wohin der Scan gehört – die Weiche vor dem Scannen. */
export type Weiche =
  | { art: "quelle"; sourceId: string; titel: string; epoch: string }
  | { art: "neu"; titel: string; epoch: string; folderId: string | null }
  | { art: "eingang"; titel: string }
  /** Neue Fotos für einzelne PDF-Seiten einer Quelle, in dieser Reihenfolge. */
  | { art: "ersetzen"; sourceId: string; titel: string; seiten: number[] };

export interface ScanSeite {
  id: string;
  bildId: string;
  breite: number;
  hoehe: number;
  /** Befund der Aufbereitung (fehlt bei älteren Aufnahmen). */
  befund?: Befund;
}

export interface Aufnahme {
  id: string;
  rohId: string;
  zuschnitt: Zuschnitt;
  seiten: ScanSeite[];
  /** Schon einmal von selbst gedreht (stand auf dem Kopf) – nicht noch einmal prüfen. */
  ausgerichtet?: boolean;
  /** Mit welchem Stand der Bildverarbeitung die Seiten gemacht sind (fehlt: vor dem ersten). */
  stand?: number;
  /** Aus welchen Bilddateien sie übernommen ist (`dateiKennung`) – auch aus ersetzten. */
  dateien?: string[];
}

export interface Sitzung {
  version: 1;
  weiche: Weiche | null;
  zuschnitt: Zuschnitt;
  schriftWahl: SchriftWahl;
  /** Was die Erkennung für dieses Buch gewählt hat, sobald die erste Seite gelesen ist. */
  schrift: Schrift | null;
  aufnahmen: Aufnahme[];
  /** Kennungen gelöschter und ersetzter Aufnahmen – damit ein zweites Gerät sie nicht zurückbringt. */
  geloescht?: string[];
  /** Wie weit das Hochladen gekommen ist – für einen zweiten Versuch. */
  abschluss?: AbschlussStand;
  /** Freiwillige Angaben fürs PDF und den Text-Export. */
  angaben?: BuchAngaben;
  /** Das angefangene Buch in SharePoint (Tabelle `scan_projects`), sobald es eines gibt. */
  projekt?: string;
}

export interface BuchAngaben {
  /** Titel des Buches, wie auf der Titelseite (sonst der Name der Quelle). */
  titel?: string;
  autor?: string;
  jahr?: string;
  /** PDF-Seite `pdfSeite` (ab 1) ist Seite `buchSeite` im Buch; davor römisch. */
  zaehlung?: { pdfSeite: number; buchSeite: number };
}

const DB = "quellen-scannen";
const ABLAGEN = ["sitzung", "dateien", "text"] as const;
/**
 * `merker` bleibt über das Hochladen hinaus: der beobachtete Ordner, damit er
 * beim nächsten Buch nicht neu ausgesucht werden muss.
 */
type Ablage = (typeof ABLAGEN)[number] | "merker";

let offen: Promise<IDBDatabase> | null = null;

function oeffnen(): Promise<IDBDatabase> {
  offen ??= new Promise((ok, fehler) => {
    const anfrage = indexedDB.open(DB, 2);
    anfrage.onupgradeneeded = () => {
      for (const a of [...ABLAGEN, "merker"]) {
        if (!anfrage.result.objectStoreNames.contains(a)) anfrage.result.createObjectStore(a);
      }
    };
    anfrage.onsuccess = () => ok(anfrage.result);
    anfrage.onerror = () => fehler(anfrage.error ?? new Error("Der Zwischenspeicher lässt sich nicht öffnen."));
  });
  offen.catch(() => (offen = null));
  return offen;
}

async function auftrag<T>(ablage: Ablage, modus: IDBTransactionMode, tun: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await oeffnen();
  return new Promise((ok, fehler) => {
    const t = db.transaction(ablage, modus);
    const r = tun(t.objectStore(ablage));
    const gescheitert = () => fehler(t.error?.name === "QuotaExceededError"
      ? new Error("Der Speicher des Geräts ist voll. Mach etwas Platz und nimm die Seite noch einmal auf.")
      : t.error ?? new Error("Der Zwischenspeicher nimmt nichts an."));
    t.oncomplete = () => ok(r.result);
    t.onerror = gescheitert;
    t.onabort = gescheitert;
  });
}

/** Lesen ohne Ausnahme: Ohne Zwischenspeicher geht es auch, nur ohne Rettungsnetz. */
async function lesen<T>(ablage: Ablage, schluessel: string): Promise<T | undefined> {
  try {
    return (await auftrag(ablage, "readonly", (s) => s.get(schluessel))) as T | undefined;
  } catch {
    return undefined;
  }
}

export const sitzungLaden = () => lesen<Sitzung>("sitzung", "aktuell");
export const sitzungSpeichern = (s: Sitzung) => auftrag("sitzung", "readwrite", (a) => a.put(s, "aktuell"));

export const dateiLaden = (id: string) => lesen<Blob>("dateien", id);
export const dateiSpeichern = (id: string, b: Blob) => auftrag("dateien", "readwrite", (a) => a.put(b, id));
export const dateiLoeschen = (id: string) => auftrag("dateien", "readwrite", (a) => a.delete(id)).catch(() => undefined);

/** Gelesener Text einer Seite; `bildId` sagt, zu welchem Bild er gehört (fehlt bei älteren Einträgen). */
export type GespeicherterText = OcrErgebnis & { bildId?: string };
export const textLaden = (seiteId: string) => lesen<GespeicherterText>("text", seiteId);
const textHoerer = new Set<(seiteId: string) => void>();
/** Meldet jeden neu gespeicherten Text – die Sicherung lädt ihn dann hoch. */
export function beiNeuemText(hoerer: (seiteId: string) => void): () => void {
  textHoerer.add(hoerer);
  return () => textHoerer.delete(hoerer);
}
export const textSpeichern = async (seiteId: string, t: GespeicherterText) => {
  await auftrag("text", "readwrite", (a) => a.put(t, seiteId));
  for (const h of textHoerer) h(seiteId);
};
export const textLoeschen = (seiteId: string) => auftrag("text", "readwrite", (a) => a.delete(seiteId)).catch(() => undefined);

export const merkerLaden = <T>(schluessel: string) => lesen<T>("merker", schluessel);
export const merkerSpeichern = (schluessel: string, wert: unknown) =>
  auftrag("merker", "readwrite", (a) => a.put(wert, schluessel)).catch(() => undefined);
export const merkerLoeschen = (schluessel: string) =>
  auftrag("merker", "readwrite", (a) => a.delete(schluessel)).catch(() => undefined);

/**
 * Löscht Bilder und Texte, auf die diese Sitzung nicht verweist – was vom
 * vorigen Stand übrig ist, nachdem ein anderer geholt wurde.
 */
export async function verwaisteLoeschen(s: Sitzung): Promise<void> {
  const gebraucht = new Set(s.aufnahmen.flatMap((a) => [a.rohId, ...a.seiten.flatMap((x) => [x.id, x.bildId])]));
  for (const ablage of ["dateien", "text"] as const) {
    const da = await auftrag(ablage, "readonly", (a) => a.getAllKeys()).catch(() => []);
    for (const k of da) {
      if (!gebraucht.has(String(k))) await auftrag(ablage, "readwrite", (a) => a.delete(k)).catch(() => undefined);
    }
  }
}

/**
 * Bittet den Browser, den Zwischenspeicher nicht von sich aus zu leeren.
 * Safari löscht sonst nach Tagen ohne Besuch, andere bei vollem Gerät – samt
 * Seiten, die noch nicht gesichert sind.
 */
export async function speicherBehalten(): Promise<void> {
  try { await navigator.storage?.persist?.(); } catch { /* dann ohne Zusage */ }
}

/** Alles weg – nach dem Hochladen oder wenn man neu anfängt. Der Merker bleibt. */
export async function allesLoeschen(): Promise<void> {
  for (const a of ABLAGEN) await auftrag(a, "readwrite", (s) => s.clear()).catch(() => undefined);
}

export const neueKennung = () =>
  typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
