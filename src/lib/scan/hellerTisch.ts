import type { Viereck } from "./geometrie";
import { flaechen, maskeAus, schrumpfen, viereckAusFeldern, wachsen, type Raster } from "./raster";
import type { FindenOptionen } from "./seitenFinden";

/**
 * Ab wie viel Streuungen Abstand etwas nicht mehr zum Tisch gehört. Licht mit
 * weichen Flecken lässt bei der kleinsten Stufe Tisch am Buch hängen, dann
 * passt das Viereck nicht, und die nächste kommt an die Reihe. Noch höher
 * verschwinden blasse Textspalten, und der Rahmen schnitte sie ab.
 */
const SCHWELLEN = [5, 6.5, 8];
/** Schwankt die Helligkeit am Bildrand stärker, steht dort kein leerer Tisch, sondern Text oder Durcheinander. */
const MAX_STREUUNG = 5;

/** So viel vom Buch darf ausserhalb des Rahmens liegen (Rauschen, Schatten). */
const MAX_ABGESCHNITTEN = 0.015;

const STUFEN = 6;

/** Kleinste Quadrate mit Gewichten; `null`, wenn die Punkte das Polynom nicht festlegen. */
function anpassen(zeilen: number[][], werte: number[], gewichte: number[]): number[] | null {
  const a = Array.from({ length: STUFEN }, () => new Array<number>(STUFEN + 1).fill(0));
  zeilen.forEach((z, i) => {
    for (let r = 0; r < STUFEN; r++) {
      for (let c = 0; c < STUFEN; c++) a[r][c] += gewichte[i] * z[r] * z[c];
      a[r][STUFEN] += gewichte[i] * z[r] * werte[i];
    }
  });
  for (let s = 0; s < STUFEN; s++) {
    a[s][s] += 1e-6;
    let max = s;
    for (let z = s + 1; z < STUFEN; z++) if (Math.abs(a[z][s]) > Math.abs(a[max][s])) max = z;
    [a[s], a[max]] = [a[max], a[s]];
    if (Math.abs(a[s][s]) < 1e-9) return null;
    for (let z = 0; z < STUFEN; z++) {
      if (z === s) continue;
      const f = a[z][s] / a[s][s];
      for (let k = s; k <= STUFEN; k++) a[z][k] -= f * a[s][k];
    }
  }
  return a.map((z, i) => z[STUFEN] / z[i]);
}

const median = (w: number[]) => [...w].sort((a, b) => a - b)[w.length >> 1] ?? 0;

/** Löcher einer Maske füllen: alles, was von aussen nicht zu erreichen ist. */
function fuellen(m: Uint8Array, w: number, h: number): Uint8Array {
  const aussen = new Uint8Array(m.length);
  const offen: number[] = [];
  const dazu = (k: number) => { if (!m[k] && !aussen[k]) { aussen[k] = 1; offen.push(k); } };
  for (let x = 0; x < w; x++) { dazu(x); dazu((h - 1) * w + x); }
  for (let y = 0; y < h; y++) { dazu(y * w); dazu(y * w + w - 1); }
  while (offen.length) {
    const k = offen.pop()!;
    const x = k % w;
    if (x > 0) dazu(k - 1);
    if (x < w - 1) dazu(k + 1);
    if (k >= w) dazu(k - w);
    if (k < (h - 1) * w) dazu(k + w);
  }
  return aussen.map((v) => (v ? 0 : 1));
}

/**
 * Das Buch auf einem hellen Tisch: Papier und Tisch sind fast gleich hell,
 * eine Schwelle dazwischen gibt es nicht. Der Tisch selbst ist aber
 * gleichmässig – seine Farbe ändert sich nur weich mit dem Licht. Aus dem
 * Bildrand wird dieser Verlauf übers ganze Bild gerechnet; das Buch ist, was
 * davon abweicht: etwas gelblicher, mit Schatten an der Kante und Schrift.
 */
