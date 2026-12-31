import { inPixel, viereckDrehenUm, zielGroesse, type Drehung, type Pixel, type Viereck } from "./geometrie";
import { leinwandFreigeben } from "./leinwand";
import { abstandVierecke, seitenFinden } from "./seitenFinden";
import type { Zuschnitt } from "./verarbeitungKern";

/** Das ganze Bild als Viereck. */
export const GANZES_BILD: Viereck = [{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 1, y: 1 }, { x: 0, y: 1 }];

/** Eine aufgeschlagene Doppelseite ist breiter als hoch; darunter liegt sie im Foto auf der Seite. */
const DOPPELSEITE_MIN = 0.85;

/** So weit neben der Bildmitte liegt im Querformat keine ganze Doppelseite mehr, sondern eine einzelne Seite. */
const NEBEN_DER_MITTE = 0.12;

/** So weit können die Ecken zweier Rahmen auseinander liegen, die zwei Geräte im selben Foto gefunden haben. */
const DERSELBE_RAHMEN = 0.06;
/** So genau stimmt dabei die Mitte eines Randes überein. */
const DERSELBE_RAND = 0.02;

/** Auf diese Kantenlänge verkleinert wird das Buch gesucht, wie in der Vorschau der Kamera. */
const SUCHKANTE = 800;

/** Wie das Buch in einem Foto liegt. */
export interface BuchLage {
  viereck: Viereck;
  /** So weit ist das Foto zu drehen, damit das Buch aufrecht liegt; `viereck` gehört zum gedrehten Foto. */
  drehung: Drehung;
}

/**
 * Liegt eine Doppelseite im Foto auf der Seite?
 *
 * @param viereck Rand des Buches in Anteilen des Bildes.
 */
export function liegtAufDerSeite(viereck: Viereck, breite: number, hoehe: number): boolean {
  const g = zielGroesse(inPixel(viereck, breite, hoehe));
  return g.breite < g.hoehe * DOPPELSEITE_MIN;
}

/**
 * Die Drehung, die eine Kamera ins JPEG geschrieben hat (EXIF, Feld 0x0112).
 * Der Browser wendet sie beim Öffnen an.
 *
 * @param kopf Der Anfang der Datei.
 * @returns Grad im Uhrzeigersinn, 0 ohne Angabe.
 */
export function exifDrehung(kopf: DataView): Drehung {
  if (kopf.byteLength < 4 || kopf.getUint16(0) !== 0xffd8) return 0;
  for (let i = 2; i + 4 <= kopf.byteLength; i += 2 + kopf.getUint16(i + 2)) {
    const marke = kopf.getUint16(i);
    if (marke >> 8 !== 0xff || marke === 0xffda) return 0;
    if (marke !== 0xffe1 || i + 18 > kopf.byteLength || kopf.getUint32(i + 4) !== 0x45786966) continue;
    const tiff = i + 10;
    const klein = kopf.getUint16(tiff) === 0x4949;
    const ifd = tiff + kopf.getUint32(tiff + 4, klein);
    if (ifd + 2 > kopf.byteLength) return 0;
    const felder = kopf.getUint16(ifd, klein);
    for (let f = 0, p = ifd + 2; f < felder && p + 12 <= kopf.byteLength; f++, p += 12) {
      if (kopf.getUint16(p, klein) !== 0x0112) continue;
      const wert = kopf.getUint16(p + 8, klein);
      return wert === 3 ? 180 : wert === 6 ? 90 : wert === 8 ? 270 : 0;
    }
    return 0;
  }
  return 0;
}

/** Das Foto verkleinert und gedreht als Bildpunkte. */
function verkleinert(bmp: ImageBitmap, grad: Drehung): Pixel {
  const f = Math.min(1, SUCHKANTE / Math.max(bmp.width, bmp.height));
  const quer = grad === 90 || grad === 270;
  const b = Math.max(1, Math.round(bmp.width * f)), h = Math.max(1, Math.round(bmp.height * f));
  const c = document.createElement("canvas");
  c.width = quer ? h : b;
  c.height = quer ? b : h;
  const ctx = c.getContext("2d", { willReadFrequently: true })!;
  ctx.translate(c.width / 2, c.height / 2);
  ctx.rotate((grad * Math.PI) / 180);
  ctx.drawImage(bmp, -b / 2, -h / 2, b, h);
  const pixel = { breite: c.width, hoehe: c.height, daten: ctx.getImageData(0, 0, c.width, c.height).data };
  leinwandFreigeben(c);
  return pixel;
}

/**
 * Ist auf einem quer aufgenommenen Foto nur eine der beiden Seiten gefunden?
 *
 * Ihr Rahmen ist hochkant wie der eines liegenden Buches, sitzt aber neben
 * der Bildmitte. Gedreht und geteilt würde aus der einen Seite zwei halbe.
 */
export function nurEineSeite(viereck: Viereck, breite: number, hoehe: number): boolean {
  if (breite <= hoehe || !liegtAufDerSeite(viereck, breite, hoehe)) return false;
  return Math.abs(viereck.reduce((s, p) => s + p.x, 0) / 4 - 0.5) > NEBEN_DER_MITTE;
}

/** Was in einem Foto gefunden wurde, mit dem, was zum Vergleich mit einem früheren Zuschnitt nötig ist. */
export interface BuchFund extends BuchLage {
  /** Das Foto ist breiter als hoch. */
  querformat: boolean;
  /** Der engere Rahmen ohne farbige Abbildungen am Rand oder ohne Einband, wenn der Rahmen um sie erweitert ist. */
  vorher?: Viereck;
}

