import { aufbereiten, textLage } from "./aufbereitung";
import { gedrehtZeichnen, leinwandFreigeben } from "./leinwand";
import { createWorker, OEM, PSM, type Worker } from "tesseract.js";
import type { Befund } from "./aufbereitung";
import type { Wort } from "./pdf";
import { seitentextAufraeumen, spracheRaten } from "./text";
import {
  einseitigUnscharf, klarLesbar, lesbarkeit, LESBAR_GRENZE, lesbarkeitOhneText, querGedruckt, sicherheitKurz, stehtWaagrecht, streifenLesbarkeit, type WortMitLage, type WortMitMitte,
} from "./pruefung";

/**
 * Texterkennung im Browser, mit Tesseract.
 *
 * Zwei Modelle: `deu` für Antiqua (heutige Schrift) und `frak2021` der UB
 * Mannheim für Fraktur. Beide liegen auf dem eigenen Webspace unter /ocr/
 * (scripts/ocr-dateien.mjs); der Browser merkt sie sich nach dem ersten Laden.
 *
 * Erkannt wird in einem Web Worker, die Seite bleibt also bedienbar,
 * während im Hintergrund schon die vorigen Seiten gelesen werden.
 */

/**
 * Schrift und Sprache des Buches. Deutsch in Antiqua oder Fraktur, dazu
 * Latein, Französisch und Englisch – etwa für Quelleneditionen mit
 * lateinischem Text und französischer Einleitung (dafür die Mischung
 * „Latein + Französisch“). Das richtige Wörterbuch hilft der
 * Erkennung vor allem bei Akzenten und abgenutztem Druck.
 */
export type Schrift = "antiqua" | "fraktur" | "latein" | "franzoesisch" | "englisch" | "latein_franzoesisch";
export type SchriftWahl = Schrift | "auto";

export const SCHRIFT_NAME: Record<Schrift, string> = {
  antiqua: "Deutsch (Antiqua)",
  fraktur: "Deutsch (Fraktur)",
  latein: "Latein",
  franzoesisch: "Französisch",
  englisch: "Englisch",
  latein_franzoesisch: "Latein + Französisch",
};
export const MODELL: Record<Schrift, string> = {
  antiqua: "deu",
  fraktur: "frak2021",
  latein: "lat",
  franzoesisch: "fra",
  englisch: "eng",
  latein_franzoesisch: "lat+fra",
};
/** Welche Schrift zu einer erratenen Sprache gehört (lib/scan/text.ts, spracheRaten). */
export const ZUR_SPRACHE: Record<string, Schrift> = {
  deu: "antiqua", lat: "latein", fra: "franzoesisch", eng: "englisch", "lat+fra": "latein_franzoesisch",
};

/**
 * Welche Erkennung gewinnt? Die sicherste – Deutsch (Antiqua) aber schon,
 * wenn es höchstens zwei Punkte zurückliegt, und Fraktur nur mit deutlichem
 * Vorsprung (fünf Punkte).
 */
export function besteSchrift<T extends { schrift: Schrift; sicherheit: number }>(ergebnisse: T[]): T {
  const wert = (e: T) => e.sicherheit + (e.schrift === "antiqua" ? 2 : 0) - (e.schrift === "fraktur" ? 5 : 0);
  return ergebnisse.reduce((a, b) => (wert(b) > wert(a) ? b : a));
}

export interface OcrErgebnis {
  text: string;
  woerter: Wort[];
  /** Mittlere Sicherheit der Erkennung, 0…100. */
  sicherheit: number;
  schrift: Schrift;
}

/**
 * Unter dieser Breite wird das Bild für die Erkennung vergrössert. Tesseract
 * liest am besten, wenn ein kleiner Buchstabe gut 20 Punkte hoch ist – bei
 * einer Doppelseite aus der Webcam sind es oft nur 12.
 */
const MINDESTBREITE = 2400;

/**
 * Ein Handy: Safari lädt die Seite neu, wenn sie zu viel Speicher braucht,
 * und dabei läuft auch noch die Kamera.
 */
