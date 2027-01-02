import {
  bundTeile, inPixel, kontrastStrecken, seiteAbtasten, seitenrahmen, streifen, viereckDrehen, type Drehung, type Gitter,
  type Pixel, type Viereck,
} from "./geometrie";
import { buchblockEntfernen, buchblockFinden } from "./buchblock";
import { fingerEntfernen } from "./finger";
import { farbigesBlatt } from "./papierfarbe";
import { seiteAufbereiten, type Befund } from "./aufbereitung";
import { gitterBerechnen, MODELL_BREITE, MODELL_HOEHE } from "./glaetten";

/**
 * Aus einem Kamerabild die fertigen Seiten: drehen, Viereck gerade ziehen,
 * bei einer Doppelseite am Bund teilen, Wölbung glätten, Finger entfernen,
 * Kontrast, als JPEG.
 *
 * Läuft in einem Web Worker (verarbeitung.worker.ts), damit die Vorschau
 * der Kamera nicht stockt – bei einem 4K-Bild sind das einige hundert
 * Millisekunden Rechenarbeit. Gibt es dort keine Leinwand (ältere Browser),
 * läuft dasselbe auf der Seite selbst.
 */

export interface Zuschnitt {
  drehung: Drehung;
  viereck: Viereck;
  doppelseite: boolean;
  /** Lage des Bundes als Anteil der Breite. */
  bund: number;
  farbig: boolean;
  /** Finger am Seitenrand entfernen (fehlt das Feld: ja). */
  finger?: boolean;
  /** Gewölbte Seiten glätten (lib/scan/glaetten.ts; fehlt das Feld: nein). */
  glaetten?: boolean;
  /** Das Viereck folgt dem Buch in der Vorschau (lib/scan/seitenFinden.ts; fehlt das Feld: ja). */
  randAuto?: boolean;
  /** Am Handy: Drehung aus der Lage des Handys (lib/scan/lage.ts; fehlt das Feld: ja). */
  drehungAuto?: boolean;
  /** Was zur Lage hinzu gedreht wurde – von Hand oder weil die Seiten auf dem Kopf standen. */
  drehungVersatz?: number;
  /** Den Bund im Bild suchen statt ihn fest zu setzen (fehlt das Feld: ja). */
  bundAuto?: boolean;
}

/**
 * Einen Zuschnitt mit dem Bild weiterdrehen (im Uhrzeigersinn). Das Viereck
 * dreht mit; bei 180° liegt der Bund danach von der anderen Seite gemessen.
 */
export function zuschnittDrehen(z: Zuschnitt, grad: 90 | 180 | 270): Zuschnitt {
  let viereck = z.viereck;
  for (let i = 0; i < grad / 90; i++) viereck = viereckDrehen(viereck);
  return {
    ...z,
    drehung: ((z.drehung + grad) % 360) as Drehung,
    viereck,
    bund: grad === 180 ? 1 - z.bund : z.bund,
  };
}

/** Ab diesem Anteil der Helligkeit gilt ein Sprung als voll: Der Rand eines Bildes zählt so nicht mehr als der Bund. */
const SPRUNG_VOLL = 0.12;

/** So stark muss der Bund im Mittel seiner schwächeren Bänder sein, sonst gilt die Vorgabe. */
const BUND_DEUTLICH = 0.8;

/** Größter Wert je Spalte im Umkreis von `radius` Spalten. */
function groessterImUmkreis(werte: Float32Array, radius: number): Float32Array {
  return werte.map((_, i) => {
    let m = 0;
    for (let k = Math.max(0, i - radius); k <= Math.min(werte.length - 1, i + radius); k++) m = Math.max(m, werte[k]);
    return m;
  });
}

/** Mittel der `anzahl` kleinsten Werte einer Spalte über alle Bänder, die `ohne` kleinsten ausgelassen. */
function mittelDerKleinsten(baender: Float32Array[], spalte: number, ohne: number, anzahl: number): number {
  const teil = baender.map((b) => b[spalte]).sort((x, y) => x - y).slice(ohne, ohne + anzahl);
  return teil.reduce((s, v) => s + v, 0) / teil.length;
}

/**
 * Wo liegt der Bund wirklich? Das Buch liegt nicht immer mittig im Rahmen,
 * und ein fest gesetzter Bund schneidet sonst die ersten Buchstaben jeder
 * Zeile ab.
 *
 * Am Bund springt die Helligkeit: Die eine Seite wölbt sich zum Licht und
 * glänzt, die andere liegt im Schatten, oder der Bund ist eine schmale
 * dunkle Kerbe. Der Rand einer Abbildung springt oft viel stärker, geht aber
 * nicht wie der Bund durch die ganze Höhe bis in den Papierrand. Darum
 * zählen die Bänder mit dem schwächsten Sprung, und mehr als deutlich kann
 * ein Sprung nicht sein. Ein einzelnes Band darf dabei fehlen (Finger).
 *
 * Gesucht wird nahe der Vorgabe (± 12 % der Breite); ist nirgends ein
 * deutlicher Sprung, bleibt es bei der Vorgabe.
 *
 * @param baender Je Band (oben bis unten) die mittlere Helligkeit je Spalte
 *                der gerade gezogenen Doppelseite (links nach rechts). Ein
 *                einzelnes Band gilt für die ganze Höhe.
 */
