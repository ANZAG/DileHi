/**
 * Quellen nachbearbeiten – läuft in der GitHub-Action „Quellen nachbearbeiten“
 * (.github/workflows/quellen.yml), mit `npx vite-node`, damit dieselben
 * Funktionen wie beim Scannen im Browser greifen (lib/scan/…).
 *
 * Stufe 1 (MODUS=text): Jede Quelle durchsuchbar machen, ohne die Datei
 * anzufassen. Je Seite:
 *   – Hat das PDF dort brauchbaren Text (am Rechner erstellt, guter
 *     Scanner), wird er übernommen.
 *   – Sonst wird die Seite gerendert (300 dpi), wie ein Scan aufbereitet
 *     (Beleuchtung, Lage, Schräglage) und gelesen – Antiqua oder Fraktur,
 *     an der ersten Seite entschieden.
 *   Der Text geht über die Edge Function `quellen-werkstatt` in die Suche.
 *   Ausdrücklich genannte Bilder (.jpg, etwa lange Bildschirmfotos) und
 *   Word-Dateien (.docx) gehen auch; ihr ganzer Text steht auf Seite 1.
 *
 * MODUS=pruefen: nur nachsehen und berichten, nichts schreiben.
 *
 * Stufe 2 – das PDF selbst verbessern, nur bei reinen Scans (jede Seite
 * ein grosses Bild; gemischte PDFs bleiben, sonst gingen am Rechner
 * gesetzte Seiten als Bild verloren):
 *   MODUS=probe       neues PDF bauen (aufbereitete Seiten, Textebene je
 *                     Zeile, eine Seitengrösse) und nur als Artefakt
 *                     ablegen – zum Vergleichen, nichts wird ersetzt.
 *   MODUS=verbessern  dasselbe, und ist es besser (mindestens so viel
 *                     echter Text, nicht grösser), ersetzt es die Datei in
 *                     SharePoint. Die alte Fassung bleibt im Versionsverlauf.
 *   MODUS=auftraege   der Lauf alle Viertelstunde: zuerst gescannte Bücher
 *                     zum PDF machen (scan_projects, Seiten aus der
 *                     Sicherung in SharePoint), dann neu fotografierte
 *                     Seiten einsetzen (source_page_jobs), dann Scans lesen,
 *                     deren Lesen der Scanner dem Server aufgetragen hat
 *                     (source_text_jobs). Die Seiten ohne Text bekommen
 *                     eine Textebene, die Bilder bleiben; danach ist der
 *                     Auftrag erledigt. Dateien, die im Eingangskorb einer
 *                     Quelle zugeordnet wurden, bekommen wie bei MODUS=text
 *                     nur den Suchtext; die Datei bleibt, wie sie ist.
 *                     Zum Schluss Lesefassungen für grosse Bücher.
 *   MODUS=lesefassungen  nur die Lesefassungen: eine kleinere zweite Datei
 *                     fürs Handy und das Buch in Teilen unter 9 MB; das
 *                     Original bleibt unberührt.
 *
 * Eingaben (Umgebung):
 *   FUNCTIONS_URL, QUELLEN_TOKEN   Zugang zur Edge Function
 *   MODUS          pruefen | text
 *   QUELLEN        Kennungen (Komma), leer = alle
 *   NEU            "true": auch Quellen, die schon Text haben; bei
 *                  MODUS=auftraege die genannten noch einmal ganz lesen, bei
 *                  MODUS=text gilt auf Scan-Seiten die neue Lesung schon,
 *                  wenn sie nicht schlechter ist als die alte Textebene
 *   GRENZE         höchstens so viele Quellen (0 = alle)
 *   DATEI          nur lokal: ein PDF lesen und berichten, ohne Netz
 *
 * Braucht poppler-utils (pdfinfo, pdftotext, pdftoppm), ImageMagick
 * (convert, nur für Lesefassungen) und die Modelle der
 * Texterkennung in public/ocr (scripts/ocr-dateien.mjs).
 */
import { execFileSync, spawn } from "node:child_process";
import { appendFileSync, copyFileSync, createWriteStream, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { cpus, tmpdir } from "node:os";
import { basename, join } from "node:path";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import { createScheduler, createWorker, OEM, PSM, type Scheduler } from "tesseract.js";
import jpeg from "jpeg-js";
import { PDFDocument, PDFName } from "pdf-lib";
import { aufbereiten, LEER_TINTE, schaerfeMessen, seiteAufbereiten, TEXTSEITE_ZEILEN, textLage, vierteldrehen } from "../src/lib/scan/aufbereitung";
import { textOderBild } from "../src/lib/scan/textzeilen";
import { kontrastStrecken, type Pixel } from "../src/lib/scan/geometrie";
import { angabenVervollstaendigen, pdfBauen, seitenBeschriftung, textEbeneEinfuegen, verwaisteEntfernen, type PdfSeite, type TextFuerSeite, type Wort } from "../src/lib/scan/pdf";
import { lesefassungBauen, type KleinesBild, type Verkleinern } from "../src/lib/scan/lesefassung";
import { blattangabenRichten, lesetext, markdownBauen, seitentextAufraeumen } from "../src/lib/scan/text";
import { einseitigUnscharf, kaumAufrechterText, klareZeilen, klarLesbar, klarWaagrecht, LESBAR_GRENZE, lesbarkeit, lesbarkeitOhneText, streifenLesbarkeit, unterschriftIn, WORT_RECHT_SICHER } from "../src/lib/scan/pruefung";
import { ZUR_SPRACHE } from "../src/lib/scan/ocr";
import { ABSCHNITT_PPI, abschnittsGrenzen, textAusWordXml } from "../src/lib/scan/ohnePdf";
import { inTeile } from "../src/lib/scan/pdfTeile";
import { andereLiestBesser, schriftwechselZaehlen, SICHER_GELESEN, type Leseprobe } from "../src/lib/scan/schriftwahl";
import { alteTextebeneEntfernen, schriftSchluessel } from "../src/lib/scan/textebeneEntfernen";
import { buchTitel, dateiname, pdfAngaben, seitenInReihenfolge } from "../src/lib/scan/buchPdf";
import type { Sitzung } from "../src/lib/scan/speicher";
import { fuerSalatPruefung, istZeichensalat, ohneWiederkehrendeZeilen, spracheRaten, textMasse, wortartig, zaehlungBereiche, zaehlungFinden, type Bereich } from "../src/lib/scan/text";

const MODUS = (process.env.MODUS ?? "pruefen").trim();
// „nachts“ und „auftraege“ meinen dasselbe: den Lauf, der alle Viertelstunde geht.
const NACHTS = MODUS === "auftraege" || MODUS === "nachts";
const NEU_BAUEN = MODUS === "probe" || MODUS === "verbessern" || NACHTS || MODUS.startsWith("austauschen");
const LIEST = MODUS === "text" || NEU_BAUEN;
const NEU = process.env.NEU === "true";
const GRENZE = Number(process.env.GRENZE ?? "0") || 0;
const WAHL = (process.env.QUELLEN ?? "").split(/[\s,]+/).filter(Boolean);
/** Diese Quellen auslassen (etwa Handschriften, deren Prüfung noch nicht sicher greift). */
const AUSSER = (process.env.AUSSER ?? "").split(/[\s,]+/).filter(Boolean);
const OCR = join(process.cwd(), "public", "ocr");
const MODELL = { antiqua: "deu", fraktur: "frak2021", latein: "lat", franzoesisch: "fra", englisch: "eng", latein_franzoesisch: "lat+fra" } as const;
/** Die jeweils andere deutsche Schrift (zum Gegenlesen unsicherer Seiten). */
const ANDERE: Partial<Record<Schrift, Schrift>> = { antiqua: "fraktur", fraktur: "antiqua" };
/** Unter dieser Sicherheit (in %) gilt eine Erkennung als unlesbar. */
const UNLESBAR = 40;
type Schrift = keyof typeof MODELL;

async function werkstatt<T>(action: string, extra: Record<string, unknown> = {}): Promise<T> {
  const url = `${process.env.FUNCTIONS_URL}/quellen-werkstatt`;
  for (let versuch = 1; ; versuch++) {
    const r = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-quellen-token": process.env.QUELLEN_TOKEN ?? "" },
      body: JSON.stringify({ action, ...extra }),
    });
    const daten = await r.json().catch(() => ({}));
    if (r.ok) return daten as T;
    if (r.status >= 500 && versuch < 3) { await new Promise((ok) => setTimeout(ok, 3000 * versuch)); continue; }
    throw new Error(`${action}: ${r.status} ${(daten as { error?: string }).error ?? ""}`);
  }
}

interface Quelle {
  id: string;
  title: string;
  file_name: string | null;
  file_size: number | null;
  mime_type: string | null;
  textSeiten: number;
  /** Das Lesen ist dem Server aufgetragen (Modus auftraege). */
  nachts?: boolean;
  /** Der Auftrag kam aus dem Eingangskorb: nur der Suchtext, die Datei bleibt. */
  nurSuchtext?: boolean;
  /** Gross und ohne aktuelle kleinere Fassung fürs Handy. */
  lesefassungFehlt?: boolean;
  epoch?: string | null;
}

const lauf = (prog: string, args: string[]) => execFileSync(prog, args, { maxBuffer: 1 << 30, stdio: ["ignore", "pipe", "ignore"] });

function seitenZahl(datei: string): number {
  const m = /Pages:\s+(\d+)/.exec(lauf("pdfinfo", [datei]).toString());
  return m ? Number(m[1]) : 0;
}

/**
 * Was die Werkzeuge über ein PDF wissen – je Dokument EINMAL erhoben, weil
 * jeder Aufruf das ganze PDF einliest und das bei grossen Scans je Seite und
 * Werkzeug Sekunden kostet.
 */
interface Dokument {
  groessen: { b: number; h: number }[];
  texte: string[];
  /** Bilder je Seite: Fläche in Bildpunkten, ppi und Kodierung (jpeg, ccitt, jbig2 …). */
  bilder: { punkte: number; ppi: number; art: string }[][];
  /** Erzeuger laut PDF (Creator) – unsere eigenen PDFs erkennen wir daran. */
  erzeuger: string;
}
const dokumente = new Map<string, Dokument>();

function dokument(datei: string): Dokument {
  let d = dokumente.get(datei);
  if (d) return d;
  const zahl = seitenZahl(datei);
  const groessen = Array.from({ length: zahl }, () => ({ b: 420, h: 595 }));
  for (const m of lauf("pdfinfo", ["-f", "1", "-l", String(zahl), datei]).toString().matchAll(/Page\s+(\d+)\s+size:\s+([\d.]+)\s+x\s+([\d.]+)/g)) {
    groessen[Number(m[1]) - 1] = { b: Number(m[2]), h: Number(m[3]) };
  }
  // pdftotext trennt die Seiten mit einem Seitenvorschub.
  const texte = lauf("pdftotext", ["-enc", "UTF-8", datei, "-"]).toString().split("\f").slice(0, zahl);
  while (texte.length < zahl) texte.push("");
  const bilder: { punkte: number; ppi: number; art: string }[][] = Array.from({ length: zahl }, () => []);
  for (const z of lauf("pdfimages", ["-list", datei]).toString().split("\n").slice(2)) {
    const t = z.trim().split(/\s+/);
    const seite = Number(t[0]);
    // „stencil“: reine Schwarz-Weiss-Scans (JBIG2, CCITT) liegen oft als Maske im PDF.
    if ((t[2] === "image" || t[2] === "stencil") && seite >= 1 && seite <= zahl) bilder[seite - 1].push({ punkte: Number(t[3]) * Number(t[4]), ppi: Number(t[12]) || 150, art: t[8] ?? "" });
  }
  const erzeuger = /Creator:\s+(.*)/.exec(lauf("pdfinfo", [datei]).toString())?.[1]?.trim() ?? "";
  d = { groessen, texte, bilder, erzeuger };
  dokumente.set(datei, d);
  return d;
}

/** Grösse einer Seite in Punkten (1/72 Zoll). */
function seitenGroesse(datei: string, i: number): { b: number; h: number } {
  return dokument(datei).groessen[i - 1] ?? { b: 420, h: 595 };
}

const pdfText = (datei: string, i: number) => dokument(datei).texte[i - 1] ?? "";

/**
 * Ist der Text, den das PDF schon hat, brauchbar? Genug Wörter, und die
 * meisten sehen wie Wörter aus (kein Zeichenmüll einer schlechten
 * Erkennung, keine Textebene auf dem Kopf).
 */
