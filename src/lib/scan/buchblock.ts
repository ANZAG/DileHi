import { streifen, type Pixel } from "./geometrie";

/** Auf diesem Anteil der Seitenbreite wird von aussen her gesucht. */
const SUCHTIEFE = 0.25;
/** So breit (Anteil der Seitenbreite) ist das Papier neben der Kante ohne jede Linie; zwischen zwei Blättern ist weniger Platz. */
const RUHE = 0.04;
/** So nah am Bildrand (Anteil der Seitenbreite) beginnt der Buchblock; weiter innen ist es eine gedruckte Linie. */
const BEGINN = 0.02;
const BAENDER = 120;
/** Ab diesem Anteil der Helligkeit ist ein Sprung von einem Punkt zum übernächsten eine Linie. */
const SPRUNG = 0.035;
/** So weit (Anteil der Seitenbreite) darf eine Linie von einem Band zum nächsten wandern. */
const WANDERN = 0.004;
/** In so vielen der sechs Bänder ringsum muss eine Linie weiterlaufen; die Körnung des Papiers tut das nicht. */
const FORTSETZUNG = 4;
/** Innen neben der Kante liegt Papier: so hell, gemessen am hellsten im Band. Eine Abbildung ist dunkler. */
const INNEN_PAPIER = 0.85;
/** Papierkanten sind mindestens so hell, gemessen an der Seite daneben; Unterlage und Schatten sind dunkler. */
const AUSSEN_PAPIER = 0.45;
/** Eine einzelne Kante gilt nur, wenn sie auf diesem Anteil der Höhe zu sehen ist; der Rahmen einer Abbildung ist kürzer. */
const DURCHGEHEND = 0.85;
/** Die Seite ist höchstens so viel dunkler als das, was aussen daneben liegt; der graue Grund einer Abbildung ist dunkler. */
const GLEICH_HELL = 0.93;
/** So viel kostet es den Weg der Kante, ein Band weiter um einen Punkt zur Seite zu gehen. */
const SCHRITT_KOSTET = 0.02;
/** Ein Stapel zeigt mindestens so viele Kanten nebeneinander; zwei Striche am Rand kann auch eine Zeichnung haben. */
const STAPEL_KANTEN = 3;
/** Auf so viel der Höhe (Anteil) muss ein Stapel von Kanten zu sehen sein. */
const STAPEL_LANG = 0.12;
/** So viele Bänder ringsum sagen, wo die Kante liegen muss; was weiter abweicht, ist etwas anderes. */
const NACHBARN = 8;
/** Endet der Stapel so viele Bänder vor dem oberen oder unteren Bildrand, reicht er ganz heran. */
const AUSLAUF = 4;
/** Kanten von Blättern laufen nur senkrecht; Schrift und Bilder haben auch waagerechte Kanten, mehr als diesen Anteil. */
const WAAGERECHT = 0.35;
/** Haut ist so viel röter als blau. */
const HAUT = 35;

export interface Buchblock {
  /** Auf welcher Seite des Bildes der Bund nicht ist. */
  aussen: "links" | "rechts";
  /** Je Bildzeile: So viele Punkte vom äusseren Bildrand her gehören nicht zur Seite. */
  tiefe: Float32Array;
}

/**
 * Findet neben der aufgeschlagenen Seite die Kanten der Blätter darunter.
 *
 * In einem dicken Buch liegt neben der Seite ein Stapel Papierkanten, so hell
 * wie die Seite selbst; der Rahmen um das Buch schliesst ihn ein. Zu sehen ist
 * er nur an seinen Linien: Sie laufen dicht an dicht von oben nach unten, und
 * an der Kante der Seite hören sie auf. Liegt nur ein Blatt darunter (Vorsatz),
 * ist es eine einzige Linie über die ganze Höhe.
 *
 * Wo eine Abbildung bis an den Rand reicht, ist die Kante nicht zu erkennen;
 * dort gilt, was die Zeilen darüber und darunter sagen.
 *
 * @param seite Die gerade gezogene Seite, noch nicht aufgehellt.
 * @returns `null`, wenn die Seite bis an den Bildrand reicht.
 */
