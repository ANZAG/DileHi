import { viereckAusAnzeige, viereckZurAnzeige, type Drehung, type Punkt, type Viereck } from "./geometrie";
import type { Zuschnitt } from "./verarbeitungKern";

/**
 * Bringt ein Foto mit dem Videobild zur Deckung, das im selben Moment entstand.
 *
 * Der Rahmen ums Buch gehört zum Videobild. Ein Foto derselben Kamera zeigt
 * aber oft einen anderen Ausschnitt (4:3 statt 16:9, ohne den Rand, den die
 * Bildstabilisierung abschneidet) oder steht gedreht, und keine Schnittstelle
 * des Browsers sagt, um wie viel. Deshalb wird es an den Bildern selbst
 * gemessen. Passen sie nicht zusammen, gibt es kein Ergebnis – dann ist das
 * Videobild die sichere Wahl.
 *
 * Ohne Browser, deshalb prüfbar.
 */

/** Ein kleines Graubild, ein Wert (0…255) je Punkt. */
export interface Graubild {
  breite: number;
  hoehe: number;
  daten: ArrayLike<number>;
}

/** Wo das Videobild im Foto liegt. */
export interface Fotolage {
  /** So weit muss das Foto im Uhrzeigersinn gedreht werden, damit es steht wie das Videobild. */
  drehung: Drehung;
  /** Das Videobild als Ausschnitt des gedrehten Fotos (Anteile; unter 0 oder über 1: ragt hinaus). */
  links: number;
  oben: number;
  breite: number;
  hoehe: number;
  /** Ähnlichkeit der beiden Bilder, −1…1. */
  guete: number;
}

/** Lange Seite der Bilder, die `fotolageFinden` bekommt; mehr macht es nur langsamer. */
export const FOTOLAGE_KANTE = 240;

const GROB_KANTE = 48;
const MINDEST_GUETE = 0.8;
/** Bilder fast ohne Zeichnung (Deckel auf der Linse, leere Wand) sagen nichts über die Lage. */
const MINDEST_STREUUNG = 3;
/** So weit darf der Rahmen über das Foto hinausragen, bevor ein Stück Buch fehlte. */
const UEBERSTAND = 0.01;

/** Auf eine lange Seite von `kante` Punkten verkleinern, als Mittel über die Felder. */
function verkleinern(b: Graubild, kante: number): Graubild {
  const f = kante / Math.max(b.breite, b.hoehe);
  if (f >= 1) return b;
  const breite = Math.max(1, Math.round(b.breite * f));
  const hoehe = Math.max(1, Math.round(b.hoehe * f));
  // Angeschnittene Punkte zählen anteilig, sonst verschiebt sich das Bild um bis zu einen halben Punkt.
  const felder = (von: number, nach: number) => Array.from({ length: nach }, (_, i) => {
    const a = (i * von) / nach;
    const e = ((i + 1) * von) / nach;
    const start = Math.floor(a);
    const gewichte = Array.from({ length: Math.min(von, Math.ceil(e)) - start }, (_, k) => (Math.min(e, start + k + 1) - Math.max(a, start + k)) / (e - a));
    return { start, gewichte };
  });
  const spalten = felder(b.breite, breite);
  const zeilen = felder(b.hoehe, hoehe);
  const schmal = new Float32Array(breite * b.hoehe);
  for (let y = 0; y < b.hoehe; y++) {
    spalten.forEach(({ start, gewichte }, x) => {
      let s = 0;
      for (let k = 0; k < gewichte.length; k++) s += b.daten[y * b.breite + start + k] * gewichte[k];
      schmal[y * breite + x] = s;
    });
  }
  const daten = new Float32Array(breite * hoehe);
  zeilen.forEach(({ start, gewichte }, y) => {
    for (let x = 0; x < breite; x++) {
      let s = 0;
      for (let k = 0; k < gewichte.length; k++) s += schmal[(start + k) * breite + x] * gewichte[k];
      daten[y * breite + x] = s;
    }
  });
  return { breite, hoehe, daten };
}

/** Im Uhrzeigersinn drehen. */
function grauDrehen(b: Graubild, grad: Drehung): Graubild {
  if (grad === 0) return b;
  const quer = grad !== 180;
  const breite = quer ? b.hoehe : b.breite;
  const hoehe = quer ? b.breite : b.hoehe;
  const daten = new Float32Array(breite * hoehe);
  for (let y = 0; y < b.hoehe; y++) {
    for (let x = 0; x < b.breite; x++) {
      const nx = grad === 90 ? b.hoehe - 1 - y : grad === 180 ? b.breite - 1 - x : y;
      const ny = grad === 90 ? x : grad === 180 ? b.hoehe - 1 - y : b.breite - 1 - x;
      daten[ny * breite + nx] = b.daten[y * b.breite + x];
    }
  }
  return { breite, hoehe, daten };
}

/** Lage als Mitte und Grösse; 1 heisst: der grösste Ausschnitt im Format des Videobilds, der ins Foto passt. */
interface Versuch { x: number; y: number; groesse: number }

/**
 * Wie ähnlich sind sich Videobild und Ausschnitt? Gemessen wird die
 * Korrelation, denn Foto und Video sind verschieden hell und kontrastreich.
 */