export function textBrauchbar(text: string): boolean {
  const teile = text.split(/\s+/).filter(Boolean);
  if (teile.length < 15) return false;
  const woerter = teile.filter((t) => /^[(„"»«']*[\p{L}ſ]{2,}[-.,;:!?)"“'»«]*$/u.test(t));
  const kurz = teile.filter((t) => t.length <= 2).length;
  return woerter.length / teile.length >= 0.65 && kurz / teile.length < 0.35;
}

/** Alte Erkennung, der man nicht trauen sollte: unter 75 % wortartig. */
function fragwuerdig(text: string): boolean {
  const w = wortartig([text]);
  return w.zahl > 0 && w.anteil < 0.75;
}

/**
 * Ist die neue Lesung einer Seite besser als ihre alte Textebene? Es
 * entscheidet der Anteil echter Wörter; bei gleichem Anteil die Menge
 * (mindestens 10 % mehr echte Wörter).
 *
 * @param gleichGutReicht Die neue Lesung gilt schon, wenn sie nicht schlechter
 *   ist. Alte Textebenen fremder Programme lesen oft einzelne Buchstaben
 *   durchgehend falsch („K.loster“) – zu wenige Wörter für einen Unterschied
 *   im Anteil, aber die Suche findet sie nicht.
 */
export function besserAlsAlt(neu: string, alt: string, gleichGutReicht = false): boolean {
  if (!alt.trim()) return true;
  const n = wortartig([neu]), a = wortartig([alt]);
  const en = echteWoerter(neu), ea = echteWoerter(alt);
  if (n.anteil >= a.anteil + 0.05 && en >= ea * 0.8) return true;
  if (gleichGutReicht && n.anteil >= a.anteil - 0.02 && en >= ea * 0.95) return true;
  return n.anteil >= a.anteil - 0.02 && en > ea * 1.1;
}

const SPRACHE_NAME: Record<Schrift, string> = {
  antiqua: "Deutsch", fraktur: "Deutsch (Fraktur)", latein: "Latein", franzoesisch: "Französisch", englisch: "Englisch", latein_franzoesisch: "Latein, Französisch",
};

/**
 * Angaben fürs neue PDF: Autor aus dem Original (falls gesetzt) oder aus
 * einem Titel „Autor: Werk“ bzw. einem Titel aus nur einem Namen („Pivka“);
 * Thema das Werk; Stichwörter Epoche, Sprache, Quellensammlung; Zählung aus
 * den erkannten Seitenzahlen.
 */
/** Legt ein Bild abschnittsweise in ein PDF, damit es wie ein Scan gelesen werden kann. */
async function bildAlsPdf(bytes: Uint8Array): Promise<Uint8Array> {
  const roh = jpeg.decode(bytes, { useTArray: true, maxMemoryUsageInMB: 2048 });
  const bild: Pixel = { breite: roh.width, hoehe: roh.height, daten: new Uint8ClampedArray(roh.data.buffer, roh.data.byteOffset, roh.data.byteLength) };
  const grenzen = abschnittsGrenzen(bild);
  const pdf = await PDFDocument.create();
  for (const [k, oben] of grenzen.slice(0, -1).entries()) {
    const hoehe = grenzen[k + 1] - oben;
    const teil = Buffer.from(roh.data.buffer, roh.data.byteOffset + oben * roh.width * 4, hoehe * roh.width * 4);
    const eingebettet = await pdf.embedJpg(jpeg.encode({ data: teil, width: roh.width, height: hoehe }, 92).data);
    const masse = { width: (roh.width * 72) / ABSCHNITT_PPI, height: (hoehe * 72) / ABSCHNITT_PPI };
    pdf.addPage([masse.width, masse.height]).drawImage(eingebettet, { x: 0, y: 0, ...masse });
  }
  return pdf.save();
}

const endung = (name: string | null) => /\.([a-z0-9]+)$/i.exec(name ?? "")?.[1].toLowerCase() ?? "";
const istBilddatei = (name: string | null) => ["jpg", "jpeg"].includes(endung(name));
const istWordDatei = (name: string | null) => endung(name) === "docx";

/**
 * Liest eine Quelle, die kein PDF ist. Die Suche kennt dort keine Seiten zum
 * Aufschlagen, deshalb bildet der ganze Text eine einzige Seite.
 */
async function ohnePdfLesen(datei: string, q: Pick<Quelle, "title" | "file_name" | "epoch">): Promise<{ bericht: Bericht; texte: string[] }> {
  if (istWordDatei(q.file_name)) {
    const text = textAusWordXml(lauf("unzip", ["-p", datei, "word/document.xml"]).toString("utf8"));
    return {
      bericht: { titel: q.title, seiten: 1, ausPdf: 1, gelesen: 0, leer: text ? 0 : 1, unsicher: 0, woerter: echteWoerter(text), schrift: "–", megabyte: 0, sekunden: 0 },
      texte: [text],
    };
  }
  const alsPdf = `${datei}.abschnitte.pdf`;
  try {
    writeFileSync(alsPdf, await bildAlsPdf(readFileSync(datei)));
    const { bericht, texte } = await bearbeiten(alsPdf, q.title, true, q.epoch);
    return { bericht, texte: [texte.filter((t) => t.trim()).join("\n\n")] };
  } finally {
    rmSync(alsPdf, { force: true });
  }
}

function angabenFuer(datei: string, titel: string, epoche: string | null | undefined, texte: string[], schrift?: Schrift) {
  const info = lauf("pdfinfo", [datei]).toString("utf8");
  const feld = (name: string) => new RegExp(`^${name}:\\s+(.+)$`, "m").exec(info)?.[1]?.trim() || undefined;
  const ohneEndung = titel.replace(/\.pdf$/i, "").trim();
  const teile = /^([^:]{2,40}):\s*(.+)$/.exec(ohneEndung);
  const einName = /^\p{Lu}[\p{L}'-]+$/u.test(ohneEndung) && !/\.pdf$/i.test(titel);
  const autor = feld("Author") ?? (teile ? teile[1].trim() : einName ? ohneEndung : undefined);
  const thema = teile ? teile[2].trim() : ohneEndung;
  const ep = epoche ? (epoche === "mittelalter" ? "Mittelalter" : epoche) : undefined;
  const stichwoerter = [ep, schrift ? SPRACHE_NAME[schrift] : undefined, "Quellensammlung"].filter((x): x is string => !!x);
  // Sprache aus dem Text des ganzen Werks (nicht aus Ordner oder Modell) –
  // eine deutsche Einleitung macht ein lateinisches Werk nicht deutsch.
  const mitText = texte.filter((t) => t.trim());
  const schritt = Math.max(1, Math.floor(mitText.length / 60));
  const stichprobe = mitText.filter((_, i) => i % schritt === 0).join("\n");
  const sprache = ({ deu: "de-DE", lat: "la", fra: "fr", eng: "en", "lat+fra": "la" } as const)[spracheRaten(stichprobe) ?? "deu"];
  return { titel: ohneEndung, autor, thema, stichwoerter, sprache, zaehlung: zaehlungFinden(texte), bereiche: zaehlungBereiche(texte) };
}

/** Anteil der Wörter (ab 3 Zeichen), deren Rahmen breiter als hoch ist; ohne solche 1. */
export function waagrecht(woerter: Wort[]): number {
  const lange = woerter.filter((w) => w.text.trim().length >= 3);
  if (!lange.length) return 1;
  return lange.filter((w) => w.x1 - w.x0 > w.y1 - w.y0).length / lange.length;
}

/** Wörter, die wie Wörter aussehen (kein Zeichenmüll). */
export function echteWoerter(text: string): number {
  return text.split(/\s+/).filter((t) => /^[(„"»«']*[\p{L}ſ]{2,}[-.,;:!?)"“'»«]*$/u.test(t)).length;
}

/**
 * Ist die Seite ein Scan – füllt ein grosses Bild sie (mindestens ein
 * Viertel der Fläche bei 150 dpi)? Dann sagt eine vorhandene Textebene
 * wenig: Sie kann von einer schlechten Erkennung stammen oder lückenhaft
 * sein. Solche Seiten werden immer gelesen, und es gilt, was mehr echte
 * Wörter hat.
 */
function istScan(datei: string, i: number): boolean {
  return scanPpi(datei, i) > 0;
}

/** Auflösung (ppi) des grossen Bildes einer Scan-Seite, 0 wenn keine Scan-Seite. */
function scanPpi(datei: string, i: number): number {
  const g = seitenGroesse(datei, i);
  const flaeche = (g.b / 72) * (g.h / 72) * 150 * 150;
  let ppi = 0;
  for (const b of dokument(datei).bilder[i - 1] ?? []) if (b.punkte >= flaeche * 0.25) ppi = Math.max(ppi, b.ppi);
  return ppi;
}

/**
 * Eine Seite rendern (höchstens 300 dpi, höchstens 3300 Punkte lang) – als
 * Bild für die Aufbereitung. `nativ`: nicht über die Auflösung des
 * eingebetteten Fotos hinaus hochrechnen – hochgerechnet liest Tesseract
 * solche Fotos mit Lücken, in der echten Grösse fehlerfrei.
 */
function rendern(datei: string, i: number, ordner: string, nativ = false): Pixel & { dpi: number } {
  const g = seitenGroesse(datei, i);
  let dpi = Math.max(100, Math.min(300, Math.floor((3300 * 72) / Math.max(g.b, g.h))));
  const ppi = nativ ? scanPpi(datei, i) : 0;
  if (ppi >= 120) dpi = Math.min(dpi, Math.ceil(ppi));
  const ziel = join(ordner, `s${i}`);
  lauf("pdftoppm", ["-f", String(i), "-l", String(i), "-r", String(dpi), "-singlefile", datei, ziel]);
  const bild = ppmLesen(readFileSync(`${ziel}.ppm`));
  rmSync(`${ziel}.ppm`, { force: true });
  return { ...bild, dpi };
}

/** PPM (P6) in RGBA. */
export function ppmLesen(b: Buffer): Pixel {
  let pos = 0;
  const feld = () => {
    while (pos < b.length) {
      if (b[pos] === 0x23) { while (b[pos] !== 0x0a) pos++; } // Kommentar
      else if (b[pos] <= 0x20) pos++;
      else break;
    }
    const start = pos;
    while (pos < b.length && b[pos] > 0x20) pos++;
    return b.subarray(start, pos).toString("latin1");
  };
  const art = feld(), breite = Number(feld()), hoehe = Number(feld()), max = Number(feld());
  pos++;
  if (art !== "P6" || max !== 255) throw new Error(`Unerwartetes Bild: ${art} ${max}`);
  const daten = new Uint8ClampedArray(breite * hoehe * 4);
  for (let k = 0, q = pos; k < breite * hoehe; k++, q += 3) {
    daten[k * 4] = b[q]; daten[k * 4 + 1] = b[q + 1]; daten[k * 4 + 2] = b[q + 2]; daten[k * 4 + 3] = 255;
  }
  return { breite, hoehe, daten };
}

/** Graubild (PGM) für Tesseract. */
function pgm(bild: Pixel): Buffer {
  const kopf = Buffer.from(`P5\n${bild.breite} ${bild.hoehe}\n255\n`, "latin1");
  const grau = Buffer.alloc(bild.breite * bild.hoehe);
  for (let k = 0; k < grau.length; k++) grau[k] = bild.daten[k * 4];
  return Buffer.concat([kopf, grau]);
}

/**
 * Wie beim Scannen: Beleuchtung, Lage, Schräglage. `pdfBild` ist das Bild
 * fürs PDF (Bildseiten farbig, Einbände nur gestreckt), `bild` die graue
 * Fassung zum Lesen.
 */
function zumLesen(roh: Pixel, nichtVierteln = false): { bild: Pixel; pdfBild: Pixel; dunkel: boolean; quer: boolean; zeilen: number; bildseite: boolean } {
  const { bild: pdfBild, befund } = seiteAufbereiten(roh, { farbig: false, nichtVierteln });
  if (befund.dunkel) kontrastStrecken(pdfBild);
  const bild = { breite: pdfBild.breite, hoehe: pdfBild.hoehe, daten: new Uint8ClampedArray(pdfBild.daten) };
  if (befund.farbig && !befund.dunkel) aufbereiten(bild, { farbig: false });
  if (befund.dunkel || befund.farbig) {
    // Grau zum Lesen; helle Schrift auf dunklem Grund dreht Tesseract selbst um.
    for (let i = 0; i < bild.daten.length; i += 4) {
      const g = (bild.daten[i] * 77 + bild.daten[i + 1] * 150 + bild.daten[i + 2] * 29) >> 8;
      bild.daten[i] = bild.daten[i + 1] = bild.daten[i + 2] = g;
    }
  }
  return { bild, pdfBild, dunkel: befund.dunkel, quer: befund.quer, zeilen: befund.zeilen, bildseite: befund.bildseite };
}

/**
 * Fürs Einfügen einer Textebene: aufbereitet (Beleuchtung), aber NICHT
 * gedreht oder gerade gezogen – die Wörter müssen auf dem Bild im
 * Original liegen.
 */
function zumLesenGerade(roh: Pixel): Pixel {
  const bild = { breite: roh.breite, hoehe: roh.hoehe, daten: new Uint8ClampedArray(roh.daten) };
  const { dunkel } = aufbereiten(bild, { farbig: false });
  if (dunkel) {
    for (let i = 0; i < bild.daten.length; i += 4) {
      const g = (bild.daten[i] * 77 + bild.daten[i + 1] * 150 + bild.daten[i + 2] * 29) >> 8;
      bild.daten[i] = bild.daten[i + 1] = bild.daten[i + 2] = g;
    }
  }
  return bild;
}

/**
 * Wie wird das PDF verbessert? Handyfotos (JPEG, gross je Seite) neu bauen –
 * Aufbereitung und JPEG machen sie besser und kleiner. Alles andere, vor
 * allem Schwarzweiss-Scans (CCITT, JBIG2, wenige KB je Seite), bekommt nur
 * eine Textebene auf die Seiten ohne Text; die Bilder bleiben, denn neu
 * gebaut würden sie ein Vielfaches grösser.
 */
function wegFuer(datei: string, zahl: number, nurScans: boolean): "neu" | "textebene" {
  const d = dokument(datei);
  const bilder = d.bilder.flat();
  const jpeg = bilder.filter((b) => b.art === "jpeg" || b.art === "jpx").length;
  const jeSeite = readFileSync(datei).length / Math.max(1, zahl);
  return nurScans && bilder.length && jpeg / bilder.length >= 0.8 && jeSeite >= 120_000 ? "neu" : "textebene";
}

/** Längste Seite eines Bildes im neuen PDF (gut 300 ppi bei A5), wie beim Scannen. */
const PDF_MAX = 2400;

/** Verkleinern (bilinear, mit 2 × 2 Stichproben je Punkt; vergrössern nur mit `auch`). */
function skalieren(bild: Pixel, f: number, auch = false): Pixel {
  if (Math.abs(f - 1) < 0.001 || (f > 1 && !auch)) return bild;
  const b = Math.max(1, Math.round(bild.breite * f)), h = Math.max(1, Math.round(bild.hoehe * f));
  const aus = new Uint8ClampedArray(b * h * 4);
  const w = bild.breite, d = bild.daten;
  for (let y = 0; y < h; y++) for (let x = 0; x < b; x++) {
    const o = (y * b + x) * 4;
    let r = 0, g = 0, bl = 0;
    for (const [dx, dy] of [[0.25, 0.25], [0.75, 0.25], [0.25, 0.75], [0.75, 0.75]]) {
      const sx = Math.min(w - 1, Math.floor((x + dx) / f)), sy = Math.min(bild.hoehe - 1, Math.floor((y + dy) / f));
      const i = (sy * w + sx) * 4;
      r += d[i]; g += d[i + 1]; bl += d[i + 2];
    }
    aus[o] = r / 4; aus[o + 1] = g / 4; aus[o + 2] = bl / 4; aus[o + 3] = 255;
  }
  return { breite: b, hoehe: h, daten: aus };
}

/**
 * Eine Seite fürs neue PDF: JPEG (Qualität 75), Wörter im selben Massstab.
 * Nicht feiner als das Bild im alten PDF (`ppi`) – gelesen wird mit 300 dpi,
 * aber ins PDF kommen keine Punkte, die das Original nicht hatte.
 */
function fuersPdf(bild: Pixel, woerter: Wort[], dpi: number, ppi: number): PdfSeite & { dpi: number } {
  const f = Math.min(1, PDF_MAX / Math.max(bild.breite, bild.hoehe), ppi > 0 ? ppi / dpi : 1);
  const klein = skalieren(bild, f);
  const bytes = jpeg.encode({ data: Buffer.from(klein.daten.buffer, klein.daten.byteOffset, klein.daten.byteLength), width: klein.breite, height: klein.hoehe }, 75).data;
  return {
    jpeg: new Uint8Array(bytes),
    breite: klein.breite,
    hoehe: klein.hoehe,
    woerter: woerter.map((w) => ({ ...w, x0: w.x0 * f, y0: w.y0 * f, x1: w.x1 * f, y1: w.y1 * f })),
    dpi: dpi * f,
  };
}

/** Berichtigt eine Zahl hinter „Fol.“ auch in der Textebene: Dort sind es zwei einzelne Wörter. */
function woerterRichten(woerter: { text: string }[], richten: (text: string) => string): void {
  for (let k = 1; k < woerter.length; k++) {
    const vor = woerter[k - 1].text;
    if (/^\P{L}*fol(i[oa]|ium)?\.?$/iu.test(vor)) woerter[k].text = richten(`${vor} ${woerter[k].text}`).slice(vor.length + 1);
  }
}

const planer = new Map<string, Promise<Scheduler>>();
/** @param einzeln Nach einzelnen Zeilen irgendwo im Bild suchen (Unterschrift einer Tafel) statt nach Textspalten. */
function planerFuer(schrift: Schrift, einzeln = false): Promise<Scheduler> {
  const kennung = `${schrift}${einzeln ? " einzeln" : ""}`;
  let p = planer.get(kennung);
  if (!p) {
    p = (async () => {
      const s = createScheduler();
      const zahl = Math.max(1, Math.min(4, cpus().length));
      for (let i = 0; i < zahl; i++) {
        const w = await createWorker(MODELL[schrift], OEM.LSTM_ONLY, { langPath: OCR, gzip: true, cacheMethod: "none" });
        await w.setParameters({ tessedit_pageseg_mode: einzeln ? PSM.SPARSE_TEXT : PSM.AUTO, preserve_interword_spaces: "1" });
        s.addWorker(w);
      }
      return s;
    })();
    planer.set(kennung, p);
  }
  return p;
}

interface Lesung { text: string; sicherheit: number; woerter: Wort[]; kopf: boolean; /** Wörter unter 60 % Sicherheit (nur mit NEU_BAUEN gezählt). */ unsicher: number }

async function lesen(bild: Buffer, schrift: Schrift, einzeln = false): Promise<Lesung> {
  const s = await planerFuer(schrift, einzeln);
  const { data } = await s.addJob("recognize", bild, {}, { text: true, blocks: NEU_BAUEN });
  const woerter: Wort[] = [];
  let unsicher = 0;
  for (const b of data.blocks ?? []) for (const a of b.paragraphs) for (const z of a.lines) for (const w of z.words) {
    if (!w.text.trim()) continue;
    woerter.push({ text: w.text, x0: w.bbox.x0, y0: w.bbox.y0, x1: w.bbox.x1, y1: w.bbox.y1, sicher: w.confidence });
    if (w.confidence < 60) unsicher++;
  }
  return { text: data.text ?? "", sicherheit: data.confidence ?? 0, woerter, kopf: false, unsicher };
}

/**
 * Antiqua oder Fraktur für eine Seite: Sicherheit allein täuscht bei
 * verzerrten Fotos (dort liest das falsche Modell mit ähnlicher Sicherheit
 * Bruchstücke). Es zählt die Sicherheit mal der Zahl echter Wörter; Fraktur
 * braucht 10 % Vorsprung, wie `besteSchrift` sie bevorzugt Antiqua.
 */
function schriftWaehlen<T extends Lesung & { schrift: Schrift }>(antiqua: T, fraktur: T): T {
  const wert = (l: Lesung) => l.sicherheit * echteWoerter(l.text);
  return wert(fraktur) > wert(antiqua) * 1.1 ? fraktur : antiqua;
}

const leseprobe = (l: Lesung): Leseprobe => ({ sicherheit: l.sicherheit, echteWoerter: echteWoerter(l.text) });

/** Die häufigste Wahl; bei Gleichstand die erste. */
function mehrheit<T>(stimmen: T[]): T {
  const zahl = new Map<T, number>();
  for (const s of stimmen) zahl.set(s, (zahl.get(s) ?? 0) + 1);
  return [...zahl].sort((a, b) => b[1] - a[1])[0][0];
}

/** Lesen, und wenn es schlecht aussieht, auch auf dem Kopf (wie in der App). */
async function seiteLesen(bild: Pixel, schrift: Schrift): Promise<Lesung> {
  const r = await lesen(pgm(bild), schrift);
  if (r.sicherheit >= 45 || r.text.trim().length < 80) return r;
  const kopf = await lesen(pgm(vierteldrehen(vierteldrehen(bild))), schrift);
  // Kopfstehend nur bei deutlich mehr echten Wörtern: Auf Bildtafeln mit
  // kurzer Unterschrift liest Tesseract kopfüber oft „sicherer“.
  const ew = echteWoerter(r.text), ek = echteWoerter(kopf.text);
  // Bei Quertext liest Tesseract Buchstabe für Buchstabe, mal so, mal so herum sicherer.
  if (kopf.woerter.length && waagrecht(kopf.woerter) < 0.6) return r;
  return kopf.sicherheit >= 50 && kopf.sicherheit >= r.sicherheit + 15 && ek >= 20 && ek >= ew * 1.5 + 5 ? { ...kopf, kopf: true } : r;
}

/** Grund, aus dem eine Seite neu fotografiert werden sollte (source_page_checks). */
type Nachfotografieren = "unscharf";

const mitSicherheit = (w: Wort) => ({ text: w.text, sicherheit: w.sicher ?? 0 });
const mitLage = (l: Lesung) => l.woerter.map((w) => ({ ...mitSicherheit(w), waagrecht: w.x1 - w.x0 > w.y1 - w.y0 }));

/** Lesbarkeit der oberen und der unteren Hälfte einer gelesenen Seite. */
function haelftenLesbarkeit(r: Pick<Lesung, "woerter">, bild: Pixel): [number | null, number | null] {
  const oben = (w: Wort) => (w.y0 + w.y1) / 2 < bild.hoehe / 2;
  return [lesbarkeit(r.woerter.filter(oben).map(mitSicherheit)), lesbarkeit(r.woerter.filter((w) => !oben(w)).map(mitSicherheit))];
}

/**
 * Wie in der App (`streifenLesbarkeit`): Lesbarkeit je Hälfte der Seite,
 * die schlechtere zählt – verwackelt ist oft nur ein Teil. Findet die
 * Erkennung auf einer Seite mit deutlichen Zeilen kaum Wörter, ist sie so
 * verwackelt, dass nichts mehr zu lesen ist.
 *
 * @param bild Das gelesene Bild (für Höhe, Tinte und Zeilen).
 */
function seiteLesbar(r: Pick<Lesung, "woerter">, bild: Pixel): number | null {
  const wert = streifenLesbarkeit(haelftenLesbarkeit(r, bild));
  if (wert !== null) return wert;
  // Karten und Abbildungen haben viel Tinte und wenig Wörter: nur auf
  // Seiten mit Zeilen heisst das „unscharf“.
  const lage = textLage(bild);
  const text = lage.zeilen >= TEXTSEITE_ZEILEN || textOderBild(bild) === "text";
  if (!text) return null;
  // Zeilen ohne Tinte: zu Grau verwischt.
  return lage.tinte < LEER_TINTE ? 0 : lesbarkeitOhneText(r.woerter.map(mitSicherheit), lage.tinte, schaerfeMessen(bild).text);
}

/** Eine Lesung mit dem Bild, auf dem ihre Wörter liegen. */
interface Gelegt {
  r: Lesung;
  bild: Pixel;
  /** Drehung des Bildes im Uhrzeigersinn. */
  quer: 0 | 90 | 270;
  /** Gelesen ist nur die Unterschrift einer Tafel. */
  tafel?: boolean;
}

/**
 * Eine quer gedruckte Tabelle liest sich aufrecht wie eine verwackelte
 * Seite. Bevor eine Seite als unscharf gilt, wird sie deshalb auch um 90°
 * und 270° gedreht gelesen; quer gilt nur, wenn sie sich so klar liest
 * (`streifenLesbarkeit`).
 *
 * Eine Tafel mit senkrechter Unterschrift gilt nicht als unscharf, ihr fehlte
 * aber der Text: Steht aufrecht kaum etwas da, sucht `tafelLesen` danach.
 *
 * @param istBild Ist die Seite ein ganzseitiges Bild? Nur gefragt, wenn sie schlecht gelesen ist.
 */
async function auchQuerLesen(r: Lesung, bild: Pixel, schrift: Schrift, istBild: () => boolean): Promise<Gelegt> {
  if (r.kopf) return { r, bild, quer: 0 };
  if (!schlechtGelesen(r, bild) || istBild()) {
    const suchen = NEU_BAUEN && kaumAufrechterText(mitLage(r)) && textLage(bild).tinte >= LEER_TINTE;
    return suchen ? tafelLesen(r, bild, schrift) : { r, bild, quer: 0 };
  }
  const rechts = vierteldrehen(bild);
  let beste: Gelegt = { r, bild, quer: 0 };
  let wert = 0;
  for (const [quer, gedreht] of [[90, rechts], [270, vierteldrehen(vierteldrehen(rechts))]] as const) {
    const q = await lesen(pgm(gedreht), schrift);
    const w = streifenLesbarkeit([0], [haelftenLesbarkeit(q, gedreht)]) ?? 0;
    if (w > wert && waagrecht(q.woerter) >= 0.6 && echteWoerter(q.text) > echteWoerter(r.text)) {
      wert = w;
      beste = { r: q, bild: gedreht, quer };
    }
  }
  return beste;
}

/** Auf manchen Tafeln stört das Druckraster die Erkennung; verkleinert verschwindet es, die Schrift bleibt lesbar. */
const TAFEL_KLEIN = 0.6;

/** Einzelne Zeilen irgendwo im Bild lesen, dazu das Bild auf `f` verkleinern. */
async function einzelneZeilen(bild: Pixel, f: number, schrift: Schrift): Promise<Lesung> {
  const r = await lesen(pgm(f === 1 ? bild : skalieren(bild, f)), schrift, true);
  return { ...r, woerter: r.woerter.map((w) => ({ ...w, x0: w.x0 / f, y0: w.y0 / f, x1: w.x1 / f, y1: w.y1 / f })) };
}

/**
 * Sucht die Unterschrift einer Tafel, auch um 90° und 270° gedreht. Vom Bild
 * selbst bleibt kein Text übrig, nur die klar gelesenen Zeilen.
 */
async function tafelLesen(r: Lesung, bild: Pixel, schrift: Schrift): Promise<Gelegt> {
  const rechts = vierteldrehen(bild);
  const lagen = [[0, bild], [90, rechts], [270, vierteldrehen(vierteldrehen(rechts))]] as const;
  const gelesen = await Promise.all(lagen.map(async ([, b]) => {
    const [gross, klein] = await Promise.all([1, TAFEL_KLEIN].map((f) => einzelneZeilen(b, f, schrift)));
    return klarWaagrecht(mitLage(klein)) > klarWaagrecht(mitLage(gross)) ? klein : gross;
  }));
  const n = unterschriftIn(mitLage(r), gelesen.map(mitLage));
  if (n < 0) return { r, bild, quer: 0 };
  const [quer, gedreht] = lagen[n];
  const { text, woerter } = gelesen[n];
  const sichere = woerter.filter((w) => (w.sicher ?? 0) >= WORT_RECHT_SICHER);
  const sicherheit = sichere.reduce((a, w) => a + (w.sicher ?? 0), 0) / sichere.length;
  return { r: { ...gelesen[n], text: klareZeilen(text, woerter.map(mitSicherheit)), woerter: sichere, sicherheit }, bild: gedreht, quer, tafel: true };
}

function schlechtGelesen(r: Lesung, bild: Pixel): boolean {
  const wert = seiteLesbar(r, bild);
  return wert !== null && wert < LESBAR_GRENZE;
}

/**
 * Soll die Seite neu fotografiert werden? Kopfstehende nicht: Die dreht der Server im PDF um.
 *
 * Ein ganzseitiges Bild auch nicht: Aus Fenstern und Schraffuren liest die
 * Erkennung nur Bruchstücke, das sagt nichts über die Schärfe. Die hat schon
 * das Gerät am Bild gemessen (`seitePruefen`).
 */
function nachfotografieren(r: Lesung, bild: Pixel, istBild: () => boolean): Nachfotografieren | null {
  const einseitig = einseitigUnscharf(r.woerter.map((w) => ({ ...mitSicherheit(w), mitte: (w.x0 + w.x1) / 2 }))) !== null;
  if ((!einseitig && !schlechtGelesen(r, bild)) || istBild()) return null;
  // Auf einer leeren Seite liest die Erkennung den Schatten am Rand als Zeichen.
  if (textLage(bild).tinte < LEER_TINTE) return null;
  // Auf der scharfen Seite des Blattes stehen genug klare Wörter; das entlastet die andere nicht.
  if (einseitig) return "unscharf";
  return klarLesbar(r.woerter.map(mitSicherheit), schaerfeMessen(bild).text) ? null : "unscharf";
}

/**
 * Für einzeln ausgetauschte Seiten: Hat die Lesung unsichere Wörter, auch
 * etwas kleiner und grösser lesen; es gilt die Lesung mit den wenigsten
 * unsicheren Wörtern. Tesseract findet die Zeilen einer leicht gewölbten
 * Seite je nach Grösse verschieden gut.
 */
async function sorgfaeltigLesen(bild: Pixel, schrift: Schrift): Promise<Lesung> {
  let beste = await seiteLesen(bild, schrift);
  if (beste.unsicher < 3) return beste;
  for (const f of [0.8, 1.2]) {
    const r = await seiteLesen(skalieren(bild, f, true), schrift);
    console.log(`    Grösse ×${f}: ${r.unsicher} unsichere Wörter (vorher ${beste.unsicher})`);
    if (r.unsicher < beste.unsicher || (r.unsicher === beste.unsicher && r.sicherheit > beste.sicherheit)) {
      beste = { ...r, woerter: r.woerter.map((w) => ({ ...w, x0: w.x0 / f, y0: w.y0 / f, x1: w.x1 / f, y1: w.y1 / f })) };
    }
  }
  return beste;
}

interface Bericht {
  titel: string;
  seiten: number;
  ausPdf: number;
  gelesen: number;
  leer: number;
  unsicher: number;
  woerter: number;
  schrift: Schrift | "–";
  megabyte: number;
  sekunden: number;
  fehler?: string;
  /** Seiten, deren Erkennung so unsicher war, dass ihr Text wegblieb. */
  unlesbar?: number;
  /** Abgebrochen, weil schon der Anfang nicht lesbar war (Handschrift, fremde Schrift). */
  hinweis?: string;
  /** Stufe 2: neu gebaut oder Textebene ergänzt. */
  weg?: string;
  /** Stufe 2: Grösse und echte Wörter des neuen PDF, und ob es die Datei ersetzt. */
  neuMegabyte?: number;
  alteWoerter?: number;
  neueWoerter?: number;
  ersetzen?: string;
  /** Modus auftraege: Seiten, die neu fotografiert werden sollten. */
  nachfotografieren?: number;
}

/** Was ein Lauf mit einer Quelle tut; ohne Angabe gilt der MODUS. */
interface Stufe {
  /** Ein neues PDF bauen oder die Textebene ergänzen (Stufe 2). */
  neuBauen: boolean;
  /** Ein Scan vom Handy: Seiten zum Nachfotografieren vormerken. */
  nachts: boolean;
  /** Den vorhandenen Text ersetzen, auch wo er brauchbar aussieht. */
  neuLesen?: boolean;
}

const NUR_SUCHTEXT: Stufe = { neuBauen: false, nachts: false };
/** Ein Buch aus dem Scanner noch einmal ganz lesen, etwa nach einer besseren Texterkennung. */
const NEU_LESEN: Stufe = { neuBauen: true, nachts: true, neuLesen: true };

async function bearbeiten(datei: string, titel: string, schreiben: boolean, epoche?: string | null, nurTextebene = process.env.WEG === "textebene", stufe: Stufe = { neuBauen: NEU_BAUEN, nachts: NACHTS }): Promise<{ bericht: Bericht; texte: string[]; pdf?: Uint8Array; pruefung: { seite: number; grund: Nachfotografieren }[]; unsicher: Set<number>; gelesen: number[] | null }> {
  const anfang = Date.now();
  const ordner = mkdtempSync(join(tmpdir(), "seiten-"));
  const zahl = seitenZahl(datei);
  const texte: string[] = new Array(zahl).fill("");
  const bericht: Bericht = {
    titel, seiten: zahl, ausPdf: 0, gelesen: 0, leer: 0, unsicher: 0, woerter: 0, schrift: "–",
    megabyte: Math.round((readFileSync(datei).length / 1e6) * 10) / 10, sekunden: 0,
  };
  let pdf: Uint8Array | undefined;
  // Nur für Scans aus dem Scanner (Modus auftraege): Seiten zum Nachfotografieren.
  const pruefung: { seite: number; grund: Nachfotografieren }[] = [];
  const unsicher = new Set<number>();
  const zuLesen: number[] = [];
  try {
    // Text, den das PDF schon hat; bei Scans nur als Vergleich.
    const imPdf: string[] = new Array(zahl).fill("");
    for (let i = 1; i <= zahl; i++) {
      const t = pdfText(datei, i);
      const scan = istScan(datei, i);
      if (!scan && textBrauchbar(t)) { texte[i - 1] = lesetext(seitentextAufraeumen(t)); bericht.ausPdf++; }
      else { zuLesen.push(i); if (textBrauchbar(t)) imPdf[i - 1] = lesetext(seitentextAufraeumen(t)); }
      if (process.env.DATEI) console.log(`  S${i}: ${scan ? "Scan" : "kein Scan"}, ${echteWoerter(t)} echte Wörter im PDF`);
    }
    // Neu bauen nur Handyfotos (und nur, wenn jede Seite ein Scan ist);
    // sonst eine Textebene auf die Seiten ohne Text. Von uns gebaute PDFs nie
    // noch einmal – Neubau aus schon komprimierten Bildern verlöre bei jedem
    // Lauf. Nur um eine Textebene ergänzte dürfen erneut ergänzt werden.
    const erzeuger = dokument(datei).erzeuger;
    const ergaenzt = erzeuger.startsWith("DileHi Quellensammlung (Textebene");
    // Im nächtlichen Lauf kommt nur eine Textebene dazu; die Bilder des
    // Scanners bleiben, also darf auch ein von uns gebautes PDF.
    const schonBearbeitet = stufe.neuBauen && !stufe.nachts && erzeuger.startsWith("DileHi Quellensammlung") && !ergaenzt;
    if (schonBearbeitet) bericht.ersetzen = "nein – schon bearbeitet";
    // WEG=textebene: auch Handyfotos nur um eine Textebene ergänzen – für
    // PDFs, deren Neubau grösser würde (die Bilder bleiben, der Text kommt dazu).
    const weg = stufe.neuBauen && !schonBearbeitet
      ? (nurTextebene || ergaenzt || stufe.nachts ? "textebene" : wegFuer(datei, zahl, zuLesen.length === zahl && zahl > 0))
      : null;
    const bauen = weg === "neu";
    // Textebene auf Seiten ohne Text – und auf Seiten, deren alte Erkennung
    // fragwürdig ist; dort gilt hinterher die bessere Lesung (siehe besserAlsAlt).
    const ebene = new Set(weg === "textebene" ? zuLesen.filter((i) => stufe.neuLesen || !imPdf[i - 1] || fragwuerdig(imPdf[i - 1])) : []);
    if (weg) bericht.weg = weg === "neu" ? "neu gebaut" : `Textebene auf ${ebene.size} Seiten`;
    const pdfSeiten: (PdfSeite & { dpi: number })[] = new Array(zahl);
    const textSeiten: TextFuerSeite[] = [];
    const alteWoerter = stufe.neuBauen ? dokument(datei).texte.reduce((n, t) => n + echteWoerter(t), 0) : 0;
    // Stufe 2: Nur lesen, was gebraucht wird – beim Neubau alle Seiten, bei
    // der Textebene nur die Seiten ohne Text. Die übrigen behalten ihren
    // Text (sonst würde der Suchtext dieser Seiten beim Ersetzen leer).
    if (stufe.neuBauen) {
      const noetig = bauen ? zuLesen : zuLesen.filter((i) => ebene.has(i));
      for (const i of zuLesen) if (!noetig.includes(i)) texte[i - 1] = imPdf[i - 1];
      zuLesen.splice(0, zuLesen.length, ...(schonBearbeitet ? [] : noetig));
    }
    if (schreiben && zuLesen.length) {
      // Antiqua oder Fraktur? An der ersten Seite mit Text beide versuchen.
      const wahl: { schrift: Schrift | null; fuerAndere: number; stimmen: Schrift[] } = { schrift: null, fuerAndere: 0, stimmen: [] };
      const parallel = Math.max(1, Math.min(4, cpus().length));
      // Sicherheit der Seiten mit Text: Ist schon der Anfang eines Werks
      // unlesbar (Handschrift, fremde Schrift), lohnt der Rest nicht.
      const sicherheiten: number[] = [];
      let geprueft = false;
      // Hat das PDF schon auf vielen Seiten guten Text, ist es keine
      // Handschrift: Die wenigen Seiten, die noch gelesen werden (Tabellen,
      // Karten, Diagramme), wären eine schiefe Stichprobe für den
      // Zeichensalat-Test.
      const gutImPdf = bericht.ausPdf + imPdf.filter((t) => t && !fragwuerdig(t)).length;
      // Dasselbe gilt für Register: Eine Textebene aus Namen und Zahlen fällt
      // bei textBrauchbar durch, belegt aber gedruckten Text. Der Stempel eines
      // Digitalisats bleibt unter 20 Wörtern je Seite.
      const gedruckt = dokument(datei).texte.filter((t) => echteWoerter(t) >= 20).length >= zahl * 0.5;
      let salatGeprueft = gedruckt || gutImPdf >= zahl * 0.3;
      for (let k = 0; k < zuLesen.length; k += parallel) {
        // Zeichensalat (Handschrift, die die Erkennung mit Zuversicht falsch
        // liest): kaum kleine Wörter, kaum Wiederholungen – siehe textMasse.
        const bisher = zuLesen.slice(0, k).map((i) => texte[i - 1]);
        // Erst entscheiden, wenn ohne wiederkehrende Zeilen (Stempel eines
        // Digitalisats) genug übrig ist – sonst beim nächsten Stapel wieder.
        if (!salatGeprueft && bisher.join(" ").length > 12000 && wortartig(fuerSalatPruefung(bisher)).zahl >= 1500) {
          salatGeprueft = true;
          const sauber = ohneWiederkehrendeZeilen(bisher);
          const gefiltert = fuerSalatPruefung(bisher);
          console.log(`\n  Zeichensalat-Prüfung nach ${k} Seiten: ${JSON.stringify({ ...textMasse(gefiltert), wortartig: wortartig(gefiltert) })}`);
          // Je Seite, zum Nachjustieren: Anteil wortartiger Wörter und Anfang.
          zuLesen.slice(0, k).forEach((i, j) => {
            const w = wortartig([sauber[j]]);
            if (w.zahl) console.log(`    S${i}: ${Math.round(w.anteil * 100)} % von ${w.zahl} | ${sauber[j].replace(/\s+/g, " ").slice(0, 90)}`);
          });
          if (istZeichensalat(bisher)) {
            bericht.hinweis = `nicht lesbar (Handschrift?) – Zeichensalat, nach ${k} Seiten aufgehört`;
            for (const i of zuLesen.slice(0, k)) texte[i - 1] = imPdf[i - 1];
            break;
          }
        }
        // Nur, wenn das ganze Buch gelesen wird: Beim Ergänzen einer Textebene
        // sind die Seiten ohne Text oft Tafeln und Titelblätter – unsicher
        // gelesen, ohne dass das Buch unlesbar wäre. Schlechte Einzelseiten
        // fallen dort ohnehin weg (siehe unten), und der Zeichensalat-Test bleibt.
        if (!geprueft && weg !== "textebene" && sicherheiten.length >= 30) {
          geprueft = true;
          const mitte = [...sicherheiten].sort((a, b) => a - b)[Math.floor(sicherheiten.length / 2)];
          if (mitte < UNLESBAR) {
            bericht.hinweis = `nicht lesbar (Handschrift?) – nach ${k} Seiten aufgehört`;
            // Was bisher gelesen wurde, ist Zeichensalat: weg damit (eine
            // alte Textebene bleibt, wo es eine gab).
            for (const i of zuLesen.slice(0, k)) texte[i - 1] = imPdf[i - 1];
            break;
          }
        }
        const stapel = zuLesen.slice(k, k + parallel).map((i) => {
          const roh = rendern(datei, i, ordner);
          if (ebene.has(i)) {
            const bild = zumLesenGerade(roh);
            // Die ganze Aufbereitung nur für das Urteil „Bildseite“ kostet Zeit:
            // erst, wenn die Seite schlecht gelesen ist.
            let bildseite: boolean | undefined;
            return { i, dpi: roh.dpi, bild, pdfBild: bild, quer: false, zeilen: 0, roh, istBild: () => (bildseite ??= zumLesen(roh).bildseite) };
          }
          const { bild, pdfBild, quer, zeilen, bildseite } = zumLesen(roh);
          return { i, dpi: roh.dpi, bild, pdfBild, quer, zeilen, roh, istBild: () => bildseite };
        });
        await Promise.all(stapel.map(async (seite) => {
          const { i, dpi } = seite;
          let { bild, pdfBild } = seite;
          let r: Lesung;
          if (!wahl.schrift) {
            // Antiqua gegen Fraktur, bei Antiqua die Sprache aus dem Text und
            // dann das passende Modell – entschieden pro Werk per Mehrheit der
            // ersten drei Seiten mit Text, weil eine einzelne (etwa ein gewölbtes
            // Handyfoto) täuschen kann.
            const [a, f] = await Promise.all((["antiqua", "fraktur"] as const).map(async (s) => ({ schrift: s as Schrift, ...(await seiteLesen(bild, s)) })));
            let beste = schriftWaehlen(a, f);
            if (beste.schrift === "antiqua") {
              const sprache = spracheRaten(beste.text);
              const s = (sprache ? ZUR_SPRACHE[sprache] : "antiqua") as Schrift;
              if (s !== "antiqua") beste = { schrift: s, ...(await seiteLesen(bild, s)) };
            }
            r = beste;
            if (r.text.trim().length >= 200 && !wahl.schrift) {
              wahl.stimmen.push(beste.schrift);
              if (wahl.stimmen.length >= 3) wahl.schrift = mehrheit(wahl.stimmen);
            }
          } else {
            r = await seiteLesen(bild, wahl.schrift);
            // Unsicher? Dann die andere deutsche Schrift auch – die erste
            // Seite (oft ein Titelblatt in Antiqua) hat nicht immer recht.
            // Gewinnt die andere dreimal hintereinander, gilt sie fürs Buch.
            const schrift = wahl.schrift;
            const andere = ANDERE[schrift];
            const { sicherheit } = r;
            let andereBesser = false;
            if (andere && sicherheit < SICHER_GELESEN) {
              const zweit = await seiteLesen(bild, andere);
              andereBesser = andereLiestBesser(leseprobe(r), leseprobe(zweit));
              if (andereBesser) r = zweit;
            }
            // Vier Seiten laufen zugleich: Hat eine andere das Buch eben
            // umgestellt, gilt diese Probe noch der alten Schrift.
            if (andere && wahl.schrift === schrift) {
              const { folge, wechseln } = schriftwechselZaehlen(wahl.fuerAndere, { sicherheit, andereBesser, zeichen: r.text.trim().length, bildseite: sicherheit < SICHER_GELESEN && seite.istBild() });
              wahl.fuerAndere = folge;
              if (wechseln) {
                wahl.schrift = andere;
                console.log(`\n  ab S. ${i}: ${andere} statt ${schrift}`);
              }
            }
          }
          if (process.env.DEBUG_BILD) writeFileSync(`${process.env.DEBUG_BILD}-${i}.pgm`, pgm(bild));
          if (process.env.DEBUG_QUER) console.log(`\n  S${i}: quer ${seite.quer}, zeilen ${seite.zeilen.toFixed(1)}, ${echteWoerter(r.text)} Wörter`);
          if (seite.quer) {
            // Um 90° gedreht: Lange Formen (Messer in einer Zeichnung) sehen
            // aus wie Zeilen. Auch ungedreht lesen; das Bessere gilt, bei
            // Gleichstand bleibt die Seite, wie sie war.
            const g = zumLesen(seite.roh, true);
            const rg = await seiteLesen(g.bild, wahl.schrift ?? "antiqua");
            // Tesseract liest gedruckten Quertext auch ungedreht – dann aber
            // Buchstabe für Buchstabe senkrecht. Ungedreht gilt nur, wenn seine
            // Wörter waagrecht liegen.
            if (process.env.DEBUG_QUER) console.log(`  S${i}: ungedreht ${echteWoerter(rg.text)} Wörter, waagrecht ${waagrecht(rg.woerter).toFixed(2)}; gedreht waagrecht ${waagrecht(r.woerter).toFixed(2)}`);
            if (echteWoerter(rg.text) >= echteWoerter(r.text) && waagrecht(rg.woerter) >= 0.6) { r = rg; bild = g.bild; pdfBild = g.pdfBild; }
          }
          const q = await auchQuerLesen(r, bild, wahl.schrift ?? "antiqua", seite.istBild);
          ({ r, bild } = q);
          for (let n = 0; n < q.quer; n += 90) pdfBild = vierteldrehen(pdfBild);
          if (stufe.nachts) {
            const grund = q.tafel ? null : nachfotografieren(r, bild, seite.istBild);
            if (grund) pruefung.push({ seite: i, grund });
            if (grund || r.sicherheit < 70) unsicher.add(i);
          }
          let text = lesetext(seitentextAufraeumen(r.text));
          // Nur Seiten, auf denen die Erkennung überhaupt etwas fand, zählen für
          // die Prüfung. Die Schwelle ist niedrig, weil Handschrift je Seite oft
          // nur kurze Zeilen Salat ergibt; die 30 Seiten verhindern, dass Titelei
          // und Leerseiten am Anfang eines Bandes den Mittelwert bestimmen.
          if (r.text.trim().length >= 40) sicherheiten.push(r.sicherheit);
          // Sehr unsicher und kaum echte Wörter: kein Text (sonst Zeichenmüll in der Suche).
          if (r.sicherheit < UNLESBAR && echteWoerter(text) < 30) { text = ""; bericht.unlesbar = (bericht.unlesbar ?? 0) + 1; }
          // Kein Text, sondern Muster (marmoriertes Vorsatzpapier, Einband):
          // Hunderte „Zeichen“, kaum etwas Wortartiges.
          else if (fuerSalatPruefung([text]).length === 0) { text = ""; bericht.unlesbar = (bericht.unlesbar ?? 0) + 1; }
          // War die alte Textebene besser, bleibt sie.
          if (imPdf[i - 1] && !(stufe.neuLesen && text) && !besserAlsAlt(text, imPdf[i - 1], MODUS === "text" && NEU)) { text = imPdf[i - 1]; bericht.ausPdf++; }
          else bericht.gelesen++;
          texte[i - 1] = text;
          if (text.split(/\s+/).filter(Boolean).length < 5) bericht.leer++;
          else if (r.sicherheit < 70) bericht.unsicher++;
          if (bauen) pdfSeiten[i - 1] = fuersPdf(r.kopf ? vierteldrehen(vierteldrehen(pdfBild)) : pdfBild, r.woerter, dpi, scanPpi(datei, i));
          if (ebene.has(i) && text && text !== imPdf[i - 1]) textSeiten.push({ seite: i, woerter: r.woerter, bildBreite: bild.breite, bildHoehe: bild.hoehe, kopf: r.kopf, quer: q.quer || undefined });
        }));
        process.stdout.write(`  ${Math.min(k + parallel, zuLesen.length)}/${zuLesen.length} Seiten gelesen\r`);
      }
      // Am Ende noch einmal über alles Gelesene, falls es unterwegs nie genug
      // für eine Entscheidung war (etwa wenn vorne nur Stempel stehen).
      if (!salatGeprueft && !bericht.hinweis) {
        const gelesen = zuLesen.map((i) => texte[i - 1]);
        const sauber = fuerSalatPruefung(gelesen);
        console.log(`\n  Zeichensalat-Prüfung am Ende: ${JSON.stringify({ ...textMasse(sauber), wortartig: wortartig(sauber) })}`);
        if (wortartig(sauber).zahl >= 1500 && istZeichensalat(gelesen)) {
          bericht.hinweis = "nicht lesbar (Handschrift?) – Zeichensalat, erst am Ende erkannt";
          for (const i of zuLesen) texte[i - 1] = imPdf[i - 1];
        }
      }
      const blattRichten = bericht.hinweis ? null : blattangabenRichten(texte);
      if (blattRichten) {
        for (const i of zuLesen) texte[i - 1] = blattRichten(texte[i - 1] ?? "");
        for (const s of textSeiten) woerterRichten(s.woerter, blattRichten);
        // Beim Ergänzen einer Textebene ist pdfSeiten leer.
        for (const s of pdfSeiten) if (s?.woerter) woerterRichten(s.woerter, blattRichten);
      }
      if (!wahl.schrift && wahl.stimmen.length) wahl.schrift = mehrheit(wahl.stimmen);
      bericht.schrift = wahl.schrift ?? "antiqua";
      if (weg && bericht.hinweis) bericht.ersetzen = "nein – nicht lesbar";
      if (weg === "textebene" && !bericht.hinweis) {
        if (!textSeiten.length) bericht.ersetzen = "nein – hat schon Text";
        else {
          const r = await textEbeneEinfuegen(new Uint8Array(readFileSync(datei)), textSeiten, new Uint8Array(readFileSync(join(OCR, "NotoSans-Regular.ttf"))), angabenFuer(datei, titel, epoche, texte, wahl.schrift ?? undefined));
          pdf = r.bytes;
          bericht.weg = `Textebene auf ${r.gesetzt} Seiten${r.entfernt ? `, alte auf ${r.entfernt} ersetzt` : ""}${r.gedreht ? ` (davon ${r.gedreht} gedreht)` : ""}${r.umgedreht ? `, ${r.umgedreht} umgedreht` : ""}`;
          bericht.neuMegabyte = Math.round((pdf.length / 1e6) * 10) / 10;
          bericht.alteWoerter = alteWoerter;
          const neu = join(ordner, "neu.pdf");
          writeFileSync(neu, pdf);
          bericht.neueWoerter = echteWoerter(lauf("pdftotext", ["-enc", "UTF-8", neu, "-"]).toString());
          // Besser: mehr echter Text, und höchstens wenig grösser (die Schrift, der Text).
          const groesser = bericht.neuMegabyte > bericht.megabyte * 1.15 + 2;
          // Ersetzte alte Ebenen sind ein Gewinn, auch wenn ihr Müll „Wörter“ zählte.
          const gewinn = bericht.neueWoerter > alteWoerter * 1.02 || r.entfernt > 0 || r.umgedreht > 0;
          bericht.ersetzen = !gewinn ? "nein – kein Gewinn an Text" : groesser ? "nein – grösser" : "ja";
        }
      }
      if (bauen && !bericht.hinweis) {
        const dpis = pdfSeiten.map((x) => x.dpi).sort((a, b) => a - b);
        pdf = await pdfBauen(pdfSeiten, {
          ...angabenFuer(datei, titel, epoche, texte, wahl.schrift ?? undefined),
          schrift: new Uint8Array(readFileSync(join(OCR, "NotoSans-Regular.ttf"))),
          dpi: dpis[Math.floor(dpis.length / 2)],
        });
        bericht.neuMegabyte = Math.round((pdf.length / 1e6) * 10) / 10;
        bericht.alteWoerter = alteWoerter;
        const neu = join(ordner, "neu.pdf");
        writeFileSync(neu, pdf);
        bericht.neueWoerter = echteWoerter(lauf("pdftotext", ["-enc", "UTF-8", neu, "-"]).toString());
        // Besser: mindestens so viel echter Text (2 % Spielraum) und höchstens
        // das 1,5-Fache plus 2 MB. Sonst versucht der Aufrufer die Textebene
        // (Bilder bleiben).
        const besser = bericht.neueWoerter >= bericht.alteWoerter * 0.98 && bericht.neuMegabyte <= bericht.megabyte * 1.5 + 2;
        bericht.ersetzen = besser ? "ja" : bericht.neueWoerter < bericht.alteWoerter * 0.98 ? "nein – weniger Text" : "nein – grösser";
      }
    } else {
      bericht.gelesen = 0;
    }
  } catch (err) {
    bericht.fehler = err instanceof Error ? err.message : String(err);
  } finally {
    rmSync(ordner, { recursive: true, force: true });
    dokumente.delete(datei);
  }
  bericht.woerter = texte.reduce((n, t) => n + t.split(/\s+/).filter(Boolean).length, 0);
  bericht.sekunden = Math.round((Date.now() - anfang) / 1000);
  if (!schreiben) bericht.gelesen = 0;
  bericht.nachfotografieren = bericht.hinweis ? 0 : pruefung.length;
  // Nicht lesbar (Handschrift): Dann sagt die Lesbarkeit nichts über die Schärfe.
  return { bericht, texte, pdf, pruefung: bericht.hinweis ? [] : pruefung.sort((a, b) => a.seite - b.seite), unsicher, gelesen: zuLesen.length < zahl ? zuLesen : null };
}

/** Der Text als Markdown neben das PDF – für die Auswertung, auch mit KI-Werkzeugen. */
async function markdownAblegen(q: Quelle, datei: string, texte: string[], unsicher: Set<number>): Promise<void> {
  const a = angabenFuer(datei, q.title, q.epoch, texte);
  const md = markdownBauen({
    titel: a.titel, autor: a.autor, zaehlung: a.zaehlung,
    datum: new Date().toISOString().slice(0, 10),
    seiten: texte.map((text, i) => ({ text, unsicher: unsicher.has(i + 1) })),
  });
  const ziel = await werkstatt<Hochladeauftrag>("neben-sitzung", { sourceId: q.id, endung: "md" });
  await hochladen(ziel, new TextEncoder().encode(md));
}

/** Kopf `Authorization` für eine Adresse bei Microsoft; fehlt, wenn sie ohne gilt – dann lehnt Microsoft ihn ab. */
const mitAnmeldung = (anmeldung?: string): Record<string, string> => (anmeldung ? { Authorization: anmeldung } : {});

interface Hochladeauftrag {
  uploadUrl: string;
  anmeldung?: string;
}

interface Abholauftrag {
  url: string;
  anmeldung?: string;
}

const abholen = ({ url, anmeldung }: Abholauftrag) => fetch(url, { headers: mitAnmeldung(anmeldung) });

/**
 * Hochladen in Stücken von 10 MiB (wie im Browser).
 *
 * @returns Die Datei in SharePoint, wie Graph sie nach dem letzten Stück meldet.
 */
async function hochladen({ uploadUrl, anmeldung }: Hochladeauftrag, bytes: Uint8Array): Promise<{ id: string; name: string }> {
  const STUECK = 320 * 1024 * 32;
  for (let start = 0; start < bytes.length; start += STUECK) {
    const ende = Math.min(start + STUECK, bytes.length) - 1;
    const r = await fetch(uploadUrl, {
      method: "PUT",
      headers: { ...mitAnmeldung(anmeldung), "Content-Range": `bytes ${start}-${ende}/${bytes.length}` },
      body: bytes.subarray(start, ende + 1),
    });
    if (r.status === 200 || r.status === 201) return await r.json() as { id: string; name: string };
    if (r.status !== 202) throw new Error(`Hochladen: ${r.status} ${await r.text()}`);
  }
  throw new Error("Hochladen: Die letzte Antwort fehlte.");
}

/** Eine Datei holen, bei einem Aussetzer bis zu dreimal. */
async function laden(auftrag: Abholauftrag): Promise<Uint8Array> {
  for (let versuch = 1; ; versuch++) {
    try {
      const r = await abholen(auftrag);
      if (r.ok) return new Uint8Array(await r.arrayBuffer());
      if (r.status < 500 || versuch >= 3) throw new Error(`Herunterladen: ${r.status}`);
    } catch (err) {
      if (versuch >= 3) throw err;
    }
    await new Promise((ok) => setTimeout(ok, 2000 * versuch));
  }
}

/** Eine fertige Seite vom Gerät fürs PDF: wie im Browser höchstens 2400 Punkte lang, JPEG-Qualität 75. */
function geraeteseiteFuersPdf(bytes: Uint8Array, breite: number, hoehe: number): PdfSeite {
  const f = PDF_MAX / Math.max(breite, hoehe);
  if (f >= 1) return { jpeg: bytes, breite, hoehe };
  const roh = jpeg.decode(bytes, { useTArray: true, maxMemoryUsageInMB: 1024 });
  const klein = skalieren({ breite: roh.width, hoehe: roh.height, daten: new Uint8ClampedArray(roh.data.buffer, roh.data.byteOffset, roh.data.byteLength) }, f);
  const neu = jpeg.encode({ data: Buffer.from(klein.daten.buffer, klein.daten.byteOffset, klein.daten.byteLength), width: klein.breite, height: klein.hoehe }, 75).data;
  return { jpeg: new Uint8Array(neu), breite: klein.breite, hoehe: klein.hoehe };
}

/**
 * Gescannte Bücher fertigstellen, deren PDF das Gerät dem Server
 * aufgetragen hat (Modus auftraege). Ein Handy schafft das PDF eines
 * dicken Buches nicht im Speicher; die Seiten liegen aber schon in der
 * Sicherung (Scanner/<projekt>). In der Reihenfolge der Sitzung wird daraus
 * das PDF – ohne Text, den liest derselbe Lauf gleich danach wie bei jedem
 * Scan vom Gerät. Danach folgt der Server dem Ziel des Scans und löscht die
 * Sicherung. Scheitert etwas, steht der Grund am Buch, und das Gerät kann
 * es noch einmal abgeben.
 */
async function buecherFertigstellen(): Promise<void> {
  const { buecher } = await werkstatt<{ buecher: { id: string; titel: string; pdf: string | null }[] }>("buecher");
  for (const b of buecher) {
    console.log(`\nBuch fertigstellen: ${b.titel || b.id}`);
    try {
      const { dateien } = await werkstatt<{ dateien: (Abholauftrag & { name: string })[] }>("buch-dateien", { projekt: b.id });
      const adressen = new Map(dateien.map((d) => [d.name, d]));
      const stand = adressen.get("sitzung.json");
      if (!stand) throw new Error("Der Stand des Buches fehlt in der Sicherung.");
      const sitzung = JSON.parse(new TextDecoder().decode(await laden(stand))) as Sitzung;
      const weiche = sitzung.weiche;
      if (!weiche || weiche.art === "ersetzen") throw new Error("Es ist nicht festgelegt, wohin der Scan gehört.");
      const angaben = sitzung.angaben ?? {};
      const titel = buchTitel(weiche, angaben);
      if (!titel) throw new Error("Der Titel fehlt. Trag ihn unter „Angaben fürs PDF“ ein und gib das Buch noch einmal ab.");
      if (!b.pdf) {
        const seiten = seitenInReihenfolge(sitzung);
        if (!seiten.length) throw new Error("Das Buch hat keine Seiten.");
        const pdfSeiten: PdfSeite[] = [];
        for (const [i, s] of seiten.entries()) {
          const bild = adressen.get(`${s.bildId}.jpg`);
          if (!bild) {
            throw new Error(`Seite ${i + 1} fehlt in der Sicherung. Gib das Buch auf dem Gerät noch einmal ab, auf dem diese Seite fotografiert wurde.`);
          }
          pdfSeiten.push(geraeteseiteFuersPdf(await laden(bild), s.breite, s.hoehe));
          if ((i + 1) % 100 === 0) console.log(`  ${i + 1} von ${seiten.length} Seiten geholt`);
        }
        const pdf = await pdfBauen(pdfSeiten, pdfAngaben(weiche, angaben, titel));
        console.log(`  PDF: ${seiten.length} Seiten, ${Math.round(pdf.length / 1e5) / 10} MB`);
        const ziel = await werkstatt<Hochladeauftrag>("buch-hochladen", {
          projekt: b.id, name: dateiname(titel), eingang: weiche.art === "eingang", epoch: "epoch" in weiche ? weiche.epoch : "",
        });
        const item = await hochladen(ziel, pdf);
        await werkstatt("buch-hochgeladen", { projekt: b.id, driveItemId: item.id });
      }
      const { sourceId } = await werkstatt<{ sourceId: string | null }>("buch-fertig", { projekt: b.id, weiche, titel });
      console.log(`  fertig${sourceId ? ` – Quelle ${sourceId}` : " – im Posteingang"}`);
    } catch (err) {
      const fehler = err instanceof Error ? err.message : String(err);
      console.log(`  Fehler: ${fehler}`);
      await werkstatt("buch-fehler", { projekt: b.id, fehler }).catch(() => undefined);
    }
  }
}

/**
 * Neu fotografierte Seiten in ein vorhandenes PDF einsetzen (MODUS
 * austauschen / austauschen-probe). Die neuen Seiten kommen als PDF aus dem
 * Posteingang (ein kleiner Scan mit der App, EINGANG = Name oder Kennung;
 * leer = das neueste PDF dort), in der Reihenfolge von SEITEN (PDF-Seiten
 * des Buches, etwa „26,38,72“). Jede wird aufbereitet, gelesen und in der
 * Seitengrösse der alten Seite eingesetzt; alles andere am PDF bleibt
 * (übrige Seiten, Seitenbeschriftung, Angaben). Der Text der Seiten kommt
 * in die Suche.
 */
async function austauschen(
  q: Quelle,
  ordner: string,
  nummern = (process.env.SEITEN ?? "").split(/[\s,;]+/).filter(Boolean).map(Number),
  suche = (process.env.EINGANG ?? "").trim(),
): Promise<void> {
  if (!nummern.length || nummern.some((n) => !Number.isInteger(n) || n < 1)) throw new Error(`Keine Liste von Seitenzahlen: „${nummern.join(", ")}“`);
  const { dateien } = await werkstatt<{ dateien: { id: string; name: string; size: number | null; zeit: string | null }[] }>("eingang");
  console.log(`Posteingang: ${dateien.map((d) => `${d.name} (${d.zeit})`).join(" | ") || "leer"}`);
  const neu = suche ? dateien.find((d) => d.id === suche || d.name === suche) ?? dateien.find((d) => d.name.includes(suche)) : dateien[0];
  if (!neu) throw new Error(suche ? `Im Posteingang gibt es kein PDF „${suche}“.` : "Im Posteingang liegt kein PDF.");
  console.log(`Neue Seiten aus: ${neu.name}`);

  const laden = async (auftrag: Abholauftrag, datei: string) => {
    const r = await abholen(auftrag);
    if (!r.ok || !r.body) throw new Error(`Herunterladen: ${r.status}`);
    await pipeline(Readable.fromWeb(r.body as never), createWriteStream(datei));
  };
  const altDatei = join(ordner, "alt.pdf"), neuDatei = join(ordner, "neu.pdf");
  await laden(await werkstatt<Abholauftrag>("download", { sourceId: q.id }), altDatei);
  await laden(await werkstatt<Abholauftrag>("eingang-download", { itemId: neu.id }), neuDatei);
  const zahl = seitenZahl(neuDatei);
  if (zahl !== nummern.length) throw new Error(`Fotografiert sind ${zahl} Seiten, ersetzt werden sollten ${nummern.length} (${nummern.join(", ")}).`);
  const alt = await PDFDocument.load(readFileSync(altDatei), { updateMetadata: false });
  const zuViel = nummern.filter((n) => n > alt.getPageCount());
  if (zuViel.length) throw new Error(`Das PDF hat nur ${alt.getPageCount()} Seiten, ${zuViel.length > 1 ? "die Seiten" : "Seite"} ${zuViel.join(", ")} gibt es nicht.`);

  const schrift = new Uint8Array(readFileSync(join(OCR, "NotoSans-Regular.ttf")));
  const texte: Record<string, string> = {};
  const pruefung: { seite: number; grund: Nachfotografieren }[] = [];
  let buchSchrift: Schrift | undefined;
  for (const [k, n] of nummern.entries()) {
    const roh = rendern(neuDatei, k + 1, ordner, true);
    // Die App hat die Seite schon gedreht und zugeschnitten: nicht noch einmal vierteln.
    const z = zumLesen(roh, true);
    let r: Lesung;
    if (!buchSchrift) {
      const [a, f] = await Promise.all((["antiqua", "fraktur"] as const).map(async (s) => ({ schrift: s as Schrift, ...(await seiteLesen(z.bild, s)) })));
      let beste = schriftWaehlen(a, f);
      if (beste.schrift === "antiqua") {
        const sprache = spracheRaten(beste.text);
        const s = (sprache ? ZUR_SPRACHE[sprache] : "antiqua") as Schrift;
        if (s !== "antiqua") beste = { schrift: s, ...(await seiteLesen(z.bild, s)) };
      }
      r = await sorgfaeltigLesen(z.bild, beste.schrift);
      if (beste.text.trim().length >= 200) buchSchrift = beste.schrift;
    } else r = await sorgfaeltigLesen(z.bild, buchSchrift);
    // Die ausgetauschte Seite behält ihre Lage im Buch: Zu einer quer
    // gedruckten Tabelle kommt der Text nur in die Suche.
    const lage = await auchQuerLesen(r, z.bild, buchSchrift ?? "antiqua", () => z.bildseite);
    r = lage.r;
    const { dpi: _dpi, ...seite } = fuersPdf(r.kopf ? vierteldrehen(vierteldrehen(z.pdfBild)) : z.pdfBild, lage.quer ? [] : r.woerter, roh.dpi, scanPpi(neuDatei, k + 1));
    const groesse = alt.getPage(n - 1).getSize();
    const einzel = await PDFDocument.load(await pdfBauen([seite], { titel: q.title, schrift, format: { breite: groesse.width, hoehe: groesse.height } }));
    const [kopie] = await alt.copyPages(einzel, [0]);
    alt.removePage(n - 1);
    alt.insertPage(n - 1, kopie);
    texte[String(n)] = lesetext(seitentextAufraeumen(r.text));
    const grund = lage.tafel ? null : nachfotografieren(r, lage.bild, () => z.bildseite);
    if (grund) pruefung.push({ seite: n, grund });
    console.log(`  Seite ${n}: ${echteWoerter(r.text)} Wörter (Sicherheit ${Math.round(r.sicherheit)}), gelesen ${z.bild.breite}×${z.bild.hoehe} bei ${roh.dpi} dpi, Schrift ${buchSchrift ?? "?"}`);
    if (process.env.DEBUG_BILD) {
      mkdirSync("neu", { recursive: true });
      writeFileSync(join("neu", `ocr-${n}.pgm`), pgm(z.bild));
      writeFileSync(join("neu", `ocr-${n}.txt`), r.text);
    }
  }
  // Die Bilder der herausgenommenen Seiten nicht mitschleppen.
  verwaisteEntfernen(alt);
  const bytes = await alt.save();
  console.log(`  ${Math.round((readFileSync(altDatei).length / 1e6) * 10) / 10} MB → ${Math.round((bytes.length / 1e6) * 10) / 10} MB`);
  if (MODUS === "austauschen-probe") {
    mkdirSync("neu", { recursive: true });
    writeFileSync(join("neu", `${q.title.replace(/[^\p{L}\p{N} ._-]/gu, "_").slice(0, 80)}.pdf`), bytes);
    return;
  }
  const ziel = await werkstatt<Hochladeauftrag>("ersetzen-sitzung", { sourceId: q.id });
  await hochladen(ziel, bytes);
  await werkstatt("ersetzt", { sourceId: q.id });
  await werkstatt("seiten-text", { sourceId: q.id, seiten: texte });
  await werkstatt("pruefung", { sourceId: q.id, nur: nummern, seiten: pruefung });
  console.log(`  ersetzt; Seiten ${nummern.join(", ")} ausgetauscht. Das PDF im Posteingang („${neu.name}“) kann gelöscht werden.`);
}

/**
 * Aufträge „Seiten ersetzen“ aus der App abarbeiten (Modus auftraege). Ein
 * gescheiterter Auftrag bekommt seinen Grund und wird nicht wiederholt: Die
 * App zeigt ihn an der Quelle, und wer bestellt hat, fotografiert neu.
 */
async function seitenAuftraegeAbarbeiten(quellen: Quelle[]): Promise<void> {
  const { auftraege } = await werkstatt<{ auftraege: { id: string; sourceId: string; seiten: number[]; eingang: string }[] }>("seiten-auftraege");
  for (const a of auftraege) {
    const q = quellen.find((x) => x.id === a.sourceId);
    const ordner = mkdtempSync(join(tmpdir(), "quellen-"));
    try {
      if (!q) throw new Error("Die Quelle hat keine Datei in SharePoint.");
      console.log(`${q.title}: Seiten ${a.seiten.join(", ")} ersetzen`);
      await austauschen(q, ordner, a.seiten, a.eingang);
      await werkstatt("seiten-erledigt", { auftragId: a.id });
    } catch (err) {
      const grund = err instanceof Error ? err.message : String(err);
      console.log(`  Fehler: ${grund}`);
      await werkstatt("seiten-fehler", { auftragId: a.id, fehler: grund }).catch(() => undefined);
    } finally {
      rmSync(ordner, { recursive: true, force: true });
    }
  }
}

function berichtSchreiben(zeilen: Bericht[], zuLesen: Map<string, number>) {
  if (NEU_BAUEN) {
    const md = `## Quellen nachbearbeiten (${MODUS})\n\n| Quelle | Seiten | Weg | MB vorher | MB neu | Wörter vorher | Wörter neu | unsicher | Ersetzen |\n|---|---:|---|---:|---:|---:|---:|---:|---|\n${zeilen.map((b) =>
      `| ${b.titel} | ${b.seiten} | ${b.weg ?? "–"} | ${b.megabyte} | ${b.neuMegabyte ?? "–"} | ${b.alteWoerter ?? "–"} | ${b.neueWoerter ?? "–"} | ${b.unsicher} | ${b.ersetzen ?? "–"}${b.fehler ? ` ⚠ ${b.fehler}` : ""} |`).join("\n")}\n`;
    console.log("\n" + md);
    if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, md);
    writeFileSync("bericht.json", JSON.stringify(zeilen, null, 2));
    return;
  }
  const kopf = MODUS === "pruefen"
    ? "| Quelle | Seiten | mit Text im PDF | zu lesen | MB |\n|---|---:|---:|---:|---:|"
    : "| Quelle | Seiten | Text aus PDF | gelesen | leer | unsicher | Wörter | Schrift | MB | Dauer |\n|---|---:|---:|---:|---:|---:|---:|---|---:|---:|";
  const reihen = zeilen.map((b) => MODUS === "pruefen"
    ? `| ${b.titel} | ${b.seiten} | ${b.ausPdf} | ${zuLesen.get(b.titel) ?? 0} | ${b.megabyte} |${b.fehler ? ` ⚠ ${b.fehler}` : ""}`
    : `| ${b.titel} | ${b.seiten} | ${b.ausPdf} | ${b.gelesen} | ${b.leer} | ${b.unsicher} | ${b.woerter} | ${b.schrift} | ${b.megabyte} | ${Math.round(b.sekunden / 60)} min |${b.hinweis ? ` ${b.hinweis}` : ""}${b.unlesbar ? ` ${b.unlesbar} Seiten unlesbar` : ""}${b.fehler ? ` ⚠ ${b.fehler}` : ""}`);
  const summe = zeilen.reduce((n, b) => n + b.woerter, 0);
  const md = `## Quellen nachbearbeiten (${MODUS})\n\n${kopf}\n${reihen.join("\n")}\n\n${zeilen.length} Quellen, ${summe} Wörter.\n`;
  console.log("\n" + md);
  if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, md);
  writeFileSync("bericht.json", JSON.stringify(zeilen, null, 2));
}

/** Masse und Farben aus dem Kopf eines JPEGs; `null`, wenn es keins ist. */
function jpegKopf(j: Buffer): KleinesBild | null {
  if (j.length < 4 || j.readUInt16BE(0) !== 0xffd8) return null;
  for (let i = 2; i < j.length - 9 && j[i] === 0xff; i += 2 + j.readUInt16BE(i + 2)) {
    if (j[i + 1] < 0xc0 || j[i + 1] > 0xc3) continue;
    const farben = j[i + 9];
    return farben === 1 || farben === 3 ? { jpeg: new Uint8Array(j), hoehe: j.readUInt16BE(i + 5), breite: j.readUInt16BE(i + 7), farben } : null;
  }
  return null;
}

/** Ein Bild mit ImageMagick verkleinern: rund zehnmal so schnell wie jpeg-js, und es liest auch JPEG 2000. */
const mitImageMagick: Verkleinern = (bild, kante) => new Promise((fertig) => {
  const p = spawn("convert", [
    // Schon beim Entpacken grob verkleinern spart bei grossen Scans die meiste Zeit.
    ...(bild.art === "jpeg" ? ["-define", `jpeg:size=${2 * kante}x${2 * kante}`] : []),
    `${bild.art === "jpeg" ? "jpeg" : "jp2"}:-`,
    "-resize", `${kante}x${kante}>`, "-strip",
    // Eine farblose Seite schriebe convert sonst grau, das PDF erwartet aber drei Farbwerte.
    ...(bild.farben === 3 ? ["-type", "TrueColor"] : bild.farben === 1 ? ["-type", "Grayscale"] : []),
    "-sampling-factor", "4:2:0", "-interlace", "none", "-quality", "60", "jpeg:-",
  ], { stdio: ["pipe", "pipe", "ignore"] });
  const teile: Buffer[] = [];
  p.stdout.on("data", (d: Buffer) => teile.push(d));
  p.stdin.on("error", () => undefined);
  p.on("error", () => fertig(null));
  p.on("close", (code) => fertig(code === 0 ? jpegKopf(Buffer.concat(teile)) : null));
  p.stdin.end(bild.daten);
});

/** Eine Lesefassung bauen und prüfen, dass kein Text und keine Seite fehlt. */
async function lesefassungAus(datei: string): Promise<{ bytes: Uint8Array | null; zeile: string }> {
  const original = readFileSync(datei);
  const { bytes, lohnt, bilder } = await lesefassungBauen(original, mitImageMagick, cpus().length);
  const mb = (n: number) => Math.round(n / 1e5) / 10;
  const zeile = `${mb(original.length)} → ${mb(bytes.length)} MB, Bilder ${Object.entries(bilder).map(([art, z]) => `${art} ${z.klein}/${z.alle}`).join(", ")}`;
  if (!lohnt) return { bytes: null, zeile: `${zeile} – lohnt sich nicht` };
  const neu = `${datei}.klein.pdf`;
  writeFileSync(neu, bytes);
  try {
    if (seitenZahl(neu) !== seitenZahl(datei)) throw new Error("Die Lesefassung hat nicht gleich viele Seiten.");
    const text = (d: string) => lauf("pdftotext", ["-enc", "UTF-8", d, "-"]).toString();
    if (text(neu) !== text(datei)) throw new Error("Der Text der Lesefassung weicht ab.");
  } finally {
    rmSync(neu, { force: true });
  }
  return { bytes, zeile };
}

/** Was gleich noch gelesen wird, ändert sich dabei – dann erst danach. */
/** Mit NEU ausdrücklich genannte Quellen liest MODUS=auftraege noch einmal ganz. */
const nochEinmalLesen = (q: Quelle) => NACHTS && NEU && WAHL.includes(q.id);

const brauchtLesefassung = (q: Quelle) => q.lesefassungFehlt === true && !q.nachts;

/** Grossen Büchern eine kleinere Fassung fürs Handy danebenlegen. */
/** Dasselbe Buch in Teilen danebenlegen, für Programme, die nur kleine Dateien öffnen. */
async function teileAblegen(q: Quelle, bytes: Uint8Array): Promise<void> {
  const teile = await inTeile(bytes);
  await werkstatt("teile-ordner", { sourceId: q.id });
  for (const { von, bis, bytes: teil } of teile) {
    const ziel = await werkstatt<Hochladeauftrag>("teil-sitzung", { sourceId: q.id, von, bis });
    await hochladen(ziel, teil);
  }
  await werkstatt("teile-fertig", { sourceId: q.id, vonGroesse: q.file_size });
  console.log(`  ${teile.length} Teile, der grösste ${(Math.max(...teile.map((t) => t.bytes.length)) / 1e6).toFixed(1)} MB`);
}

async function lesefassungenBauen(offen: Quelle[]): Promise<void> {
  const ordner = mkdtempSync(join(tmpdir(), "lesefassung-"));
  for (const [n, q] of offen.entries()) {
    console.log(`\n[Lesefassung ${n + 1}/${offen.length}] ${q.title}`);
    const datei = join(ordner, `${q.id}.pdf`);
    try {
      const r = await abholen(await werkstatt<Abholauftrag>("download", { sourceId: q.id }));
      if (!r.ok || !r.body) throw new Error(`Herunterladen: ${r.status}`);
      await pipeline(Readable.fromWeb(r.body as never), createWriteStream(datei));
      const { bytes, zeile } = await lesefassungAus(datei);
      let itemId: string | undefined;
      if (bytes) {
        const ziel = await werkstatt<Hochladeauftrag>("lesefassung-sitzung", { sourceId: q.id });
        itemId = (await hochladen(ziel, bytes)).id;
      }
      await werkstatt("lesefassung-fertig", { sourceId: q.id, itemId, vonGroesse: q.file_size });
      console.log(`  ${zeile}`);
      // Ein Fehler hier darf die eben gespeicherte Lesefassung nicht entwerten.
      await teileAblegen(q, bytes ?? readFileSync(datei)).catch((err) => console.log(`  ⚠ Teile: ${err instanceof Error ? err.message : String(err)}`));
    } catch (err) {
      const fehler = err instanceof Error ? err.message : String(err);
      console.log(`  ⚠ ${fehler}`);
      await werkstatt("lesefassung-fertig", { sourceId: q.id, fehler }).catch(() => undefined);
    } finally {
      rmSync(datei, { force: true });
    }
  }
  rmSync(ordner, { recursive: true, force: true });
}

async function main() {
  if (process.env.DATEI && MODUS === "lesefassungen") {
    const { bytes, zeile } = await lesefassungAus(process.env.DATEI);
    console.log(zeile);
    if (bytes && process.env.NEU_PDF) writeFileSync(process.env.NEU_PDF, bytes);
    return;
  }
  if (process.env.DATEI) {
    const name = basename(process.env.DATEI);
    const ohnePdf = istBilddatei(name) || istWordDatei(name);
    const { bericht, texte, pdf = undefined } = ohnePdf ? { ...await ohnePdfLesen(process.env.DATEI, { title: name, file_name: name, epoch: process.env.EPOCHE }), pdf: undefined } : await bearbeiten(process.env.DATEI, basename(process.env.DATEI).replace(/\.pdf$/i, ""), MODUS !== "pruefen", process.env.EPOCHE, undefined, NACHTS && NEU ? NEU_LESEN : undefined);
    console.log(JSON.stringify(bericht, null, 2));
    if (pdf && process.env.NEU_PDF) writeFileSync(process.env.NEU_PDF, pdf);
    if (process.env.AUSGABE) writeFileSync(process.env.AUSGABE, texte.map((t, i) => `--- Seite ${i + 1} ---\n${t}`).join("\n\n"));
    await Promise.all([...planer.values()].map(async (p) => (await p).terminate()));
    return;
  }
  if (!process.env.FUNCTIONS_URL || !process.env.QUELLEN_TOKEN) throw new Error("FUNCTIONS_URL und QUELLEN_TOKEN fehlen.");
  // Vor der Liste der Quellen: Ein fertiggestelltes Buch ist danach eine
  // Quelle mit Auftrag „Text lesen“ und wird in diesem Lauf gleich gelesen.
  if (NACHTS) await buecherFertigstellen();
  const { quellen } = await werkstatt<{ quellen: Quelle[] }>("liste");
  let auswahl = quellen.filter((q) => (q.mime_type ?? "").includes("pdf") || /\.pdf$/i.test(q.file_name ?? "") || (MODUS === "doppelt" && WAHL.includes(q.id))
    || (MODUS === "text" && WAHL.includes(q.id) && (istBilddatei(q.file_name) || istWordDatei(q.file_name))));
  if (WAHL.length) auswahl = auswahl.filter((q) => WAHL.includes(q.id));
  if (AUSSER.length) auswahl = auswahl.filter((q) => !AUSSER.includes(q.id));
  // Wenige Seiten mit Text: wahrscheinlich ein abgebrochener Lauf – noch einmal.
  if (!NEU && MODUS === "text") auswahl = auswahl.filter((q) => q.textSeiten < 20);
  if (NACHTS) {
    // Erst die kleinen Aufträge: Wer eine Seite neu fotografiert hat, wartet darauf.
    await seitenAuftraegeAbarbeiten(quellen);
    auswahl = auswahl.filter((q) => q.nachts || nochEinmalLesen(q));
  }
  if (MODUS === "lesefassungen") auswahl = auswahl.filter((q) => brauchtLesefassung(q) || (NEU && WAHL.includes(q.id)));
  if (GRENZE > 0) auswahl = auswahl.slice(0, GRENZE);
  console.log(`${auswahl.length} von ${quellen.length} Quellen werden bearbeitet (${MODUS}).`);

  if (MODUS === "lesefassungen") {
    await lesefassungenBauen(auswahl);
    return;
  }

  if (MODUS === "angaben") {
    // Titel, Autor, Jahr und Seitenbeschriftung ins PDF schreiben, ohne die
    // Seiten anzufassen. ANGABEN: „titel=…; autor=…; jahr=…; thema=…;
    // zaehlung=auto“ (oder „zaehlung=5:1“: PDF-Seite 5 ist Seite 1).
    if (auswahl.length !== 1) throw new Error("angaben braucht genau eine Quelle (QUELLEN).");
    const q = auswahl[0];
    const a: Record<string, string> = {};
    for (const teil of (process.env.ANGABEN ?? "").split(";")) {
      const i = teil.indexOf("=");
      if (i > 0) a[teil.slice(0, i).trim().toLowerCase()] = teil.slice(i + 1).trim();
    }
    const ordner = mkdtempSync(join(tmpdir(), "quellen-"));
    const datei = join(ordner, "alt.pdf");
    const r = await abholen(await werkstatt<Abholauftrag>("download", { sourceId: q.id }));
    await pipeline(Readable.fromWeb(r.body as never), createWriteStream(datei));
    const zahl = seitenZahl(datei);
    const texte = Array.from({ length: zahl }, (_, i) => pdfText(datei, i + 1));
    let bereiche: Bereich[] | undefined;
    const z = a.zaehlung ?? "auto";
    const m = /^(\d+):(\d+)$/.exec(z);
    if (m) bereiche = [...(+m[1] > 1 ? [{ pdfSeite: 1, art: "roemisch" as const, start: 1 }] : []), { pdfSeite: +m[1], art: "zahl" as const, start: +m[2] }];
    else if (z === "auto") bereiche = zaehlungBereiche(texte);
    const pdf = await PDFDocument.load(readFileSync(datei), { updateMetadata: false });
    if (a.titel) pdf.setTitle(a.titel);
    if (a.autor) pdf.setAuthor(a.autor);
    const thema = a.thema ?? [a.autor, a.titel, a.jahr].filter(Boolean).join(", ");
    if (thema) pdf.setSubject(thema);
    if (a.jahr) pdf.setKeywords([[pdf.getKeywords(), a.jahr].filter(Boolean).join(", ")]);
    if (bereiche) seitenBeschriftung(pdf, bereiche);
    const weg = verwaisteEntfernen(pdf);
    const bytes = await pdf.save();
    console.log(`  ${weg} verwaiste Objekte entfernt; ${Math.round((readFileSync(datei).length / 1e6) * 10) / 10} MB → ${Math.round((bytes.length / 1e6) * 10) / 10} MB`);
    console.log(`${q.title}: Titel „${a.titel ?? "–"}“, Autor „${a.autor ?? "–"}“, Thema „${thema || "–"}“, Zählung ${JSON.stringify(bereiche ?? "unverändert")}`);
    const ziel = await werkstatt<Hochladeauftrag>("ersetzen-sitzung", { sourceId: q.id });
    await hochladen(ziel, bytes);
    await werkstatt("ersetzt", { sourceId: q.id });
    rmSync(ordner, { recursive: true, force: true });
    console.log("  ersetzt (neue Fassung; die alte bleibt im Versionsverlauf)");
    return;
  }

  if (MODUS === "leeren") {
    // Suchtext der genannten Quellen entfernen (etwa Zeichensalat aus einer
    // Handschrift). Nur mit ausdrücklich genannten Quellen; die Datei bleibt.
    if (!WAHL.length) throw new Error("leeren braucht QUELLEN.");
    for (const q of auswahl) {
      await werkstatt("text", { sourceId: q.id, seiten: [] });
      console.log(`${q.title}: Suchtext entfernt (vorher ${q.textSeiten} Seiten)`);
    }
    return;
  }

  if (MODUS === "austauschen" || MODUS === "austauschen-probe") {
    if (auswahl.length !== 1) throw new Error("austauschen braucht genau eine Quelle (QUELLEN).");
    const ordner = mkdtempSync(join(tmpdir(), "quellen-"));
    try { await austauschen(auswahl[0], ordner); }
    finally { rmSync(ordner, { recursive: true, force: true }); await Promise.all([...planer.values()].map(async (p) => (await p).terminate())); }
    return;
  }

  if (MODUS === "aufraeumen" || MODUS === "aufraeumen-probe") {
    // Von uns bearbeitete PDFs nachbessern, ohne neue Erkennung: Wo unsere
    // Textebene liegt, kommt eine alte darunter weg (nie zwei Ebenen); Titel
    // ohne „.pdf“ und richtig kodiert, /Lang, keine leeren Seitenlabels.
    // Andere PDFs bleiben unberührt.
    const ordner = mkdtempSync(join(tmpdir(), "quellen-"));
    let geaendert = 0;
    for (const [k, q] of auswahl.entries()) {
      const datei = join(ordner, "alt.pdf");
      try {
        const r = await abholen(await werkstatt<Abholauftrag>("download", { sourceId: q.id }));
        await pipeline(Readable.fromWeb(r.body as never), createWriteStream(datei));
        const pdf = await PDFDocument.load(readFileSync(datei), { updateMetadata: false });
        const erzeuger = pdf.getCreator() ?? "";
        if (!erzeuger.startsWith("DileHi")) { console.log(`[${k + 1}/${auswahl.length}] ${q.title}: nicht von uns bearbeitet – bleibt`); continue; }
        let entfernt = 0;
        for (const seite of pdf.getPages()) {
          const unsere = schriftSchluessel(seite, /NotoSans/);
          if (unsere.size) entfernt += alteTextebeneEntfernen(pdf, seite, (s) => s !== null && unsere.has(s)) ? 1 : 0;
        }
        const vorher = JSON.stringify([pdf.getTitle(), pdf.getAuthor(), pdf.getSubject(), String(pdf.catalog.get(PDFName.of("Lang")) ?? ""), String(pdf.catalog.get(PDFName.of("PageLabels")) ?? "")]);
        const zahl = pdf.getPageCount();
        const texte = Array.from({ length: zahl }, (_, i) => pdfText(datei, i + 1));
        const a = angabenFuer(datei, q.title, q.epoch, texte);
        angabenVervollstaendigen(pdf, { titel: a.titel, sprache: a.sprache, bereiche: a.bereiche, zaehlung: a.zaehlung });
        const nachher = JSON.stringify([pdf.getTitle(), pdf.getAuthor(), pdf.getSubject(), String(pdf.catalog.get(PDFName.of("Lang")) ?? ""), String(pdf.catalog.get(PDFName.of("PageLabels")) ?? "")]);
        if (!entfernt && vorher === nachher) { console.log(`[${k + 1}/${auswahl.length}] ${q.title}: in Ordnung`); continue; }
        verwaisteEntfernen(pdf);
        const bytes = await pdf.save();
        console.log(`[${k + 1}/${auswahl.length}] ${q.title}: alte Textebene auf ${entfernt} Seiten entfernt; Angaben ${vorher === nachher ? "unverändert" : `${vorher} → ${nachher}`}; ${Math.round(readFileSync(datei).length / 1e5) / 10} → ${Math.round(bytes.length / 1e5) / 10} MB`);
        if (MODUS === "aufraeumen-probe") {
          mkdirSync("neu", { recursive: true });
          writeFileSync(join("neu", `${q.title.replace(/[^\p{L}\p{N} ._-]/gu, "_").slice(0, 80)}.pdf`), bytes);
        } else {
          const ziel = await werkstatt<Hochladeauftrag>("ersetzen-sitzung", { sourceId: q.id });
          await hochladen(ziel, bytes);
          await werkstatt("ersetzt", { sourceId: q.id });
        }
        geaendert++;
      } catch (err) {
        console.log(`[${k + 1}/${auswahl.length}] ${q.title}: ⚠ ${err instanceof Error ? err.message : String(err)}`);
      } finally {
        rmSync(datei, { force: true });
      }
    }
    rmSync(ordner, { recursive: true, force: true });
    console.log(`\n${geaendert} PDFs nachgebessert${MODUS === "aufraeumen" ? " (neue Fassung; die alte bleibt im Versionsverlauf)" : " (nur Probe)"}.`);
    return;
  }

  if (MODUS === "kopie-loeschen") {
    // Kopien eines PDFs (anders komprimiert) entfernen. QUELLEN: Paare
    // „kopie-Kennung:original-Kennung“ (die Werkstatt prüft Seitenzahl und Text).
    for (const paar of WAHL) {
      const [kopie, original] = paar.split(":");
      if (!kopie || !original) throw new Error(`Kein Paar kopie:original: „${paar}“`);
      const k = quellen.find((q) => q.id === kopie);
      try {
        const r = await werkstatt<{ seiten: number }>("kopie-loeschen", { sourceId: kopie, originalId: original });
        console.log(`${k?.title ?? kopie}: gelöscht (Original mit ${r.seiten} Seiten bleibt)`);
      } catch (err) {
        console.log(`${k?.title ?? kopie}: ${err instanceof Error ? err.message : String(err)}`);
      }
    }
    return;
  }

  if (MODUS === "txt-loeschen") {
    // Textdateien entfernen, deren Inhalt das PDF jetzt selbst durchsuchbar
    // hat. QUELLEN: Paare „txt-Kennung:pdf-Kennung“ (die Werkstatt prüft,
    // dass das PDF genug Text in der Suche hat).
    for (const paar of WAHL) {
      const [txt, pdf] = paar.split(":");
      if (!txt || !pdf) throw new Error(`Kein Paar txt:pdf: „${paar}“`);
      const t = quellen.find((q) => q.id === txt);
      try {
        const r = await werkstatt<{ seitenMitText: number }>("txt-loeschen", { sourceId: txt, pdfId: pdf });
        console.log(`${t?.title ?? txt}: gelöscht (PDF hat ${r.seitenMitText} Seiten mit Text)`);
      } catch (err) {
        console.log(`${t?.title ?? txt}: ${err instanceof Error ? err.message : String(err)}`);
      }
    }
    return;
  }

  if (MODUS === "txt-pruefen") {
    // Textdateien (fertige OCR) in der Sammlung: Wie sind sie aufgebaut, zu
    // welchem PDF gehören sie? Schreibt nichts.
    const alle = quellen;
    const txt = alle.filter((q) => /\.txt$/i.test(q.file_name ?? q.title));
    const ordner = mkdtempSync(join(tmpdir(), "quellen-"));
    for (const t of txt) {
      const basis = t.title.replace(/\.txt$/i, "").replace(/\s*\(OCR[^)]*\)\s*/i, "").trim().toLowerCase();
      const pdfs = alle.filter((q) => q.id !== t.id && /pdf/i.test(q.mime_type ?? q.file_name ?? "") && q.title.replace(/\.pdf$/i, "").replace(/-komprimiert$/i, "").trim().toLowerCase() === basis);
      const r = await abholen(await werkstatt<Abholauftrag>("download", { sourceId: t.id }));
      const text = Buffer.from(await r.arrayBuffer()).toString("utf8");
      const ff = (text.match(/\f/g) ?? []).length;
      const marken = text.match(/^[ \t]*(?:[-=#*]{2,}[ \t]*)?(?:Seite|Page|S\.|p\.)[ \t]*\d+[^\n]{0,20}$/gim) ?? [];
      const woerter = echteWoerter(text);
      console.log(`\n=== ${t.title} (${t.id}) – ${text.length} Zeichen, ${woerter} echte Wörter, ${ff} Seitenvorschübe, ${marken.length} Seitenmarken`);
      console.log(`  Marken z. B.: ${marken.slice(0, 5).map((m) => JSON.stringify(m.trim())).join(" ")}`);
      for (const pdf of pdfs) {
        const d = join(ordner, `${pdf.id}.pdf`);
        const rp = await abholen(await werkstatt<Abholauftrag>("download", { sourceId: pdf.id }));
        await pipeline(Readable.fromWeb(rp.body as never), createWriteStream(d));
        console.log(`  PDF: ${pdf.title} (${pdf.id}), ${seitenZahl(d)} Seiten, Text in der Suche: ${pdf.textSeiten} Seiten`);
        rmSync(d, { force: true });
      }
      if (!pdfs.length) console.log("  kein PDF gleichen Namens");
      console.log(`  Anfang: ${JSON.stringify(text.slice(0, 400))}`);
      const mitte = Math.floor(text.length / 2);
      console.log(`  Mitte: ${JSON.stringify(text.slice(mitte, mitte + 300))}`);
    }
    rmSync(ordner, { recursive: true, force: true });
    return;
  }

  if (MODUS === "doppelt") {
    // Doppelt angelegte Quellen entfernen (die Werkstatt prüft, dass es eine
    // ältere gleiche gibt). Nur mit ausdrücklich genannten Quellen.
    if (!WAHL.length) throw new Error("doppelt braucht QUELLEN.");
    for (const q of auswahl) {
      const r = await werkstatt<{ bleibt: string }>("doppelt-loeschen", { sourceId: q.id });
      console.log(`${q.title}: gelöscht (${q.id}), bleibt ${r.bleibt}`);
    }
    return;
  }

  if (MODUS === "zurueck") {
    // Die Fassung von vor VOR wieder zur aktuellen machen (neue Fassung in
    // SharePoint, nichts geht verloren). Nur mit ausdrücklich genannten Quellen.
    const vor = Date.parse(process.env.VOR ?? "");
    if (!WAHL.length || !Number.isFinite(vor)) throw new Error("zurueck braucht QUELLEN und VOR (Zeitpunkt, ISO).");
    for (const q of auswahl) {
      const { versionen } = await werkstatt<{ versionen: { id: string; zeit: string | null; size: number | null }[] }>("versionen", { sourceId: q.id });
      const alt = versionen.filter((v) => v.zeit && Date.parse(v.zeit) < vor).sort((a, b) => Date.parse(b.zeit!) - Date.parse(a.zeit!))[0];
      console.log(`${q.title}: ${versionen.map((v) => `${v.id} ${v.zeit} ${Math.round((v.size ?? 0) / 1e5) / 10} MB`).join(" | ")}`);
      if (!alt) { console.log("  keine ältere Fassung"); continue; }
      if (alt.id === versionen[0]?.id) { console.log("  ist schon die aktuelle"); continue; }
      const { size } = await werkstatt<{ size: number | null }>("wiederherstellen", { sourceId: q.id, versionId: alt.id });
      console.log(`  wiederhergestellt: Fassung ${alt.id} (${alt.zeit}), jetzt ${Math.round((size ?? 0) / 1e5) / 10} MB`);
    }
    return;
  }

  const zeilen: Bericht[] = [];
  const zuLesen = new Map<string, number>();
  const ordner = mkdtempSync(join(tmpdir(), "quellen-"));
  for (const [n, q] of auswahl.entries()) {
    console.log(`\n[${n + 1}/${auswahl.length}] ${q.title} (${Math.round((q.file_size ?? 0) / 1e6)} MB)`);
    const datei = join(ordner, `${q.id}.pdf`);
    const nurSuchtext = NACHTS && q.nurSuchtext === true && !nochEinmalLesen(q);
    try {
      // Wie bei MODUS=text: Wer schon Suchtext hat, ist fertig.
      if (nurSuchtext && q.textSeiten >= 20) {
        console.log(`  hat schon Text in der Suche (${q.textSeiten} Seiten)`);
        await werkstatt("auftrag-erledigt", { sourceId: q.id });
        continue;
      }
      const r = await abholen(await werkstatt<Abholauftrag>("download", { sourceId: q.id }));
      if (!r.ok || !r.body) throw new Error(`Herunterladen: ${r.status}`);
      await pipeline(Readable.fromWeb(r.body as never), createWriteStream(datei));
      let { bericht, texte, pdf, pruefung, unsicher, gelesen } = nurSuchtext
        ? await bearbeiten(datei, q.title, true, q.epoch, false, NUR_SUCHTEXT)
        : istBilddatei(q.file_name) || istWordDatei(q.file_name)
        ? { ...await ohnePdfLesen(datei, q), pdf: undefined, pruefung: [], unsicher: new Set<number>(), gelesen: null }
        : await bearbeiten(datei, q.title, LIEST, q.epoch, undefined, nochEinmalLesen(q) ? NEU_LESEN : undefined);
      // Neubau zu gross: dann nur die Textebene – die Bilder bleiben, der Text kommt dazu.
      if (NEU_BAUEN && bericht.weg === "neu gebaut" && bericht.ersetzen === "nein – grösser") {
        console.log(`  Neubau zu gross (${bericht.neuMegabyte} MB) – stattdessen Textebene`);
        ({ bericht, texte, pdf, pruefung, unsicher, gelesen } = await bearbeiten(datei, q.title, LIEST, q.epoch, true));
      }
      zuLesen.set(q.title, bericht.seiten - bericht.ausPdf);
      const suchtext = MODUS === "text" || nurSuchtext;
      if (suchtext && !bericht.fehler && texte.some((t) => t.trim())) {
        await werkstatt("text", { sourceId: q.id, seiten: texte });
      } else if (suchtext && !bericht.fehler && bericht.hinweis && q.textSeiten > 0) {
        // Nicht lesbar und kein Text: Was noch in der Suche steht, ist
        // Zeichensalat aus einem früheren Lauf – weg damit.
        await werkstatt("text", { sourceId: q.id, seiten: [] });
        console.log(`  alter Suchtext (${q.textSeiten} Seiten) entfernt – nicht lesbar`);
      }
      if (pdf && MODUS === "probe") {
        mkdirSync("neu", { recursive: true });
        const name = q.title.replace(/[^\p{L}\p{N} ._-]/gu, "_").slice(0, 80);
        writeFileSync(join("neu", `${name}.pdf`), pdf);
        // Das Original daneben – zum Vergleichen.
        copyFileSync(datei, join("neu", `${name}.original.pdf`));
      }
      if (pdf && (MODUS === "verbessern" || NACHTS) && bericht.ersetzen === "ja" && !bericht.fehler) {
        const ziel = await werkstatt<Hochladeauftrag>("ersetzen-sitzung", { sourceId: q.id });
        await hochladen(ziel, pdf);
        await werkstatt("ersetzt", { sourceId: q.id });
        if (texte.some((t) => t.trim())) await werkstatt("text", { sourceId: q.id, seiten: texte });
        console.log(`  ersetzt: ${bericht.megabyte} MB → ${bericht.neuMegabyte} MB`);
      }
      if (NACHTS && !nurSuchtext && !bericht.fehler) {
        // Was dieser Lauf nicht gelesen hat, behält sein Urteil vom letzten Mal.
        await werkstatt("pruefung", { sourceId: q.id, seiten: pruefung, ...(gelesen ? { nur: gelesen } : {}) });
        if (pruefung.length) console.log(`  neu fotografieren: ${pruefung.map((x) => `S. ${x.seite} (${x.grund})`).join(", ")}`);
        if (texte.some((t) => t.trim())) {
          await markdownAblegen(q, datei, texte, unsicher).catch((err) => console.log(`  Markdown: ${err instanceof Error ? err.message : String(err)}`));
        }
      }
      // Erledigt ist der Auftrag auch, wenn es nichts zu ergänzen gab (alles
      // schon gelesen, nicht lesbar); nach einem Fehler versucht es der Lauf
      // erst am nächsten Tag noch einmal.
      if (NACHTS) await werkstatt(bericht.fehler ? "auftrag-gescheitert" : "auftrag-erledigt", { sourceId: q.id });
      zeilen.push(bericht);
      console.log(`  ${bericht.seiten} Seiten: ${bericht.ausPdf} aus dem PDF, ${bericht.gelesen} gelesen, ${bericht.woerter} Wörter${bericht.fehler ? ` – Fehler: ${bericht.fehler}` : ""}`);
    } catch (err) {
      zeilen.push({ titel: q.title, seiten: 0, ausPdf: 0, gelesen: 0, leer: 0, unsicher: 0, woerter: 0, schrift: "–", megabyte: 0, sekunden: 0, fehler: err instanceof Error ? err.message : String(err) });
      console.log(`  Fehler: ${err instanceof Error ? err.message : String(err)}`);
      if (NACHTS) await werkstatt("auftrag-gescheitert", { sourceId: q.id }).catch(() => undefined);
    } finally {
      rmSync(datei, { force: true });
    }
  }
  rmSync(ordner, { recursive: true, force: true });
  await Promise.all([...planer.values()].map(async (p) => (await p).terminate()));
  berichtSchreiben(zeilen, zuLesen);
  // Frisch geholt: Dieser Lauf hat eben Bücher angelegt und Dateien ersetzt.
  // Nur drei je Lauf: Wer gerade ein Buch abgibt, soll nicht auf alle warten.
  if (NACHTS) await lesefassungenBauen((await werkstatt<{ quellen: Quelle[] }>("liste")).quellen.filter(brauchtLesefassung).slice(0, 3));
}

await main();