export function buchblockFinden(seite: Pixel, aussen: "links" | "rechts"): Buchblock | null {
  const { breite: w, hoehe: h, daten: d } = seite;
  const tief = Math.round(w * SUCHTIEFE), ruhe = Math.round(w * RUHE), n = tief + ruhe + 4;
  if (n >= w || h < BAENDER * 4) return null;
  const wandern = Math.max(2, Math.round(w * WANDERN));
  const stelle = (x: number, y: number) => (y * w + (aussen === "links" ? x : w - 1 - x)) * 4;
  const hell = (i: number) => (d[i] * 77 + d[i + 1] * 150 + d[i + 2] * 29) >> 8;
  const bandAnfang = (b: number) => Math.floor((b * h) / BAENDER);

  const helligkeit = new Float32Array(BAENDER * n), sprung = new Float32Array(BAENDER * n);
  const linie = new Uint8Array(BAENDER * n), finger = new Uint8Array(BAENDER), papier = new Float32Array(BAENDER);
  for (let b = 0; b < BAENDER; b++) {
    const y0 = bandAnfang(b), zeilen = bandAnfang(b + 1) - y0, band = helligkeit.subarray(b * n, (b + 1) * n);
    let haut = 0;
    for (let x = 0; x < n; x++) {
      let s = 0, rot = 0;
      for (let y = y0; y < y0 + zeilen; y++) {
        const i = stelle(x, y);
        s += hell(i);
        rot += d[i] - d[i + 2];
      }
      band[x] = s / zeilen;
      if (x < tief && rot / zeilen > HAUT) haut++;
    }
    finger[b] = haut > tief * 0.1 ? 1 : 0;
    papier[b] = Float32Array.from(band).sort()[Math.floor(n * 0.9)];
    for (let x = 2; x < n - 2; x++) {
      sprung[b * n + x] = Math.abs(band[x + 2] - band[x - 2]) / Math.max(40, band[x]);
      if (sprung[b * n + x] > SPRUNG) linie[b * n + x] = 1;
    }
  }
  nurLaufendeLinien();

  const ganz = einzelneKante();
  if (ganz) return { aussen, tiefe: jeZeile(ganz) };
  const stapel = kantenstapel();
  return stapel && { aussen, tiefe: jeZeile(stapel) };

  function nurLaufendeLinien(): void {
    const nahe = new Uint8Array(BAENDER * n);
    for (let b = 0; b < BAENDER; b++) for (let x = 0; x < n; x++) {
      if (linie[b * n + x]) nahe.fill(1, b * n + Math.max(0, x - wandern), b * n + Math.min(n, x + wandern + 1));
    }
    for (let b = 0; b < BAENDER; b++) for (let x = 2; x < n - 2; x++) {
      if (!linie[b * n + x]) continue;
      let z = 0;
      for (const v of [1, 2, 3]) {
        // Am oberen und unteren Rand zählen die Bänder von der anderen Seite doppelt.
        const oben = b - v >= 0 ? b - v : b + v, unten = b + v < BAENDER ? b + v : b - v;
        z += nahe[oben * n + x] + nahe[unten * n + x];
      }
      if (z < FORTSETZUNG) linie[b * n + x] = 0;
    }
  }

  /** Mittlere Helligkeit des Papiers innen neben `x`, oder 0, wenn dort keines liegt. */
  function papierInnen(b: number, x: number): number {
    let s = 0;
    for (let i = x + wandern + 1; i <= x + ruhe; i++) {
      if (linie[b * n + i]) return 0;
      s += helligkeit[b * n + i];
    }
    const mittel = s / (ruhe - wandern);
    return mittel >= INNEN_PAPIER * papier[b] ? mittel : 0;
  }

  /** Liegt bei `x` die Kante der Seite: innen Papier, aussen wieder Papier und nicht die Unterlage? */
  function istKante(b: number, x: number, aussenVon: number): boolean {
    const innen = papierInnen(b, x);
    if (!innen || x - 2 <= aussenVon) return false;
    const daneben = Float32Array.from(helligkeit.subarray(b * n + aussenVon, b * n + x - 2)).sort();
    return daneben[daneben.length >> 1] >= AUSSEN_PAPIER * innen;
  }

  /**
   * Die innerste Linie, die von oben bis unten durchläuft und neben der
   * leeres Papier liegt: die Kante der Seite über einem einzelnen Blatt.
   */
  function einzelneKante(): Float32Array | null {
    const treffer = new Uint8Array(BAENDER * n);
    for (let b = 0; b < BAENDER; b++) {
      if (finger[b]) continue;
      for (let x = tief - 1; x >= 4; x--) {
        if (!linie[b * n + x] || !istKante(b, x, Math.max(0, x - ruhe))) continue;
        let daneben = 0;
        for (let i = Math.max(0, x - ruhe); i < x - 2; i++) daneben += helligkeit[b * n + i];
        if (papierInnen(b, x) >= GLEICH_HELL * (daneben / (x - 2 - Math.max(0, x - ruhe)))) treffer[b * n + x] = 1;
      }
    }
    // Zu jedem Ende der Weg von oben nach unten mit den meisten Treffern;
    // jeder Schritt zur Seite kostet etwas, damit er nur Treffern folgt.
    const punkte = new Float32Array(BAENDER * n), zahl = new Int32Array(BAENDER * n), her = new Int32Array(BAENDER * n);
    for (let b = 0; b < BAENDER; b++) for (let x = 0; x < tief; x++) {
      let von = x, beste = b ? punkte[(b - 1) * n + x] : 0;
      for (let v = 1; b && v <= wandern; v++) for (const q of [x - v, x + v]) {
        if (q < 0 || q >= tief) continue;
        const wert = punkte[(b - 1) * n + q] - v * SCHRITT_KOSTET;
        if (wert > beste) { beste = wert; von = q; }
      }
      const k = b * n + x;
      her[k] = von;
      punkte[k] = beste + treffer[k];
      zahl[k] = (b ? zahl[(b - 1) * n + von] : 0) + treffer[k];
    }
    const noetig = finger.reduce((s, f) => s - f, BAENDER) * DURCHGEHEND;
    for (let ende = tief - 1; ende >= 4; ende--) {
      if (zahl[(BAENDER - 1) * n + ende] < noetig) continue;
      const weg = new Int32Array(BAENDER).fill(-1);
      for (let b = BAENDER - 1, x = ende; b >= 0; b--) { if (treffer[b * n + x]) weg[b] = x; x = her[b * n + x]; }
      // Sonst ist das Ende nur ein Ausläufer neben der Linie.
      if (weg.filter((x) => x > 0).at(-1) === ende) return luekenSchliessen(weg);
    }
    return null;
  }

  /**
   * Viele Linien dicht an dicht vom Bildrand her: Die innerste ist die Kante
   * der Seite. Je Band ist sie bekannt (0: die Seite reicht bis an den Rand)
   * oder nicht (-1: Finger, Abbildung am Rand).
   */
  function kantenstapel(): Float32Array | null {
    const kante = new Int32Array(BAENDER).fill(-1);
    for (let b = 0; b < BAENDER; b++) {
      if (finger[b]) continue;
      let bis = 0, kanten = 0;
      for (let x = 2; x < n - 2 && x - bis <= (bis ? ruhe : w * BEGINN); x++) {
        if (!linie[b * n + x]) continue;
        if (x - bis > 2) kanten++;
        bis = x;
      }
      if (bis === 0) kante[b] = 0;
      else if (bis < tief && kanten >= STAPEL_KANTEN && istKante(b, bis, 0)) kante[b] = bis;
    }
    const einig = kante.map((k, b) => {
      if (k <= 0) return k;
      const ringsum = Array.from(kante.subarray(Math.max(0, b - NACHBARN), b + NACHBARN + 1)).filter((v) => v >= 0).sort((x, y) => x - y);
      return Math.abs(k - ringsum[ringsum.length >> 1]) > 3 * wandern ? -1 : k;
    });
    // Die innerste Linie setzt stellenweise aus; die Nachbarn kennen sie.
    const glatt = einig.map((k, b) => {
      if (k <= 0) return k;
      let m = k;
      for (let j = Math.max(0, b - 2); j <= Math.min(BAENDER - 1, b + 2); j++) if (einig[j] - k <= wandern * Math.abs(j - b) * 2) m = Math.max(m, einig[j]);
      return m;
    });
    const mitStapel = Array.from({ length: BAENDER }, (_, b) => b).filter((b) => glatt[b] > 0);
    if (mitStapel.length < BAENDER * STAPEL_LANG || !nurSenkrecht(mitStapel, glatt)) return null;
    // Das Buch endet meist kurz vor dem oberen und unteren Bildrand.
    for (const b of [...Array(AUSLAUF).keys()]) {
      if (glatt[b] === 0) glatt[b] = -1;
      if (glatt[BAENDER - 1 - b] === 0) glatt[BAENDER - 1 - b] = -1;
    }
    return luekenSchliessen(glatt);
  }

  /** Haben die Linien ausserhalb der Kante nur senkrechte Ränder? */
  function nurSenkrecht(baender: number[], kante: Int32Array): boolean {
    const feld = Math.max(8, Math.round(h / BAENDER));
    let senkrecht = 0, waagerecht = 0;
    for (const b of baender) {
      const bis = kante[b];
      let s = 0;
      for (let x = 2; x <= bis; x++) s += sprung[b * n + x];
      senkrecht += s / bis;
      const y0 = Math.max(2, bandAnfang(b)), y1 = Math.min(h - 2, bandAnfang(b + 1));
      let q = 0, zahl = 0;
      for (let x0 = 0; x0 + feld <= bis; x0 += feld) {
        const mittel = (y: number) => {
          let m = 0;
          for (let x = x0; x < x0 + feld; x++) m += hell(stelle(x, y));
          return m / feld;
        };
        for (let y = y0; y < y1; y += 4) { q += Math.abs(mittel(y + 2) - mittel(y - 2)) / Math.max(40, mittel(y)); zahl++; }
      }
      waagerecht += zahl ? q / zahl : 0;
    }
    return waagerecht < senkrecht * WAAGERECHT;
  }

  function jeZeile(bandTiefe: Float32Array): Float32Array {
    const aus = new Float32Array(h);
    for (let y = 0; y < h; y++) {
      const b = Math.max(0, Math.min(BAENDER - 1, ((y + 0.5) * BAENDER) / h - 0.5)), b0 = Math.floor(b), b1 = Math.min(BAENDER - 1, b0 + 1);
      const t = bandTiefe[b0] && bandTiefe[b1] ? bandTiefe[b0] + (bandTiefe[b1] - bandTiefe[b0]) * (b - b0) : bandTiefe[Math.round(b)];
      // Die Kante selbst wirft einen schmalen Schatten auf die Seite.
      aus[y] = t ? t + 3 : 0;
    }
    return aus;
  }
}

