import type { Pixel, Viereck } from "./geometrie";

/**
 * Bausteine für die Buchsuche auf einem kleinen Raster (seitenFinden.ts,
 * hellerTisch.ts): Masken glätten, Flächen sammeln, aus einer Fläche ein
 * Viereck machen. Eine Maske hat je Feld eine 1 oder 0.
 */

/** Feinheit des Rasters: etwa so viele Felder auf der langen Bildseite. */
const FELDER = 200;

/** Ein Bild als Raster: je Feld die mittlere Farbe, drei Werte 0…255. */
export interface Raster {
  w: number;
  h: number;
  farbe: Float64Array;
}

/**
 * Je Rasterfeld der Mittelwert: Ein einzelner Bildpunkt träfe auf einer
 * eng bedruckten Seite oft Schrift, und die Seite zerfiele in Streifen.
 */
export function rastern(bild: Pixel): Raster {
  const schritt = Math.max(1, Math.round(Math.max(bild.breite, bild.hoehe) / FELDER));
  const w = Math.floor(bild.breite / schritt);
  const h = Math.floor(bild.hoehe / schritt);
  const farbe = new Float64Array(w * h * 3);
  const d = bild.daten;
  for (let y = 0; y < h * schritt; y++) {
    const zeile = ((y / schritt) | 0) * w;
    for (let x = 0; x < w * schritt; x++) {
      const i = (y * bild.breite + x) * 4;
      const k = (zeile + ((x / schritt) | 0)) * 3;
      farbe[k] += d[i];
      farbe[k + 1] += d[i + 1];
      farbe[k + 2] += d[i + 2];
    }
  }
  const n = schritt * schritt;
  for (let k = 0; k < farbe.length; k++) farbe[k] /= n;
  return { w, h, farbe };
}

export function wachsen(m: Uint8Array, w: number, h: number): Uint8Array {
  const aus = new Uint8Array(m.length);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const k = y * w + x;
    aus[k] = m[k] || (x > 0 && m[k - 1]) || (x < w - 1 && m[k + 1]) || (y > 0 && m[k - w]) || (y < h - 1 && m[k + w]) ? 1 : 0;
  }
  return aus;
}

export function schrumpfen(m: Uint8Array, w: number, h: number): Uint8Array {
  const aus = new Uint8Array(m.length);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const k = y * w + x;
    // Am Bildrand zählt nur, was im Bild liegt – sonst verlöre jede Fläche
    // ihre äusserste Reihe und wüsste nicht mehr, dass sie am Rand liegt.
    aus[k] = m[k] && (x === 0 || m[k - 1]) && (x === w - 1 || m[k + 1]) && (y === 0 || m[k - w]) && (y === h - 1 || m[k + w]) ? 1 : 0;
  }
  return aus;
}

export interface Flaeche {
  zahl: number;
  x0: number; y0: number; x1: number; y1: number;
  punkte: number[];
}

/** Alle zusammenhängenden Flächen der Maske. */
export function flaechen(m: Uint8Array, w: number, h: number): { marke: Int32Array; liste: Flaeche[] } {
  const marke = new Int32Array(w * h).fill(-1);
  const liste: Flaeche[] = [];
  for (let s = 0; s < m.length; s++) {
    if (!m[s] || marke[s] >= 0) continue;
    const f: Flaeche = { zahl: 0, x0: w, y0: h, x1: 0, y1: 0, punkte: [] };
    const nr = liste.length;
    const offen = [s];
    marke[s] = nr;
    while (offen.length) {
      const k = offen.pop()!;
      const x = k % w, y = (k - x) / w;
      f.zahl++;
      f.punkte.push(k);
      if (x < f.x0) f.x0 = x;
      if (x > f.x1) f.x1 = x;
      if (y < f.y0) f.y0 = y;
      if (y > f.y1) f.y1 = y;
      if (x > 0 && m[k - 1] && marke[k - 1] < 0) { marke[k - 1] = nr; offen.push(k - 1); }
      if (x < w - 1 && m[k + 1] && marke[k + 1] < 0) { marke[k + 1] = nr; offen.push(k + 1); }
      if (y > 0 && m[k - w] && marke[k - w] < 0) { marke[k - w] = nr; offen.push(k - w); }
      if (y < h - 1 && m[k + w] && marke[k + w] < 0) { marke[k + w] = nr; offen.push(k + w); }
    }
    liste.push(f);
  }
  return { marke, liste };
}