const HANDY = typeof navigator !== "undefined" && /iPhone|iPod|Android.+Mobile/.test(navigator.userAgent);

/**
 * Wie viele Seiten zugleich gelesen werden. Jeder Leser ist ein eigener
 * Web Worker mit eigenem Rechenkern; zwei lesen ein Buch fast doppelt so
 * schnell. Mehr als zwei lohnt kaum und kostet je Leser rund 150 MB
 * Arbeitsspeicher – am Handy bleibt es deshalb bei einem.
 */
export const LESER: number = !HANDY && typeof navigator !== "undefined" && (navigator.hardwareConcurrency ?? 2) >= 4 ? 2 : 1;

const arbeiter = new Map<string, Promise<Worker>>();

function arbeiterFuer(schrift: Schrift, platz = 0): Promise<Worker> {
  const fach = `${schrift}#${platz}`;
  let w = arbeiter.get(fach);
  if (!w && HANDY) {
    // Am Handy nur ein Modell im Speicher: Die Gegenprobe in der anderen
    // Schrift ist selten, ein zweiter Worker kostete dauernd 150 MB.
    for (const [anderes, alt] of arbeiter) {
      arbeiter.delete(anderes);
      void alt.then((x) => x.terminate()).catch(() => undefined);
    }
  }
  if (!w) {
    const basis = `${window.location.origin}/ocr`;
    w = createWorker(MODELL[schrift], OEM.LSTM_ONLY, {
      workerPath: `${basis}/worker.min.js`,
      corePath: basis,
      langPath: basis,
      // Ohne Blob-Adresse: Steht die Seite hinter einem Passwort, lädt der
      // Worker sonst seine eigenen Dateien ohne Anmeldung.
      workerBlobURL: false,
      gzip: true,
    }).then(async (worker) => {
      await worker.setParameters({
        tessedit_pageseg_mode: PSM.AUTO,
        preserve_interword_spaces: "1",
      });
      return worker;
    });
    w.catch(() => arbeiter.delete(fach));
    arbeiter.set(fach, w);
  }
  return w;
}

let handyReihe: Promise<unknown> = Promise.resolve();

/**
 * Ein Bild lesen lassen. Am Handy eines nach dem anderen: Braucht das nächste
 * ein anderes Modell, endet der bisherige Worker – läse er noch, käme seine
 * Antwort nie, und wer darauf wartet, stünde für immer.
 */
async function lesenLassen(schrift: Schrift, platz: number, bild: Blob | HTMLCanvasElement, text: boolean) {
  const lesen = async () => (await (await arbeiterFuer(schrift, platz)).recognize(bild, {}, { text, blocks: true })).data;
  if (!HANDY) return lesen();
  const dran = handyReihe.then(lesen);
  handyReihe = dran.catch(() => undefined);
  return dran;
}

/** Ein Bild auf eine Breite bringen, mit der die Erkennung zurechtkommt. */
async function vorbereiten(bild: Blob, breite: number, aufhellen: boolean, zusatz = 1): Promise<{ bild: Blob; faktor: number }> {
  if (breite >= MINDESTBREITE && !aufhellen && zusatz === 1) return { bild, faktor: 1 };
  const faktor = (breite >= MINDESTBREITE ? 1 : Math.min(2, MINDESTBREITE / breite)) * zusatz;
  const bitmap = await createImageBitmap(bild);
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * faktor);
  canvas.height = Math.round(bitmap.height * faktor);
  const ctx = canvas.getContext("2d")!;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  if (aufhellen) {
    // Bildseite (farbig im PDF): Zum Lesen grau und mit ausgeglichener
    // Beleuchtung, sonst gehen Beschriftungen in der Farbe unter.
    const daten = ctx.getImageData(0, 0, canvas.width, canvas.height);
    aufbereiten({ breite: canvas.width, hoehe: canvas.height, daten: daten.data }, { farbig: false });
    ctx.putImageData(daten, 0, 0);
  }
  const gross = await new Promise<Blob>((ok, fehler) =>
    canvas.toBlob((b) => (b ? ok(b) : fehler(new Error("Bild nicht vergrössert."))), "image/png")
  );
  leinwandFreigeben(canvas);
  return { bild: gross, faktor };
}