/** Bänder ohne Wert (-1) bekommen einen zwischen ihren Nachbarn, am Anfang und Ende den des nächsten. */
function luekenSchliessen(werte: Int32Array): Float32Array {
  const aus = new Float32Array(werte.length);
  let davor = -1;
  for (let i = 0; i <= werte.length; i++) {
    if (i < werte.length && werte[i] < 0) continue;
    for (let j = davor + 1; j < i; j++) {
      aus[j] = davor < 0 ? werte[i] ?? 0 : i === werte.length ? werte[davor] : werte[davor] + ((werte[i] - werte[davor]) * (j - davor)) / (i - davor);
    }
    if (i < werte.length) aus[i] = werte[i];
    davor = i;
  }
  return aus;
}

/**
 * Nimmt den Buchblock weg: Was neben der Seite liegt, bekommt die Farbe des
 * Papiers daneben, und der Rand wird bis dahin abgeschnitten.
 */
export function buchblockEntfernen(seite: Pixel, block: Buchblock): Pixel {
  const { breite: w, hoehe: h, daten: d } = seite;
  const links = block.aussen === "links";
  const stelle = (x: number, y: number) => (y * w + (links ? x : w - 1 - x)) * 4;
  const neben = Math.max(4, Math.round(w * 0.015));
  for (let y = 0; y < h; y++) {
    const bis = Math.ceil(block.tiefe[y]);
    if (!bis) continue;
    const farbe = [0, 0, 0];
    for (let x = bis; x < bis + neben; x++) for (let c = 0; c < 3; c++) farbe[c] += d[stelle(x, y) + c];
    for (let x = 0; x < bis; x++) for (let c = 0; c < 3; c++) d[stelle(x, y) + c] = farbe[c] / neben;
  }
  const sortiert = Array.from(block.tiefe).sort((a, b) => a - b);
  // Wo die Kante weiter aussen liegt, ist bis hierher nur leeres Papier.
  const schnitt = Math.floor(Math.min(sortiert[sortiert.length >> 1], sortiert[Math.floor(sortiert.length * 0.1)] + (w * RUHE) / 2));
  if (schnitt < 1) return seite;
  return links ? streifen(seite, schnitt, w) : streifen(seite, 0, w - schnitt);
}