async function suchen(foto: Blob, doppel: boolean): Promise<BuchFund> {
  const bmp = await createImageBitmap(foto);
  try {
    const klein = verkleinert(bmp, 0);
    let vorher: Viereck | undefined;
    const viereck = seitenFinden(klein, { doppel, erweitert: (v) => { vorher = v; } });
    const aufrecht: BuchFund = { viereck: viereck ?? GANZES_BILD, drehung: 0, querformat: klein.breite > klein.hoehe, vorher };
    if (!doppel || !liegtAufDerSeite(aufrecht.viereck, klein.breite, klein.hoehe)) return aufrecht;
    if (nurEineSeite(aufrecht.viereck, klein.breite, klein.hoehe)) return { ...aufrecht, viereck: GANZES_BILD };
    const kamera = exifDrehung(new DataView(await foto.slice(0, 65536).arrayBuffer()));
    const drehung: Drehung = kamera === 90 ? 270 : 90;
    const gedreht = verkleinert(bmp, drehung);
    const neu = seitenFinden(gedreht, { doppel });
    const liegend = { drehung, querformat: aufrecht.querformat };
    if (neu && !liegtAufDerSeite(neu, gedreht.breite, gedreht.hoehe)) return { ...liegend, viereck: neu };
    return viereck ? { ...liegend, viereck: viereckDrehenUm(viereck, drehung) } : aufrecht;
  } finally {
    bmp.close();
  }
}

/**
 * Das Buch in einem Foto suchen und erkennen, ob es auf der Seite liegt.
 *
 * Hält man das Handy flach über das Buch, rät es beim Speichern, wo oben
 * ist, und liegt manchmal um 90° daneben. Eine Doppelseite würde dann quer
 * zum Bund geteilt. Verrät ihre Form den Irrtum, wird die Drehung der Kamera
 * zurückgenommen; ob das Buch danach auf dem Kopf steht, prüft der Scanner
 * wie bei jeder Aufnahme an der Schrift.
 *
 * @param doppel Auf dem Foto ist eine Doppelseite.
 * @returns Ohne erkannten Rand das ganze Bild.
 */
export async function buchImFoto(foto: Blob, doppel: boolean): Promise<BuchLage> {
  const { viereck, drehung } = await suchen(foto, doppel).catch((): BuchLage => ({ viereck: GANZES_BILD, drehung: 0 }));
  return { viereck, drehung };
}

/** Zeigt der alte Zuschnitt nur einen Teil des hellen Bildes auf einem Einband? */
function nurBildDesEinbands(alt: Zuschnitt, fund: BuchFund): boolean {
  if (!fund.vorher) return false;
  const bild = viereckDrehenUm(fund.vorher, alt.drehung);
  const xs = bild.map((p) => p.x), ys = bild.map((p) => p.y);
  const drin = (v: number, werte: number[]) => v >= Math.min(...werte) - DERSELBE_RAHMEN && v <= Math.max(...werte) + DERSELBE_RAHMEN;
  return alt.viereck.every((p) => drin(p.x, xs) && drin(p.y, ys));
}

/**
 * Gilt für eine Aufnahme, die schon zugeschnitten ist, jetzt ein anderer Zuschnitt?
 *
 * Ein Rahmen, der nicht vom Scanner stammt, ist von Hand gezogen und bleibt.
 *
 * @param gerichtet Die Seiten sind nach dem Zuschneiden noch einmal gedreht worden.
 */
export function zuschnittVeraltet(alt: Zuschnitt, gerichtet: boolean, fund: BuchFund): boolean {
  if (!alt.doppelseite) return nurBildDesEinbands(alt, fund);
  // Im Querformat hochkant geteilt: Da war nur eine der beiden Seiten gefunden.
  if (fund.querformat && fund.drehung === 0 && (alt.drehung === 90 || alt.drehung === 270)) return true;
  if (fund.drehung !== 0) return alt.drehung === 0 && !gerichtet;
  if (!fund.vorher) return false;
  const vorher = viereckDrehenUm(fund.vorher, alt.drehung), neu = viereckDrehenUm(fund.viereck, alt.drehung);
  if (abstandVierecke(vorher, alt.viereck) >= DERSELBE_RAHMEN) return false;
  const versatz = (a: Viereck, b: Viereck, i: number) => {
    const j = (i + 1) % 4;
    return Math.hypot(a[i].x + a[j].x - b[i].x - b[j].x, a[i].y + a[j].y - b[i].y - b[j].y) / 2;
  };
  return [0, 1, 2, 3].some((i) => versatz(vorher, neu, i) > DERSELBE_RAND && versatz(vorher, alt.viereck, i) < DERSELBE_RAND);
}

/**
 * Sucht das Buch einer schon zugeschnittenen Aufnahme noch einmal.
 *
 * @param gerichtet Siehe `zuschnittVeraltet`.
 * @returns Die neue Lage, oder `null`, wenn der Zuschnitt bleiben soll.
 */
export async function neuAusschneiden(foto: Blob, alt: Zuschnitt, gerichtet: boolean): Promise<BuchLage | null> {
  const fund = await suchen(foto, alt.doppelseite).catch(() => null);
  return fund && zuschnittVeraltet(alt, gerichtet, fund) ? { viereck: fund.viereck, drehung: fund.drehung } : null;
}
