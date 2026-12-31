import { nebenlaeufig } from "../_shared/abruf.ts";

/** Eine Markdown-Datei im Ordner; `text` oder `fehler` kommt beim Lesen dazu. */
export interface Textdatei {
  path: string;
  etag: string | null;
  text?: string;
  fehler?: string;
}

/** Eine Zeile aus library_file_texts. */
export interface GemerkterText {
  path: string;
  etag: string;
  content: string;
}

/** Der Zwischenspeicher der Texte; getrennt von der Datenbank, damit er sich ohne sie prüfen lässt. */
export interface Textspeicher {
  /** Welche Fassung (ETag) je Pfad gemerkt ist. */
  fassungen(): Promise<Map<string, string>>;
  texte(): Promise<GemerkterText[]>;
  merken(zeilen: GemerkterText[]): Promise<void>;
  vergessen(pfade: string[]): Promise<void>;
}

/** So viele Texte werden geladen und dann gemerkt; ein Abbruch kostet höchstens dieses Stück. */
const STUECK = 40;

/**
 * Lädt die Texte, die neu oder geändert sind, und merkt sie stückweise. Was
 * schon gemerkt ist, wird nicht noch einmal geholt.
 *
 * @param bis Zeitpunkt in Millisekunden, nach dem kein neues Stück beginnt.
 * @returns Wie viele Texte noch fehlen.
 */
export async function texteNachladen(
  dateien: Textdatei[],
  speicher: Textspeicher,
  laden: (datei: Textdatei) => Promise<{ text: string } | { fehler: string }>,
  bis: number,
): Promise<number> {
  const fassungen = await speicher.fassungen();
  const imOrdner = new Set(dateien.map((d) => d.path));
  const verschwunden = [...fassungen.keys()].filter((pfad) => !imOrdner.has(pfad));
  if (verschwunden.length) await speicher.vergessen(verschwunden);

  const fehlend = dateien.filter((d) => !d.etag || fassungen.get(d.path) !== d.etag);
  for (let i = 0; i < fehlend.length && Date.now() < bis; i += STUECK) {
    const stueck = fehlend.slice(i, i + STUECK);
    await nebenlaeufig(stueck, 8, async (d) => void Object.assign(d, await laden(d)));
    const gelesen = stueck.flatMap((d) => d.etag && d.text != null ? [{ path: d.path, etag: d.etag, content: d.text }] : []);
    if (gelesen.length) await speicher.merken(gelesen);
  }
  return fehlend.filter((d) => d.text == null).length;
}

/** Setzt bei allen übrigen Dateien den gemerkten Text ein – oder den Grund, warum er fehlt. */
export async function texteEinsetzen(dateien: Textdatei[], speicher: Textspeicher): Promise<void> {
  const gemerkt = new Map((await speicher.texte()).map((z) => [z.path, z]));
  for (const d of dateien) {
    if (d.text != null) continue;
    const z = gemerkt.get(d.path);
    if (z && z.etag === d.etag) d.text = z.content;
    else d.fehler ??= "Die Zeit hat nicht gereicht";
  }
}
