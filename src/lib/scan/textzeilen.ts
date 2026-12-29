import type { Pixel } from "./geometrie";

/**
 * Wie viel einer Seite steht in Textzeilen? Gemessen feldweise: Über die
 * ganze Seite verwischen die Zeilen, sobald sie gewölbt sind, zwei Spalten
 * nicht auf gleicher Höhe stehen oder eine Abbildung dazwischenliegt.
 */

/** Breite, auf der gemessen wird; eine Textzeile ist dann 15 bis 50 Punkte hoch. */
const BREITE = 800;
const FELD_B = 80;
const FELD_H = 180;
/** Zeilenabstände, die vorkommen: vom dichten Lexikon bis zum Kinderbuch. */
const ABSTAND_MIN = 9;
const ABSTAND_MAX = 55;
/** So viele Punkte darf eine Zeile innerhalb eines Feldes steigen oder fallen. */
const NEIGUNG = 8;
/** Tinte eines Feldes: Darunter ist es leeres Papier. */
const TINTE_MIN = 0.03;
/** Ab diesem Ausschlag (`wiederkehr`) stehen im Feld Zeilen. */
const WIEDERKEHR_MIN = 0.45;

/** Tinte je Punkt (0 Papier … 1 schwarz), auf `BREITE` gemittelt. */
function tinteBild(bild: Pixel): { t: Float32Array; w: number; h: number } {
  const f = Math.max(1, bild.breite / BREITE);
  // Von einem grossen Foto genügt jeder zweite Punkt.
  const schritt = f >= 2.5 ? 2 : 1;
  const w = Math.max(1, Math.floor(bild.breite / f)), h = Math.max(1, Math.floor(bild.hoehe / f));
  const t = new Float32Array(w * h), n = new Uint16Array(w * h);
  const d = bild.daten;
  for (let y = 0; y < bild.hoehe; y += schritt) {
    const yy = Math.min(h - 1, (y / f) | 0) * w;
    for (let x = 0, i = y * bild.breite * 4; x < bild.breite; x += schritt, i += 4 * schritt) {
      const k = yy + Math.min(w - 1, (x / f) | 0);
      t[k] += 255 - (d[i] * 77 + d[i + 1] * 150 + d[i + 2] * 29) / 256;
      n[k]++;
    }
  }
  for (let k = 0; k < t.length; k++) t[k] /= 255 * (n[k] || 1);
  return { t, w, h };
}

/**
 * Wie deutlich kehrt das Profil in gleichem Abstand wieder? Das stärkste
 * Maximum der Autokorrelation, gemessen an der Senke davor: Zeilen wechseln
 * mit Lücken, eine Schraffur oder Fläche tut das nicht im Zeilenabstand.
 */
export function wiederkehr(profil: Float32Array): number {
  const n = profil.length;
  let mittel = 0;
  for (const p of profil) mittel += p / n;
  let streuung = 0;
  for (const p of profil) streuung += (p - mittel) ** 2;
  if (streuung <= 0) return 0;
  let senke = 1, beste = 0;
  for (let v = 2; v <= Math.min(ABSTAND_MAX, n - 20); v++) {
    let s = 0;
    for (let i = 0; i + v < n; i++) s += (profil[i] - mittel) * (profil[i + v] - mittel);
    s = (s / (n - v)) / (streuung / n);
    if (s < senke) senke = s;
    else if (v >= ABSTAND_MIN) beste = Math.max(beste, Math.min(1, s) - Math.max(-0.5, senke));
  }
  return beste;
}

/**
 * Ab diesem Anteil ist es eine Textseite. Gemessen an 113 Seiten aus zehn
 * Büchern: Textseiten 0,67–1, Karten, Fotos und Zeichnungen 0–0,34, Seiten
 * mit Text und grossen Abbildungen dazwischen.
 */
const TEXTSEITE_AB = 0.6;
/** Darunter ist keine Textseite, auch wenn die ganze Seite Zeilen zu haben scheint (Reihen von Bildern). */
const KEIN_TEXT_BIS = 0.3;
/** Weniger bedruckte Felder sagen nichts (Titel, Widmung). */
export const FELDER_MIN = 12;

/** Was die Textzeilen über die Seite sagen; `null`, wenn sie es offen lassen. */
export function textOderBild(bild: Pixel): "text" | "bild" | null {
  const { anteil, felder } = zeilenAnteil(bild);
  if (felder < FELDER_MIN) return null;
  return anteil >= TEXTSEITE_AB ? "text" : anteil < KEIN_TEXT_BIS ? "bild" : null;
}

/**
 * Anteil der bedruckten Felder, in denen Textzeilen stehen.
 *
 * @param bild Die aufbereitete Seite mit ungefähr waagrechten Zeilen.
 * @returns 0…1; `felder` ist die Zahl der bedruckten Felder.
 */
export function zeilenAnteil(bild: Pixel): { anteil: number; felder: number } {
  const { t, w, h } = tinteBild(bild);
  const rx = Math.round(w * 0.05), ry = Math.round(h * 0.05);
  let felder = 0, mitZeilen = 0;
  const profil = new Float32Array(FELD_H);
  for (let y0 = ry; y0 + FELD_H <= h - ry; y0 += FELD_H / 2) for (let x0 = rx; x0 + FELD_B <= w - rx; x0 += FELD_B) {
    let tinte = 0;
    for (let y = y0; y < y0 + FELD_H; y++) for (let x = x0; x < x0 + FELD_B; x++) tinte += t[y * w + x];
    if (tinte < TINTE_MIN * FELD_B * FELD_H) continue;
    felder++;
    for (let n = -NEIGUNG; n <= NEIGUNG; n += 2) {
      profil.fill(0);
      for (let x = 0; x < FELD_B; x++) {
        const versatz = Math.round((x / FELD_B - 0.5) * n);
        for (let y = 0; y < FELD_H; y++) {
          const yy = y0 + y + versatz;
          if (yy >= 0 && yy < h) profil[y] += t[yy * w + x0 + x];
        }
      }
      if (wiederkehr(profil) >= WIEDERKEHR_MIN) { mitZeilen++; break; }
    }
  }
  return { anteil: felder ? mitZeilen / felder : 0, felder };
}
