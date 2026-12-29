import { decodePDFRawStream, PDFArray, PDFDocument, PDFName, PDFNumber, PDFRawStream, type PDFObject } from "pdf-lib";
import { verwaisteEntfernen } from "./pdf";

/** Längste Seite eines Bildes in Bildpunkten: gut doppelt so viel, wie ein Handy in der Breite zeigt. */
export const LESEFASSUNG_KANTE = 1600;

/** Erst ab dieser Ersparnis lohnt sich eine zweite Datei. */
const LOHNT_BIS = 0.6;

/** Kleinere Bilder (Verzierungen, Logos) bleiben, wie sie sind. */
const BILD_MIN = 100_000;

/** Ein Bild aus dem PDF, bereit zum Verkleinern. */
export interface BildImPdf {
  art: "jpeg" | "jpx";
  daten: Uint8Array;
  breite: number;
  hoehe: number;
  /** 1 = grau, 3 = farbig; `null`, wenn das PDF es nicht sagt. */
  farben: 1 | 3 | null;
}

export interface KleinesBild {
  jpeg: Uint8Array;
  breite: number;
  hoehe: number;
  farben: 1 | 3;
}

/** Verkleinert ein Bild auf höchstens `kante` Bildpunkte; `null`, wenn es sich nicht umrechnen lässt. */
export type Verkleinern = (bild: BildImPdf, kante: number) => Promise<KleinesBild | null>;

export interface Lesefassung {
  bytes: Uint8Array;
  /** Lohnt sich die Datei neben dem Original? */
  lohnt: boolean;
  /** Bilder nach Kodierung im Original: wie viele verkleinert wurden und wie viele es gibt. */
  bilder: Record<string, { klein: number; alle: number }>;
}

const zahl = (o: PDFObject | undefined) => (o instanceof PDFNumber ? o.asNumber() : 0);

/** Wie viele Farbwerte je Bildpunkt der Farbraum hat; `null`, wenn er im PDF nicht eindeutig steht. */
function farbwerte(pdf: PDFDocument, bild: PDFRawStream): number | null {
  const raum = bild.dict.lookup(PDFName.of("ColorSpace"));
  if (raum === PDFName.of("DeviceGray")) return 1;
  if (raum === PDFName.of("DeviceRGB")) return 3;
  if (!(raum instanceof PDFArray)) return null;
  const art = raum.lookup(0);
  if (art === PDFName.of("CalGray")) return 1;
  if (art === PDFName.of("CalRGB")) return 3;
  const profil = raum.lookup(1);
  return art === PDFName.of("ICCBased") && profil instanceof PDFRawStream ? zahl(profil.dict.lookup(PDFName.of("N"))) : null;
}

/** Die Kodierungen eines Bildes, die äusserste zuerst. */
function kodierungen(bild: PDFRawStream): string[] {
  const f = bild.dict.lookup(PDFName.of("Filter"));
  if (f instanceof PDFName) return [f.decodeText()];
  return f instanceof PDFArray ? f.asArray().map((x) => (x instanceof PDFName ? x.decodeText() : "?")) : [];
}

function lesbaresBild(pdf: PDFDocument, bild: PDFRawStream, filter: string[]): BildImPdf | null {
  const letzter = filter[filter.length - 1];
  if (letzter !== "DCTDecode" && letzter !== "JPXDecode") return null;
  const breite = zahl(bild.dict.lookup(PDFName.of("Width"))), hoehe = zahl(bild.dict.lookup(PDFName.of("Height")));
  if (breite * hoehe < BILD_MIN) return null;
  // Umgedrehte Farbwerte und Farbmasken gelten für die genauen Werte des Originals.
  for (const k of ["Decode", "Mask", "SMaskInData"]) if (bild.dict.has(PDFName.of(k))) return null;
  const ohneAngabe = letzter === "JPXDecode" && !bild.dict.has(PDFName.of("ColorSpace"));
  const farben = ohneAngabe ? null : farbwerte(pdf, bild);
  if (!ohneAngabe && farben !== 1 && farben !== 3) return null;
  let daten = bild.contents;
  if (filter.length > 1) {
    if (filter.length > 2 || filter[0] !== "FlateDecode") return null;
    const huelle = bild.dict.clone();
    huelle.set(PDFName.of("Filter"), PDFName.of("FlateDecode"));
    huelle.delete(PDFName.of("DecodeParms"));
    daten = decodePDFRawStream(PDFRawStream.of(huelle, bild.contents)).decode();
  }
  return { art: letzter === "DCTDecode" ? "jpeg" : "jpx", daten, breite, hoehe, farben: farben as BildImPdf["farben"] };
}

/**
 * Baut aus einem gescannten Buch eine kleinere Fassung zum Lesen am Handy.
 *
 * Nur die Bilder werden kleiner gerechnet. Textebene, Seitenlage,
 * Seitenzahlen und Angaben bleiben, deshalb findet die Suche dieselben
 * Stellen auf denselben Seiten. Schwarzweiss-Scans (CCITT, JBIG2) sind schon
 * kleiner, als ein JPEG würde, und bleiben unberührt.
 *
 * @param original    Das PDF der Quelle; es wird nicht verändert.
 * @param verkleinern Rechnet ein Bild klein (in Node anders als im Browser).
 * @param zugleich    Wie viele Bilder nebeneinander gerechnet werden.
 */
export async function lesefassungBauen(original: Uint8Array, verkleinern: Verkleinern, zugleich = 4): Promise<Lesefassung> {
  const pdf = await PDFDocument.load(original, { updateMetadata: false });
  const bilder: Lesefassung["bilder"] = {};
  const offen = pdf.context.enumerateIndirectObjects()
    .filter((e): e is [typeof e[0], PDFRawStream] => e[1] instanceof PDFRawStream && e[1].dict.lookup(PDFName.of("Subtype")) === PDFName.of("Image"));

  const einBild = async ([ref, bild]: (typeof offen)[number]) => {
    const filter = kodierungen(bild);
    const stand = (bilder[filter[filter.length - 1] ?? "ohne"] ??= { klein: 0, alle: 0 });
    stand.alle++;
    const lesbar = lesbaresBild(pdf, bild, filter);
    if (!lesbar) return;
    const klein = await verkleinern(lesbar, LESEFASSUNG_KANTE);
    if (!klein || klein.jpeg.length > bild.contents.length * 0.8) return;
    if (lesbar.farben !== null && klein.farben !== lesbar.farben) return;
    const dict = bild.dict.clone();
    dict.set(PDFName.of("Filter"), PDFName.of("DCTDecode"));
    dict.delete(PDFName.of("DecodeParms"));
    dict.set(PDFName.of("Width"), PDFNumber.of(klein.breite));
    dict.set(PDFName.of("Height"), PDFNumber.of(klein.hoehe));
    dict.set(PDFName.of("BitsPerComponent"), PDFNumber.of(8));
    if (lesbar.farben === null) dict.set(PDFName.of("ColorSpace"), PDFName.of(klein.farben === 1 ? "DeviceGray" : "DeviceRGB"));
    pdf.context.assign(ref, PDFRawStream.of(dict, klein.jpeg));
    stand.klein++;
  };
  await Promise.all(Array.from({ length: zugleich }, async () => {
    for (let n = offen.pop(); n; n = offen.pop()) await einBild(n);
  }));

  verwaisteEntfernen(pdf);
  const bytes = await pdf.save();
  return { bytes, lohnt: bytes.length <= original.length * LOHNT_BIS, bilder };
}