export function bundAusSpalten(baender: Float32Array | Float32Array[], vorgabe: number): number {
  const liste = Array.isArray(baender) ? baender : [baender];
  const n = liste[0]?.length ?? 0;
  if (n < 20) return vorgabe;
  const von = Math.max(2, Math.round((vorgabe - 0.12) * n));
  const bis = Math.min(n - 3, Math.round((vorgabe + 0.12) * n));
  const spruenge = liste.map((spalten) => {
    const glatt = spalten.map((v, i) => (spalten[Math.max(0, i - 1)] + v + spalten[Math.min(n - 1, i + 1)]) / 3);
    let hell = 60;
    for (let i = von; i <= bis; i++) hell = Math.max(hell, glatt[i]);
    return glatt.map((_, i) => (i < 2 || i > n - 3 ? 0 : Math.abs(glatt[i + 2] - glatt[i - 2]) / hell));
  });
  // Der Bund steht oft etwas schräg: Jedes Band darf ihn ein paar Spalten daneben haben.
  const gekappt = spruenge.map((s) => groessterImUmkreis(s, 2).map((v) => Math.min(1, v / SPRUNG_VOLL)));
  const ohne = liste.length >= 6 ? 1 : 0;
  const deutlich = new Float32Array(n);
  let beste = von, besteWertung = -1;
  for (let i = von; i <= bis; i++) {
    deutlich[i] = mittelDerKleinsten(gekappt, i, ohne, 3);
    const genau = spruenge.reduce((s, b) => s + Math.min(1, b[i] / SPRUNG_VOLL), 0) / liste.length;
    const wertung = (deutlich[i] + 0.15 * genau) * (1 - 0.5 * Math.abs(i / n - vorgabe));
    if (wertung > besteWertung) { besteWertung = wertung; beste = i; }
  }
  if (deutlich[beste] < BUND_DEUTLICH) return vorgabe;

  // Die Kerbe hat zwei Kanten: Genommen wird der Schwerpunkt dazwischen,
  // wieder nach den schwächsten Bändern, damit kein Bildrand ihn verzieht.
  const reichweite = Math.round(n * 0.02);
  let links = beste, rechts = beste;
  while (links > von && beste - links < reichweite && deutlich[links - 1] > 0.9 * deutlich[beste]) links--;
  while (rechts < bis && rechts - beste < reichweite && deutlich[rechts + 1] > 0.9 * deutlich[beste]) rechts++;
  const kanten = spruenge.map((s) => groessterImUmkreis(s, 1));
  const staerke: number[] = [];
  for (let i = links; i <= rechts; i++) staerke.push(mittelDerKleinsten(kanten, i, 0, 3));
  const mindestens = 0.6 * Math.max(...staerke);
  let summe = 0, gewicht = 0;
  staerke.forEach((s, k) => { if (s >= mindestens) { summe += s * (links + k); gewicht += s; } });
  return gewicht > 0 ? summe / gewicht / n : beste / n;
}

/**
 * Stand der Bildverarbeitung. Erhöhen, wenn neue Regeln schon gemachte
 * Seiten sichtbar besser machen: Aufnahmen mit älterem Stand rechnet der
 * Scanner dann im Hintergrund aus ihrem Foto neu.
 */
export const VERARBEITUNG_STAND = 11;

/**
 * Bänder übereinander (von, bis als Anteil der Höhe) für die Suche nach dem
 * Bund. Das oberste und das unterste liegen im Papierrand, wo kein Bild steht.
 */
const BUND_BAENDER: [number, number][] = [
  [0.02, 0.09], ...Array.from({ length: 6 }, (_, i): [number, number] => [0.1 + (0.8 * i) / 6, 0.1 + (0.8 * (i + 1)) / 6]), [0.9, 0.96],
];

/** Überlappung am Bund: lieber ein Streifen der Nachbarseite als abgeschnittene Buchstaben. */
export const BUND_UEBERLAPPUNG = 0.02;

export interface Verarbeitet {
  seiten: FertigeSeite[];
  /** Etwas ging nicht, die Seiten sind trotzdem da – etwa ohne Glätten. */
  hinweis?: string;
}

export interface FertigeSeite {
  bild: Blob;
  breite: number;
  hoehe: number;
  /** Was die Aufbereitung über die Seite weiss: leer, dunkel, Schärfe, Lage. */
  befund?: Befund;
}

/** Eine Leinwand, wie sie Worker (OffscreenCanvas) und Seite (canvas) haben. */
interface Leinwand {
  width: number;
  height: number;
  getContext(art: "2d"): CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D | null;
}

export type LeinwandMacher = (breite: number, hoehe: number) => Leinwand;
export type JpegMacher = (leinwand: Leinwand, qualitaet: number) => Promise<Blob>;

const QUALITAET = 0.75;