export function hellerTisch({ w, h, farbe }: Raster, o: FindenOptionen = {}): Viereck | null {
  const p = o.protokoll ?? (() => undefined);
  const rand: number[] = [];
  const RAND = 4;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    if (x < RAND || x >= w - RAND || y < RAND || y >= h - RAND) rand.push(y * w + x);
  }
  const zeilen = rand.map((k) => {
    const x = ((k % w) / w) * 2 - 1, y = (Math.floor(k / w) / h) * 2 - 1;
    return [1, x, y, x * x, x * y, y * y];
  });
  // Helligkeit und zwei Farbunterschiede: Ein Schatten ändert die Helligkeit, die Farbe kaum.
  const kanaele = [0, 1, 2].map(() => new Float64Array(w * h));
  for (let k = 0; k < w * h; k++) {
    const r = farbe[k * 3], g = farbe[k * 3 + 1], b = farbe[k * 3 + 2];
    kanaele[0][k] = (r + g + b) / 3;
    kanaele[1][k] = r - g;
    kanaele[2][k] = (r + g) / 2 - b;
  }
  const abweichung = new Float64Array(w * h);
  let gewichte = rand.map(() => 1);
  // Der Buchrand kann bis an den Bildrand reichen: Was nicht zum Verlauf passt, zählt nicht mit.
  let modelle: number[][] = [];
  const streuung = [0, 0, 0];
  for (let runde = 0; runde < 6; runde++) {
    modelle = [];
    const summe = rand.map(() => 0);
    for (let c = 0; c < 3; c++) {
      const m = anpassen(zeilen, rand.map((k) => kanaele[c][k]), gewichte);
      if (!m) return null;
      modelle.push(m);
      const rest = zeilen.map((z, i) => Math.abs(z.reduce((s, v, j) => s + v * m[j], 0) - kanaele[c][rand[i]]));
      streuung[c] = Math.max(c ? 0.8 : 1.2, 1.48 * median(rest));
      rest.forEach((r, i) => { summe[i] += (r / streuung[c]) ** 2; });
    }
    gewichte = summe.map((s) => (s < 12 ? 1 : 0));
  }
  const tischAnteil = gewichte.reduce((a, b) => a + b, 0) / rand.length;
  p(`Heller Tisch: Rand passt zu ${(tischAnteil * 100).toFixed(0)} %, Streuung ${streuung.map((s) => s.toFixed(1)).join(" ")}`);
  if (tischAnteil < 0.6 || streuung[0] > MAX_STREUUNG) return null;
  for (let k = 0; k < w * h; k++) {
    const x = ((k % w) / w) * 2 - 1, y = (Math.floor(k / w) / h) * 2 - 1;
    let s = 0;
    for (let c = 0; c < 3; c++) {
      const m = modelle[c];
      const tisch = m[0] + m[1] * x + m[2] * y + m[3] * x * x + m[4] * x * y + m[5] * y * y;
      s += ((tisch - kanaele[c][k]) / streuung[c]) ** 2;
    }
    abweichung[k] = Math.sqrt(s);
  }
  for (const schwelle of SCHWELLEN) {
    const v = buchUeber(abweichung, schwelle, w, h, o);
    if (v) return v;
  }
  return null;
}

const imViereck = (v: Viereck, x: number, y: number) =>
  v.every((a, i) => {
    const b = v[(i + 1) % 4];
    return (b.x - a.x) * (y - a.y) - (b.y - a.y) * (x - a.x) >= 0;
  });

/** Das Buch als Fläche, die mehr als `schwelle` vom Tisch abweicht. */
function buchUeber(abweichung: Float64Array, schwelle: number, w: number, h: number, o: FindenOptionen): Viereck | null {
  const p = o.protokoll ?? (() => undefined);
  const abweichend = Uint8Array.from(abweichung, (v) => (v > schwelle ? 1 : 0));
  let m: Uint8Array = abweichend;
  for (let i = 0; i < 3; i++) m = wachsen(m, w, h);
  m = fuellen(m, w, h);
  for (let i = 0; i < 6; i++) m = schrumpfen(m, w, h);
  for (let i = 0; i < 3; i++) m = wachsen(m, w, h);
  const buch = flaechen(m, w, h).liste
    .filter((f) => f.x0 < w * 0.6 && f.x1 > w * 0.4 && f.y0 < h * 0.6 && f.y1 > h * 0.4)
    .sort((a, b) => b.zahl - a.zahl)[0];
  if (!buch) return null;
  // Reicht die Fläche an zwei Bildränder, ist sie eher ein Schatten als ein Buch, das man ganz sieht.
  const beruehrt = [buch.x0 === 0, buch.x1 === w - 1, buch.y0 === 0, buch.y1 === h - 1].filter(Boolean).length;
  if (beruehrt > 1) { p(`Heller Tisch ab ${schwelle}: liegt an mehreren Bildrändern`); return null; }
  const gefunden = viereckAusFeldern(buch.punkte, w, h, `Heller Tisch ab ${schwelle}`, p);
  if (!gefunden) return null;
  // Füllt eine Seite das ganze Bild, hebt sich nur ihr Text vom „Tisch“ ab, und der Rahmen
  // schnitte Seitenzahl und Kopfzeile weg. Die stehen dann als kleine Flecken daneben.
  let nah = maskeAus(buch.punkte, w * h);
  for (let i = 0; i < 6; i++) nah = wachsen(nah, w, h);
  const daneben = flaechen(abweichend, w, h).liste
    .filter((f) => f.zahl >= 3 && f.x0 > 0 && f.y0 > 0 && f.x1 < w - 1 && f.y1 < h - 1 && !f.punkte.some((k) => nah[k]));
  if (daneben.length) { p(`${daneben.length} Flecken neben dem Buch`); return null; }
  // Eine abgerissene Textspalte am Rand: Der Rahmen liefe mitten durch die Seite.
  const abgeschnitten = abweichend.reduce((n, v, k) => n + (v && !imViereck(gefunden, ((k % w) + 0.5) / w, (Math.floor(k / w) + 0.5) / h) ? 1 : 0), 0);
  if (abgeschnitten > buch.zahl * MAX_ABGESCHNITTEN) { p(`${abgeschnitten} Felder abgeschnitten`); return null; }
  o.flaeche?.(maskeAus(buch.punkte, w * h), w, h);
  return gefunden;
}