export interface LeseOptionen {
  /** Eine farbige Bildseite: vor dem Lesen grau machen und Beleuchtung ausgleichen. */
  aufhellen?: boolean;
  /** Welcher Leser (0 … LESER − 1), wenn mehrere Seiten zugleich gelesen werden. */
  platz?: number;
}

/**
 * Ab so vielen unsicheren Wörtern (unter 60 %) wird eine Seite auch etwas
 * kleiner und grösser gelesen. Tesseract findet die Zeilen einer leicht
 * gewölbten Seite je nach Bildgrösse verschieden gut: Wenige Prozent mehr
 * Breite können aus 4 unsicheren Wörtern 29 machen, mit Lücken im Absatz.
 */
const UNSICHER_NOCHMAL = 8;
/**
 * … und zugleich mindestens dieser Anteil der Wörter: Auf einer vollen
 * Seite (300 bis 500 Wörter) sind acht unsichere Wörter der Normalfall, und
 * jede Seite dreimal zu lesen kostete das Dreifache an Zeit.
 */
const UNSICHER_ANTEIL = 0.04;

/**
 * Welche von zwei Lesungen ist besser? Die mit weniger unsicheren Wörtern –
 * aber nur, wenn sie nicht merklich weniger Wörter hat: Eine Lesung, der
 * eine Zeile oder ein Absatz fehlt, hat auch weniger unsichere Wörter.
 */
export function bessereLesung<T extends { unsicher: number; woerter: number; sicherheit: number }>(alt: T, neu: T): T {
  if (neu.woerter < alt.woerter * 0.95) return alt;
  if (alt.woerter < neu.woerter * 0.95) return neu;
  if (neu.unsicher !== alt.unsicher) return neu.unsicher < alt.unsicher ? neu : alt;
  return neu.sicherheit > alt.sicherheit ? neu : alt;
}

/** Lohnt es, die Seite auch kleiner und grösser zu lesen? */
export function nochmalLesen(unsicher: number, woerter: number): boolean {
  return unsicher >= Math.max(UNSICHER_NOCHMAL, woerter * UNSICHER_ANTEIL);
}

/** Eine Seite lesen. `breite` ist die Breite des Bildes in Punkten. */
export async function erkennen(bild: Blob, breite: number, schrift: Schrift, o: LeseOptionen = {}): Promise<OcrErgebnis> {
  const wert = (r: { ergebnis: OcrErgebnis; unsicher: number }) => ({ r, unsicher: r.unsicher, woerter: r.ergebnis.woerter.length, sicherheit: r.ergebnis.sicherheit });
  let beste = wert(await einmalLesen(bild, breite, schrift, o, 1));
  if (!nochmalLesen(beste.unsicher, beste.woerter)) return beste.r.ergebnis;
  for (const zusatz of [0.8, 1.2]) beste = bessereLesung(beste, wert(await einmalLesen(bild, breite, schrift, o, zusatz)));
  return beste.r.ergebnis;
}

async function einmalLesen(bild: Blob, breite: number, schrift: Schrift, o: LeseOptionen, zusatz: number): Promise<{ ergebnis: OcrErgebnis; unsicher: number }> {
  const { bild: eingabe, faktor } = await vorbereiten(bild, breite, o.aufhellen === true, zusatz);
  const data = await lesenLassen(schrift, o.platz ?? 0, eingabe, true);
  let unsicher = 0, gezaehlt = 0, summe = 0;
  const woerter: Wort[] = [];
  for (const block of data.blocks ?? []) {
    for (const absatz of block.paragraphs) {
      for (const zeile of absatz.lines) {
        for (const w of zeile.words) {
          if (!w.text.trim()) continue;
          // Sicher oder unsicher zählt nur, was Buchstaben oder Ziffern hat:
          // Die Punktreihen eines Inhaltsverzeichnisses („. . . . . 15“) liest
          // die Erkennung immer unsicher, auch auf einer tadellosen Seite.
          if (/[\p{L}\p{N}]/u.test(w.text)) {
            gezaehlt++; summe += w.confidence;
            if (w.confidence < 60) unsicher++;
          }
          woerter.push({
            text: w.text,
            x0: w.bbox.x0 / faktor,
            y0: w.bbox.y0 / faktor,
            x1: w.bbox.x1 / faktor,
            y1: w.bbox.y1 / faktor,
            sicher: Math.round(w.confidence),
          });
        }
      }
    }
  }
  return { ergebnis: { text: seitentextAufraeumen(data.text ?? ""), woerter, sicherheit: gezaehlt ? summe / gezaehlt : data.confidence ?? 0, schrift }, unsicher };
}