export async function verarbeiten(
  roh: Blob,
  z: Zuschnitt,
  leinwand: LeinwandMacher,
  jpeg: JpegMacher
): Promise<Verarbeitet> {
  const bitmap = await createImageBitmap(roh);
  const quer = z.drehung === 90 || z.drehung === 270;
  const breite = quer ? bitmap.height : bitmap.width;
  const hoehe = quer ? bitmap.width : bitmap.height;
  const gedreht = leinwand(breite, hoehe);
  const ctx = gedreht.getContext("2d")!;
  ctx.translate(breite / 2, hoehe / 2);
  ctx.rotate((z.drehung * Math.PI) / 180);
  ctx.drawImage(bitmap, -bitmap.width / 2, -bitmap.height / 2);
  bitmap.close();
  const kamera = { breite, hoehe, daten: ctx.getImageData(0, 0, breite, hoehe).data };

  const rahmen = seitenrahmen(inPixel(z.viereck, breite, hoehe));
  let bund = z.bund;
  if (z.doppelseite && z.bundAuto !== false) {
    const klein = seiteAbtasten(kamera, rahmen, { ausBreite: 400, ausHoehe: Math.max(40, Math.round((400 * rahmen.hoehe) / rahmen.breite)) });
    const baender: Float32Array[] = [];
    for (const [oben, unten] of BUND_BAENDER) {
      const y0 = Math.floor(klein.hoehe * oben);
      const y1 = Math.max(y0 + 1, Math.ceil(klein.hoehe * unten));
      const spalten = new Float32Array(klein.breite);
      for (let x = 0; x < klein.breite; x++) {
        let s = 0;
        for (let y = y0; y < y1; y++) s += klein.daten[(y * klein.breite + x) * 4];
        spalten[x] = s / (y1 - y0);
      }
      baender.push(spalten);
    }
    bund = bundAusSpalten(baender, z.bund);
  }
  const ueber = Math.round(rahmen.breite * BUND_UEBERLAPPUNG);
  const teile: [number, number][] = z.doppelseite
    ? bundTeile(rahmen.breite, bund).map(([x0, b], i) => (i === 0
      ? [x0, Math.min(rahmen.breite - x0, b + ueber)]
      : [Math.max(0, x0 - ueber), b + Math.min(ueber, x0)]))
    : [[0, rahmen.breite]];
  const mitFinger = z.finger !== false;
  let hinweis: string | undefined;

  const rohe: Pixel[] = [];
  for (const [x0, teilBreite] of teile) {
    let gitter: Gitter | null = null;
    if (z.glaetten === true && !hinweis) {
      try {
        const klein = seiteAbtasten(kamera, rahmen, { x0, breite: teilBreite, ausBreite: MODELL_BREITE, ausHoehe: MODELL_HOEHE, farbig: true });
        gitter = await gitterBerechnen(klein);
      } catch (err) {
        hinweis = `Glätten ging nicht (${err instanceof Error ? err.message : String(err)}); die Seiten sind ungeglättet aufgenommen.`;
      }
    }
    // Viereck, Bund und Glätten in einer Abtastung – farbig, denn Finger
    // und Abbildungen erkennt man an der Farbe.
    const seite = seiteAbtasten(kamera, rahmen, { x0, breite: teilBreite, gitter, farbig: true });
    rohe.push(seite);
  }
  const blatt = rohe.length === 2 ? farbigesBlatt(rohe[0], rohe[1]) : null;
  if (blatt) {
    // Der Streifen des farbigen Bildes jenseits des Bundes stünde als dunkle
    // Fetzen am Rand der weissen Seite.
    const i = 1 - blatt.seite, seite = rohe[i];
    const ueberhang = (seite.breite * ueber) / teile[i][1];
    rohe[i] = i === 0 ? streifen(seite, 0, seite.breite - ueberhang) : streifen(seite, ueberhang, seite.breite);
  }
  const seiten: FertigeSeite[] = [];
  for (const [i, ungeputzt] of rohe.entries()) {
    const weiss = blatt?.seite === i ? blatt.weiss : undefined;
    // Der Finger liegt auf dem Buchblock: gesucht wird, solange er zu sehen
    // ist, weggenommen erst danach, denn an seinem Ansatz am Bildrand wird er erkannt.
    const block = z.doppelseite && !weiss ? buchblockFinden(ungeputzt, i === 0 ? "links" : "rechts") : null;
    if (mitFinger) fingerEntfernen(ungeputzt, weiss);
    const geputzt = block ? buchblockEntfernen(ungeputzt, block) : ungeputzt;
    const { bild: seite, befund } = seiteAufbereiten(geputzt, { farbig: z.farbig, farbigesBlatt: weiss });
    // Einband: nicht aufhellen, nur den Kontrast strecken (farbig).
    if (befund.dunkel) kontrastStrecken(seite);
    const l = leinwand(seite.breite, seite.hoehe);
    l.getContext("2d")!.putImageData(new ImageData(seite.daten, seite.breite, seite.hoehe), 0, 0);
    seiten.push({ bild: await jpeg(l, QUALITAET), breite: seite.breite, hoehe: seite.hoehe, befund });
  }
  return { seiten, hinweis };
}