export function maskeAus(punkte: number[], n: number): Uint8Array {
  const m = new Uint8Array(n);
  for (const k of punkte) m[k] = 1;
  return m;
}

/**
 * Aus den Rasterfeldern einer Fläche das Viereck – oder null, wenn die
 * Fläche kein glaubhaftes Buch ist (winzig, riesig, an zwei Bildrändern,
 * zerfranst).
 */
export function viereckAusFeldern(punkte: number[], w: number, h: number, name: string, p: (s: string) => void, fuelltDasBild = false): Viereck | null {
  let zahl = 0;
  // Ein Bildrand gilt als berührt, wenn die Fläche auf mindestens 15 %
  // seiner Länge an ihm liegt – eine einzelne Ecke oder ein Zipfel zählt nicht.
  const am = { l: 0, r: 0, o: 0, u: 0 };
  for (const k of punkte) {
    const x = k % w, y = (k - x) / w;
    zahl++;
    if (x === 0) am.l++;
    if (x === w - 1) am.r++;
    if (y === 0) am.o++;
    if (y === h - 1) am.u++;
  }
  const raender = new Set<string>();
  if (am.l >= h * 0.15) raender.add("l");
  if (am.r >= h * 0.15) raender.add("r");
  if (am.o >= w * 0.15) raender.add("o");
  if (am.u >= w * 0.15) raender.add("u");
  const anteil = zahl / (w * h);
  // Zu klein: ein Lichtfleck. Zu gross oder an drei Bildrändern: eher die
  // Unterlage – dann lieber von Hand. An zwei Rändern darf das Buch liegen:
  // Wer das Bild mit dem Buch füllt, stösst leicht links und rechts an.
  p(`${name}: ${zahl} Felder, Anteil ${anteil.toFixed(2)}, Ränder ${[...raender].join("")}`);
  if (anteil < 0.04 || anteil > (fuelltDasBild ? 0.95 : 0.9) || raender.size > (fuelltDasBild ? 3 : 2)) return null;

  // Die Ecken: Schnittpunkte der vier Kanten. Jede Kante ist eine Gerade
  // durch den Rand der Fläche (links: der linke Rand jeder Zeile …), robust
  // gefunden – eine Abbildung, die ein Stück der Fläche fehlen lässt, zieht
  // den Rand dort nach innen, aber die meisten Randpunkte liegen trotzdem
  // auf der Kante. Die äussersten Punkte der Fläche taugen dafür nicht:
  // Fehlt eine Ecke, springt der Rahmen nach innen.
  const links = new Int32Array(h).fill(w), rechts = new Int32Array(h).fill(-1);
  const oben = new Int32Array(w).fill(h), unten = new Int32Array(w).fill(-1);
  for (const k of punkte) {
    const x = k % w, y = (k - x) / w;
    if (x < links[y]) links[y] = x;
    if (x > rechts[y]) rechts[y] = x;
    if (y < oben[x]) oben[x] = y;
    if (y > unten[x]) unten[x] = y;
  }
  const zeilen = (a: Int32Array, leer: number) => [...a].flatMap((v, i) => (v === leer ? [] : [[i, v] as [number, number]]));
  const kL = kante(zeilen(links, w));
  const kR = kante(zeilen(rechts, -1));
  const kO = kante(zeilen(oben, h));
  const kU = kante(zeilen(unten, -1));
  p(`Kanten: ${[kL, kR, kO, kU].map((k) => (k ? k.anteil.toFixed(2) : "–")).join(" ")}`);
  if (!kL || !kR || !kO || !kU) return null;
  // links/rechts: x = a·y + b; oben/unten: y = a·x + b
  const schnitt = (senk: Kante, waag: Kante) => {
    // x = s.a·y + s.b, y = w.a·x + w.b
    const y = (waag.a * senk.b + waag.b) / (1 - waag.a * senk.a);
    return { x: senk.a * y + senk.b, y };
  };
  const ecken = [schnitt(kL, kO), schnitt(kR, kO), schnitt(kR, kU), schnitt(kL, kU)];

  let doppelteFlaeche = 0;
  for (let i = 0; i < 4; i++) {
    const a = ecken[i], b = ecken[(i + 1) % 4];
    doppelteFlaeche += a.x * b.y - b.x * a.y;
  }
  const viereckFlaeche = Math.abs(doppelteFlaeche) / 2;
  // Die Fläche muss ihr Viereck gut füllen (eine Abbildung darf fehlen) und
  // darf kaum darüber hinausragen.
  p(`Füllung ${(zahl / viereckFlaeche).toFixed(2)}`);
  if (viereckFlaeche <= 0 || zahl / viereckFlaeche < 0.6 || zahl / viereckFlaeche > 1.15) return null;
  // Ein Buch ist auch schräg fotografiert fast ein Rechteck und kein schmaler Streifen;
  // sonst ist es ein Schatten oder nur ein Stück der Seite.
  const [o, r, u, l] = ecken.map((e, i) => Math.hypot(e.x - ecken[(i + 1) % 4].x, e.y - ecken[(i + 1) % 4].y));
  const seiten = [Math.min(o, u) / Math.max(o, u), Math.min(l, r) / Math.max(l, r), (o + u) / (l + r), (l + r) / (o + u)];
  p(`Seitenverhältnisse ${seiten.map((s) => s.toFixed(2)).join(" ")}`);
  if (seiten[0] < 0.7 || seiten[1] < 0.7 || seiten[2] < 0.4 || seiten[3] < 0.4) return null;
  if (ecken.some((e) => e.x < -w * 0.05 || e.x > w * 1.05 || e.y < -h * 0.05 || e.y > h * 1.05)) return null;

  // Etwas Luft nach aussen, damit kein Rand abgeschnitten wird.
  const mx = (ecken[0].x + ecken[1].x + ecken[2].x + ecken[3].x) / 4;
  const my = (ecken[0].y + ecken[1].y + ecken[2].y + ecken[3].y) / 4;
  const ecke = (e: { x: number; y: number }) => {
    const x = mx + (e.x + 0.5 - mx) * 1.04;
    const y = my + (e.y + 0.5 - my) * 1.04;
    return { x: Math.max(0, Math.min(1, x / w)), y: Math.max(0, Math.min(1, y / h)) };
  };
  return [ecke(ecken[0]), ecke(ecken[1]), ecke(ecken[2]), ecke(ecken[3])];
}