/**
 * Welche Schrift und Sprache? An der ersten Seite eines Buches: Antiqua
 * gegen Fraktur (das sicherere gewinnt, `besteSchrift`). Bei Antiqua
 * verrät der gelesene Text die Sprache (`spracheRaten`); ist es nicht
 * Deutsch, liest das passende Modell die Seite noch einmal. Danach bleibt
 * es bei der Wahl.
 */
export async function schriftErkennen(bild: Blob, breite: number, o: LeseOptionen = {}): Promise<OcrErgebnis> {
  const a = await erkennen(bild, breite, "antiqua", o);
  const f = await erkennen(bild, breite, "fraktur", o);
  const erst = besteSchrift([a, f]);
  if (erst.schrift === "fraktur") return erst;
  const sprache = spracheRaten(erst.text);
  const schrift = sprache ? ZUR_SPRACHE[sprache] : "antiqua";
  return schrift === "antiqua" ? erst : await erkennen(bild, breite, schrift, o);
}

/**
 * Eine Seite in der Schrift des Buches lesen – und ist das unsicher (unter
 * 70 %), bei Deutsch auch in der anderen Schrift (Antiqua ↔ Fraktur); das
 * Bessere gilt (mit fünf Punkten Vorsprung). Die erste Seite, die die
 * Schrift fürs Buch bestimmt, ist oft ein Titelblatt in Antiqua, während
 * das Buch in Fraktur gesetzt ist.
 */
export async function erkennenMitGegenprobe(bild: Blob, breite: number, schrift: Schrift, o: LeseOptionen = {}): Promise<OcrErgebnis> {
  const r = await erkennen(bild, breite, schrift, o);
  const andere: Schrift | null = schrift === "antiqua" ? "fraktur" : schrift === "fraktur" ? "antiqua" : null;
  if (!andere || r.sicherheit >= 70) return r;
  const zweit = await erkennen(bild, breite, andere, o);
  return zweit.sicherheit > r.sicherheit + 5 ? zweit : r;
}

/**
 * Wo die Schärfe gelesen wird, als Anteile der Seitenhöhe: ein Streifen in
 * der oberen, einer in der unteren Hälfte. Zusammen gut ein Drittel der
 * Seite – an einem verwackelten Band fanden sie neun von zehn unscharfen
 * Seiten, die ganze Seite zu lesen dauerte dreimal so lang.
 */
const SCHAERFE_STREIFEN: [number, number][] = [[0.28, 0.46], [0.64, 0.82]];

/** Ein Streifen der Seite als Leinwand, von oben gezählt (Anteile der Höhe). */
function streifen(bmp: ImageBitmap, [von, bis]: [number, number]): HTMLCanvasElement {
  const { width: b, height: h } = bmp;
  const y0 = Math.round(h * von), y1 = Math.round(h * bis);
  const c = document.createElement("canvas");
  c.width = b;
  c.height = y1 - y0;
  c.getContext("2d")!.drawImage(bmp, 0, y0, b, y1 - y0, 0, 0, b, y1 - y0);
  return c;
}

