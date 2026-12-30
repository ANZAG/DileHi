// @vitest-environment node
import { describe, expect, it } from "vitest";
import { seiteAufbereiten } from "@/lib/scan/aufbereitung";
import { fingerEntfernen } from "@/lib/scan/finger";
import type { Pixel } from "@/lib/scan/geometrie";
import { farbigesBlatt } from "@/lib/scan/papierfarbe";

/**
 * Randlose farbige Bilder neben einer Textseite. Was nicht passieren darf:
 * Der vergilbte Grund eines Aquarells wird weiss, oder ein gemalter Arm
 * verschwindet als Finger.
 */

type Farbe = [number, number, number];
const PAPIER: Farbe = [205, 196, 178];
const PERGAMENT: Farbe = [200, 186, 138];
const HAUT: Farbe = [190, 125, 100];

function seite(farbe: (x: number, y: number) => Farbe, breite = 400, hoehe = 560): Pixel {
  const daten = new Uint8ClampedArray(breite * hoehe * 4);
  for (let y = 0; y < hoehe; y++) for (let x = 0; x < breite; x++) daten.set([...farbe(x, y), 255], (y * breite + x) * 4);
  return { breite, hoehe, daten };
}
const farbeBei = (b: Pixel, x: number, y: number) => Array.from(b.daten.subarray((y * b.breite + x) * 4, (y * b.breite + x) * 4 + 3));
const zeilen = (y: number, x: number) => y > 60 && y < 500 && x > 50 && x < 350 && y % 18 < 5 && x % 11 < 7;

const text = () => seite((x, y) => (zeilen(y, x) ? [50, 48, 45] : PAPIER));
/** Zeichnung mit dünnen Strichen auf Pergament. */
const zeichnung = () => seite((x, y) => ((x + y) % 90 < 3 && x > 40 ? [70, 60, 45] : PERGAMENT));

describe("Farbiges Blatt", () => {
  it("wird an der Farbe des Papiers gegenüber der Nachbarseite erkannt", () => {
    expect(farbigesBlatt(text(), zeichnung())?.seite).toBe(1);
    expect(farbigesBlatt(zeichnung(), text())?.seite).toBe(0);
  });

  it("nicht im warmen Licht einer Lampe, das über den Bund hinweg zunimmt", () => {
    const imLicht = (von: number, bis: number) => seite((x, y) => {
      const warm = von + ((bis - von) * x) / 400;
      const [r, g, b] = zeilen(y, x) ? [50, 48, 45] : PAPIER;
      return [r, g, b * (1 - warm)];
    });
    expect(farbigesBlatt(imLicht(0, 0.12), imLicht(0.12, 0.24))).toBeNull();
    expect(farbigesBlatt(text(), text())).toBeNull();
  });

  it("nicht, wenn es ein leeres getöntes Vorsatzblatt ist", () => {
    expect(farbigesBlatt(text(), seite(() => PERGAMENT))).toBeNull();
  });

  it("behält seinen farbigen Grund, die Textseite wird weiss", () => {
    const { weiss } = farbigesBlatt(text(), zeichnung())!;
    const { bild, befund } = seiteAufbereiten(zeichnung(), { farbig: false, farbigesBlatt: weiss });
    expect(befund).toMatchObject({ bildseite: true, farbig: true, quer: false, schraeg: 0 });
    const [r, , b] = farbeBei(bild, 20, 300);
    expect(r - b).toBeGreaterThan(30);
    expect(farbeBei(seiteAufbereiten(text(), { farbig: false }).bild, 20, 300)).toEqual([255, 255, 255]);
  });

  it("verliert keine gemalte Haut, wohl aber einen Finger auf dem weissen Rand", () => {
    const { weiss } = farbigesBlatt(text(), zeichnung())!;
    const amRand = (x: number, y: number) => x > 150 && x < 210 && y > 525;
    const gemalt = seite((x, y) => (amRand(x, y) ? HAUT : PERGAMENT));
    expect(fingerEntfernen(gemalt, weiss).anteil).toBe(0);
    const mitRand = seite((x, y) => (amRand(x, y) ? HAUT : x < 60 || x > 340 || y < 60 || y > 440 ? PAPIER : PERGAMENT));
    expect(fingerEntfernen(mitRand, weiss).anteil).toBeGreaterThan(0);
    expect(Math.abs(farbeBei(mitRand, 180, 545)[0] - PAPIER[0])).toBeLessThan(12);
  });
});