interface Kante {
  /** Wert = a · Lage + b (links/rechts: x über y; oben/unten: y über x). */
  a: number;
  b: number;
  /** Anteil der Randpunkte auf der Geraden. */
  anteil: number;
}

/**
 * Eine Gerade durch Randpunkte [Lage, Wert], die möglichst viele trifft
 * (RANSAC, mit festem Zufall – dasselbe Bild gibt dasselbe Ergebnis).
 * Höchstens 45° schräg; mindestens ein Viertel der Punkte muss passen.
 */
function kante(punkte: [number, number][]): Kante | null {
  if (punkte.length < 6) return null;
  let zufall = 12345;
  const naechste = () => (zufall = (zufall * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
  const toleranz = 1.5;
  let beste: { a: number; b: number; zahl: number } | null = null;
  for (let i = 0; i < 250; i++) {
    const p = punkte[Math.floor(naechste() * punkte.length)];
    const q = punkte[Math.floor(naechste() * punkte.length)];
    if (Math.abs(p[0] - q[0]) < punkte.length * 0.2) continue;
    const a = (q[1] - p[1]) / (q[0] - p[0]);
    if (Math.abs(a) > 1) continue;
    const b = p[1] - a * p[0];
    let zahl = 0;
    for (const [l, v] of punkte) if (Math.abs(v - (a * l + b)) <= toleranz) zahl++;
    if (!beste || zahl > beste.zahl) beste = { a, b, zahl };
  }
  if (!beste || beste.zahl < punkte.length * 0.25) return null;
  // Nachrechnen mit allen passenden Punkten (kleinste Quadrate).
  let n = 0, sl = 0, sv = 0, sll = 0, slv = 0;
  for (const [l, v] of punkte) {
    if (Math.abs(v - (beste.a * l + beste.b)) > toleranz) continue;
    n++; sl += l; sv += v; sll += l * l; slv += l * v;
  }
  const nenner = n * sll - sl * sl;
  const a = nenner ? (n * slv - sl * sv) / nenner : beste.a;
  const b = (sv - a * sl) / n;
  return { a, b, anteil: beste.zahl / punkte.length };
}