/** Einen Streifen der Seite lesen, oder die ganze Seite gedreht (`grad` im Uhrzeigersinn). */
async function bereichLesen(schrift: Schrift, bmp: ImageBitmap, bereich: [number, number] | { grad: number }): Promise<(WortMitLage & WortMitMitte)[]> {
  const c = Array.isArray(bereich) ? streifen(bmp, bereich) : gedrehtZeichnen(bmp, bereich.grad);
  try {
    const data = await lesenLassen(schrift, 0, c, false);
    const woerter: (WortMitLage & WortMitMitte)[] = [];
    for (const block of data.blocks ?? []) for (const a of block.paragraphs) for (const z of a.lines) for (const w of z.words) {
      if (w.text.trim()) woerter.push({ text: w.text, sicherheit: w.confidence, waagrecht: w.bbox.x1 - w.bbox.x0 > w.bbox.y1 - w.bbox.y0, mitte: (w.bbox.x0 + w.bbox.x1) / 2 });
    }
    return woerter;
  } finally {
    leinwandFreigeben(c);
  }
}

/**
 * Bestätigt den Verdacht aus `stehtAufDemKopf`, indem es die Seite aufrecht
 * und gedreht liest. Die Messung an den Zeilen irrt sich auf verwackelten
 * Seiten und solchen mit wenigen Zeilen; ein falsches Drehen nähme alle
 * folgenden Aufnahmen mit.
 *
 * @returns `true` nur, wenn sich die Seite gedreht deutlich besser liest.
 */
export async function kopfstandBestaetigen(bild: Blob, schrift: Schrift): Promise<boolean> {
  const bmp = await createImageBitmap(bild);
  try {
    const mittel = (w: WortMitLage[]) => sicherheitKurz(w) ?? 0;
    const aufrecht = mittel(await bereichLesen(schrift, bmp, [0, 1]));
    if (aufrecht >= KOPF_SICHER) return false;
    const gedreht = mittel(await bereichLesen(schrift, bmp, { grad: 180 }));
    return gedreht >= LESBAR_GRENZE && gedreht >= aufrecht + KOPF_VORSPRUNG;
  } finally {
    bmp.close();
  }
}

/** Wer aufrecht so gut liest, steht nicht auf dem Kopf. */
const KOPF_SICHER = 70;
const KOPF_VORSPRUNG = 15;

/** Was `schaerfeLesen` über eine Seite sagt. */
export interface Schaerfe {
  /** Lesbarkeit 0–100, `null`: scharf, aber zu wenig Text für eine Zahl. */
  wert: number | null;
  /**
   * Um so viel Grad im Uhrzeigersinn ist die Seite zu drehen, damit ihr Text
   * aufrecht und gerade steht: 0, sonst nahe 90 oder 270.
   */
  drehen: number;
}

/**
 * Um wie viel Grad steht eine quer gedruckte Seite nach der Vierteldrehung
 * noch schief? Die Aufbereitung hat sie an den senkrechten Linien
 * ausgerichtet, und die laufen auf einem gewölbten Blatt anders als die Zeilen.
 */
function neigungGedreht(bmp: ImageBitmap): number {
  const c = gedrehtZeichnen(bmp, 90, 1000);
  const { width: breite, height: hoehe } = c;
  const { schraeg } = textLage({ breite, hoehe, daten: c.getContext("2d")!.getImageData(0, 0, breite, hoehe).data });
  leinwandFreigeben(c);
  return schraeg;
}

/**
 * Wie gut liest sich eine aufbereitete Textseite – schnell genug für jede
 * Aufnahme, auch am Handy neben der Kamera: Gelesen werden nur zwei
 * Streifen (`SCHAERFE_STREIFEN`). Erst wenn sie nichts oder Schlechtes
 * sagen, wird die ganze Seite gelesen, auch gedreht: Dahinter steckt oft
 * keine verwackelte Seite, sondern eine Zeichnung mit Unterschrift, eine
 * Zahlenliste oder eine quer gedruckte Tabelle.
 *
 * @param befund Für Seiten, auf denen die Erkennung fast nichts findet (`lesbarkeitOhneText`).
 */
