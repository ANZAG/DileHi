import { farbstich, type Papier } from "./aufbereitung";
import type { Pixel } from "./geometrie";

/**
 * Ab diesem Sprung (logarithmisch, Blau zu Grün) am Bund ist das eine Papier
 * farbig bedruckt. Gemessen: gleiches Papier bis 0,03, auch im Lampenlicht
 * und im Schatten; Aquarelle und Handschriften ab 0,10.
 */
const FARBSPRUNG = 0.07;

/** Liegt fast die ganze Seite über diesem Anteil ihrer hellen Stellen, trägt sie weder Bild noch Schrift. */
const LEER_AB = 0.75;
const LEER_AUSREISSER = 0.02;

/** Helligkeiten im Inneren der Seite, aufsteigend: ohne Finger und Schatten am Rand. */
function helligkeitenInnen(seite: Pixel): number[] {
  const { breite: w, hoehe: h, daten: d } = seite;
  const werte: number[] = [];
  const schritt = Math.max(1, Math.round(w / 200));
  for (let y = Math.floor(h * 0.1); y < h * 0.9; y += schritt) for (let x = Math.floor(w * 0.1); x < w * 0.9; x += schritt) {
    const i = (y * w + x) * 4;
    werte.push((d[i] * 77 + d[i + 1] * 150 + d[i + 2] * 29) / 256);
  }
  return werte.sort((a, b) => a - b);
}

const beiAnteil = (sortiert: number[], anteil: number) => sortiert[Math.floor(sortiert.length * anteil)] ?? 255;

/** Ein leeres Blatt, etwa das getönte Vorsatzpapier am Ende eines Buches. */
function istLeer(seite: Pixel): boolean {
  const helligkeiten = helligkeitenInnen(seite);
  return beiAnteil(helligkeiten, LEER_AUSREISSER) >= beiAnteil(helligkeiten, 0.8) * LEER_AB;
}

/** Das Papier auf den Anteilen `spalten` der Seitenbreite. */
function papierBei(seite: Pixel, spalten: number[]): Papier {
  const { breite: w, hoehe: h } = seite;
  const stich = farbstich(seite);
  let rot = 0, blau = 0, n = 0;
  for (const x of spalten) for (let v = 0.2; v < 0.85; v += 0.1) {
    const [r, b] = stich(x * w, v * h);
    rot += Math.log(r); blau += Math.log(b); n++;
  }
  return { rot: Math.exp(rot / n), blau: Math.exp(blau / n), hell: beiAnteil(helligkeitenInnen(seite), 0.8) };
}

/**
 * Trägt eine der beiden Seiten einer Doppelseite ein randloses farbiges Bild?
 *
 * Für sich allein sieht der vergilbte Grund eines Aquarells aus wie Papier in
 * warmem Licht und würde geweisst. Die Nachbarseite verrät es: Licht ändert
 * sich über den Bund hinweg sanft, eine bedruckte Seite springt.
 * Ein leeres getöntes Blatt zählt nicht, dort gibt es kein Bild zu schonen.
 *
 * @returns Welche Seite (0 links, 1 rechts) und das weisse Papier daneben,
 *          oder `null`, wenn beide auf gleichem Papier stehen.
 */
export function farbigesBlatt(links: Pixel, rechts: Pixel): { seite: 0 | 1; weiss: Papier } | null {
  const l = papierBei(links, [0.7, 0.8, 0.9]), r = papierBei(rechts, [0.1, 0.2, 0.3]);
  const sprung = Math.log(r.blau / l.blau);
  if (Math.abs(sprung) < FARBSPRUNG) return null;
  if (istLeer(sprung > 0 ? rechts : links)) return null;
  return sprung > 0 ? { seite: 1, weiss: l } : { seite: 0, weiss: r };
}
