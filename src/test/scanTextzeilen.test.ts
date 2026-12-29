// @vitest-environment node
import { describe, expect, it } from "vitest";
import { seiteAufbereiten } from "@/lib/scan/aufbereitung";
import { seitePruefen } from "@/lib/scan/pruefung";
import { textOderBild, zeilenAnteil } from "@/lib/scan/textzeilen";
import type { Pixel } from "@/lib/scan/geometrie";

/** Text oder Bild? Gemessen je Feld, damit Wölbung und Spalten nicht stören. */

const B = 800, H = 1100;

function seite(ton: (x: number, y: number) => number): Pixel {
  const daten = new Uint8ClampedArray(B * H * 4);
  for (let y = 0; y < H; y++) for (let x = 0; x < B; x++) {
    const v = ton(x, y), i = (y * B + x) * 4;
    daten[i] = daten[i + 1] = daten[i + 2] = v; daten[i + 3] = 255;
  }
  return { breite: B, hoehe: H, daten };
}

/** Zwei gewölbte Spalten, deren Zeilen nicht auf gleicher Höhe stehen. */
const spalten = (schrift: number, papier = 225) => (x: number, y: number) => {
  if (y < 70 || y > H - 70 || x < 60 || x > B - 60 || (x > 385 && x < 415)) return papier;
  const rechts = x >= 415;
  const bogen = 26 * ((x - B / 2) / (B / 2)) ** 2 * (rechts ? 1 : -1);
  const lage = y + bogen + (rechts ? 11 : 0);
  const zeile = Math.floor(lage / 22);
  return lage % 22 < 11 && (x + zeile * 17) % 48 < 39 && x % 6 < 4 ? schrift : papier;
};

/** Eine Zeichnung: unregelmässige Striche und Flächen ohne Zeilenabstand. */
const zeichnung = (x: number, y: number) => {
  if (y < 70 || y > H - 70 || x < 60 || x > B - 60) return 225;
  const w = Math.sin(x / 37 + 2 * Math.sin(y / 71)) + Math.sin(y / 53 + 2 * Math.cos(x / 97)) + Math.sin((x + 1.7 * y) / 29);
  return w > 0.9 ? 50 : 225;
};

describe("Text oder Bild", () => {
  it("erkennt gewölbte, ungleiche Spalten als Text und speichert sie grau", () => {
    const { befund } = seiteAufbereiten(seite(spalten(50)), { farbig: false });
    expect(befund).toMatchObject({ textzeilen: true, bildseite: false, farbig: false, leer: false });
  });

  it("hält eine Zeichnung nicht für Text", () => {
    expect(zeilenAnteil(seite(zeichnung)).anteil).toBeLessThan(0.3);
    const { befund } = seiteAufbereiten(seite(zeichnung), { farbig: false });
    expect(befund).toMatchObject({ textzeilen: false, bildseite: true });
  });

  it("sagt nichts zu einer Seite mit wenigen Zeilen", () => {
    expect(textOderBild(seite((x, y) => (y > 200 && y < 240 && x > 250 && x < 550 && x % 20 < 12 ? 40 : 255)))).toBeNull();
    expect(textOderBild(seite(() => 255))).toBeNull();
  });

  it("nennt eine zu Grau verwischte Textseite unscharf statt leer", () => {
    const scharf = { tinte: 0.15, schaerfe: 300, schaerfeBild: 110, schaerfeFelder: 250, schraeg: 0, quer: false, zeilen: 0, dunkel: false, leer: false, bildseite: false };
    expect(seitePruefen({ ...scharf, tinte: 0, textzeilen: true })).toMatchObject({ art: "pruefen", gruende: ["unscharf"] });
    expect(seitePruefen({ ...scharf, textzeilen: true, lesbarkeit: 80 }).art).toBe("gut");
    expect(seitePruefen({ ...scharf, textzeilen: false, tinte: 0.01 }).gruende).toEqual(["unscharf"]);
    const grau = seite((x, y) => 195 + 25 * Math.sin((y * 2 * Math.PI) / 24) * (x > 60 && x < B - 60 && y > 70 && y < H - 70 ? 1 : 0));
    const { befund } = seiteAufbereiten(grau, { farbig: false });
    expect(befund).toMatchObject({ leer: false, textzeilen: true });
  });
});