export async function schaerfeLesen(bild: Blob, schrift: Schrift, befund: Pick<Befund, "tinte" | "schaerfe">): Promise<Schaerfe> {
  const bmp = await createImageBitmap(bild);
  try {
    const gelesen: (WortMitLage & WortMitMitte)[][] = [];
    for (const s of SCHAERFE_STREIFEN) gelesen.push(await bereichLesen(schrift, bmp, s));
    const ausStreifen = streifenLesbarkeit(gelesen.map(lesbarkeit));
    if (ausStreifen !== null && ausStreifen >= LESBAR_GRENZE) return { wert: einseitigUnscharf(gelesen.flat()) ?? ausStreifen, drehen: 0 };

    const aufrecht = await bereichLesen(schrift, bmp, [0, 1]);
    const ganz = lesbarkeit(aufrecht);
    if (ausStreifen === null && ganz !== null && ganz >= LESBAR_GRENZE && stehtWaagrecht(aufrecht)) return { wert: ganz, drehen: 0 };
    if (klarLesbar(aufrecht) && stehtWaagrecht(aufrecht)) return { wert: null, drehen: 0 };
    const neigung = neigungGedreht(bmp);
    for (const viertel of [90, 270]) {
      const grad = viertel - neigung;
      const gedreht = await bereichLesen(schrift, bmp, { grad });
      if (querGedruckt(aufrecht, gedreht)) {
        const wert = lesbarkeit(gedreht);
        return { wert: wert !== null && wert >= LESBAR_GRENZE ? wert : null, drehen: grad };
      }
    }
    if (klarLesbar(aufrecht)) return { wert: null, drehen: 0 };
    return { wert: ausStreifen ?? ganz ?? lesbarkeitOhneText(aufrecht, befund.tinte, befund.schaerfe), drehen: 0 };
  } finally {
    bmp.close();
  }
}

/** Die Worker beenden, wenn die Seite verlassen wird. */
export async function ocrBeenden(): Promise<void> {
  const alle = [...arbeiter.values()];
  arbeiter.clear();
  // Was die beendeten Worker noch lasen, antwortet nicht mehr.
  handyReihe = Promise.resolve();
  await Promise.all(alle.map((w) => w.then((x) => x.terminate()).catch(() => undefined)));
}

/** Ein Bild drehen (im Uhrzeigersinn), als PNG. */
async function bildDrehen(bild: Blob, grad: 90 | 180 | 270): Promise<Blob> {
  const bmp = await createImageBitmap(bild);
  const c = gedrehtZeichnen(bmp, grad);
  bmp.close();
  const gedreht = await new Promise<Blob>((ok, fehler) => c.toBlob((b) => (b ? ok(b) : fehler(new Error("Drehen fehlgeschlagen."))), "image/png"));
  leinwandFreigeben(c);
  return gedreht;
}

/**
 * Steht die Seite auf dem Kopf (oder quer)? Nur gefragt, wenn eine Seite mit
 * Text schlecht gelesen wurde: Dann liest die Erkennung sie auch gedreht.
 * Eine Richtung gilt nur, wenn sie deutlich besser ist – eine Bildtafel
 * liest sich in jeder Richtung schlecht und bleibt, wie sie ist.
 *
 * Ergebnis: um wie viel Grad (im Uhrzeigersinn) zu drehen ist; 0 heisst, so
 * lassen.
 */
export async function ausrichtungFinden(
  bild: Blob,
  breite: number,
  hoehe: number,
  ergebnis: OcrErgebnis,
  o: LeseOptionen = {}
): Promise<0 | 90 | 180 | 270> {
  if (ergebnis.sicherheit >= 45 || ergebnis.text.length < 80) return 0;
  let beste: { grad: 0 | 90 | 180 | 270; sicherheit: number } = { grad: 0, sicherheit: ergebnis.sicherheit };
  const versuch = async (grad: 90 | 180 | 270) => {
    const r = await erkennen(await bildDrehen(bild, grad), grad === 180 ? breite : hoehe, ergebnis.schrift, o);
    if (r.sicherheit > beste.sicherheit) beste = { grad, sicherheit: r.sicherheit };
  };
  await versuch(180);
  if (beste.sicherheit < 30) {
    await versuch(90);
    await versuch(270);
  }
  return beste.grad !== 0 && beste.sicherheit >= 50 && beste.sicherheit >= ergebnis.sicherheit + 15 ? beste.grad : 0;
}