function aehnlichkeit(video: Graubild, foto: Graubild, breite: number, hoehe: number, v: Versuch): number {
  const b = breite * v.groesse;
  const h = hoehe * v.groesse;
  const links = v.x - b / 2;
  const oben = v.y - h / 2;
  let n = 0, sv = 0, sf = 0, svv = 0, sff = 0, svf = 0;
  for (let y = 0; y < video.hoehe; y++) {
    const fy = (oben + ((y + 0.5) / video.hoehe) * h) * foto.hoehe - 0.5;
    if (fy < 0 || fy > foto.hoehe - 1) continue;
    const y0 = Math.min(foto.hoehe - 2, Math.floor(fy));
    const ay = fy - y0;
    for (let x = 0; x < video.breite; x++) {
      const fx = (links + ((x + 0.5) / video.breite) * b) * foto.breite - 0.5;
      if (fx < 0 || fx > foto.breite - 1) continue;
      const x0 = Math.min(foto.breite - 2, Math.floor(fx));
      const ax = fx - x0;
      const i = y0 * foto.breite + x0;
      const f = (foto.daten[i] * (1 - ax) + foto.daten[i + 1] * ax) * (1 - ay)
        + (foto.daten[i + foto.breite] * (1 - ax) + foto.daten[i + foto.breite + 1] * ax) * ay;
      const w = video.daten[y * video.breite + x];
      n++; sv += w; sf += f; svv += w * w; sff += f * f; svf += w * f;
    }
  }
  if (n < video.breite * video.hoehe * 0.8) return -1;
  const vv = svv / n - (sv / n) ** 2;
  const ff = sff / n - (sf / n) ** 2;
  if (vv < MINDEST_STREUUNG ** 2 || ff < MINDEST_STREUUNG ** 2) return -1;
  return (svf / n - (sv / n) * (sf / n)) / Math.sqrt(vv * ff);
}

/**
 * Sucht das Videobild im Foto.
 *
 * @returns Die Lage, oder `null`, wenn die Bilder nicht sicher zusammenpassen
 *          (dazwischen umgeblättert, Hand im Bild, andere Linse).
 */
export function fotolageFinden(video: Graubild, foto: Graubild): Fotolage | null {
  if (Math.min(video.breite, video.hoehe, foto.breite, foto.hoehe) < 8) return null;
  const videoGrob = verkleinern(video, GROB_KANTE);
  const fotoGrob = verkleinern(foto, GROB_KANTE);

  let bestes: { drehung: Drehung; breite: number; hoehe: number; v: Versuch; wert: number } | null = null;
  for (const drehung of [0, 90, 180, 270] as const) {
    const f = grauDrehen(fotoGrob, drehung);
    // Aus den vollen Massen: Die der verkleinerten Bilder sind zu grob gerundet.
    const fotoFormat = drehung % 180 ? foto.hoehe / foto.breite : foto.breite / foto.hoehe;
    const verhaeltnis = (video.breite / video.hoehe) / fotoFormat;
    const breite = Math.min(1, verhaeltnis);
    const hoehe = Math.min(1, 1 / verhaeltnis);
    for (let g = 12; g <= 23; g++) {
      for (let sy = -4; sy <= 4; sy++) {
        for (let sx = -4; sx <= 4; sx++) {
          const v = { x: 0.5 + sx * 0.025, y: 0.5 + sy * 0.025, groesse: g * 0.05 };
          const wert = aehnlichkeit(videoGrob, f, breite, hoehe, v);
          if (!bestes || wert > bestes.wert) bestes = { drehung, breite, hoehe, v, wert };
        }
      }
    }
  }
  if (!bestes || bestes.wert < MINDEST_GUETE * 0.75) return null;

  const videoFein = verkleinern(video, FOTOLAGE_KANTE / 2);
  const fotoFein = grauDrehen(verkleinern(foto, FOTOLAGE_KANTE), bestes.drehung);
  const { breite, hoehe } = bestes;
  let v = bestes.v;
  let wert = aehnlichkeit(videoFein, fotoFein, breite, hoehe, v);
  for (let schritt = 0.0125; schritt > 0.0005; ) {
    let besser: Versuch | null = null;
    for (const [dx, dy, dg] of [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]]) {
      const n = { x: v.x + dx * schritt, y: v.y + dy * schritt, groesse: v.groesse + 2 * dg * schritt };
      const w = aehnlichkeit(videoFein, fotoFein, breite, hoehe, n);
      if (w > wert) { wert = w; besser = n; }
    }
    if (besser) v = besser;
    else schritt /= 2;
  }
  if (wert < MINDEST_GUETE) return null;
  return {
    drehung: bestes.drehung,
    links: v.x - (breite * v.groesse) / 2,
    oben: v.y - (hoehe * v.groesse) / 2,
    breite: breite * v.groesse,
    hoehe: hoehe * v.groesse,
    guete: wert,
  };
}

/**
 * Überträgt den Zuschnitt vom Videobild auf das Foto.
 *
 * @returns Der Zuschnitt fürs Foto, oder `null`, wenn der Rahmen über das
 *          Foto hinausragt – dort fehlte ein Stück vom Buch.
 */
export function zuschnittZumFoto(z: Zuschnitt, lage: Fotolage): Zuschnitt | null {
  const ragtHinaus = (p: Punkt) => Math.min(p.x, p.y) < -UEBERSTAND || Math.max(p.x, p.y) > 1 + UEBERSTAND;
  const imBild = (n: number) => Math.min(1, Math.max(0, n));
  const punkte = viereckZurAnzeige(z.viereck, z.drehung)
    .map((p) => ({ x: lage.links + p.x * lage.breite, y: lage.oben + p.y * lage.hoehe }));
  if (punkte.some(ragtHinaus)) return null;
  const imFoto = punkte.map((p) => ({ x: imBild(p.x), y: imBild(p.y) })) as Viereck;
  return {
    ...z,
    drehung: ((z.drehung + lage.drehung) % 360) as Drehung,
    viereck: viereckAusAnzeige(imFoto, z.drehung),
  };
}
