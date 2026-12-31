import { describe, expect, it } from "vitest";
import { findeLeiste, type Bilddaten } from "@/components/evaluation/massstabsleiste";

type Farbe = [number, number, number];
const WIESE: Farbe = [96, 132, 74];
const WEISS: Farbe = [250, 252, 249];
const GRAU: Farbe = [95, 99, 104];

/** Einfarbiges Bild, auf das Rechtecke gemalt werden. */
function bild(width: number, height: number, grund: Farbe) {
  const data = new Uint8ClampedArray(width * height * 4);
  const male = (x0: number, y0: number, breite: number, hoehe: number, farbe: Farbe) => {
    for (let y = y0; y < y0 + hoehe; y++) for (let x = x0; x < x0 + breite; x++) data.set([...farbe, 255], (y * width + x) * 4);
  };
  male(0, 0, width, height, grund);
  return { daten: { data, width, height } as Bilddaten, male };
}

/** Linie mit zwei Strichen nach oben, wie an einer Karte. */
function leiste(male: ReturnType<typeof bild>["male"], x: number, y: number, breite: number, dick: number, farbe: Farbe, hoch = 5 * dick) {
  male(x, y, breite, dick, farbe);
  male(x, y - hoch, dick, hoch, farbe);
  male(x + breite - dick, y - hoch, dick, hoch, farbe);
}

describe("findeLeiste", () => {
  it.each([
    ["weiß auf dem Luftbild", WIESE, WEISS, 1],
    ["grau auf der Karte", [232, 238, 240] as Farbe, GRAU, 1],
    ["vom Handy, drei Punkte dick", WIESE, WEISS, 3],
  ])("findet die Leiste %s", (_, grund, farbe, dick) => {
    const { daten, male } = bild(600, 300, grund);
    leiste(male, 480, 290, 83, dick, farbe);
    expect(findeLeiste(daten)).toMatchObject({ x0: 480, x1: 563 });
  });

  it("nimmt die unterste, wenn es mehrere gibt", () => {
    const { daten, male } = bild(600, 300, WIESE);
    leiste(male, 100, 80, 120, 1, WEISS);
    leiste(male, 480, 290, 83, 1, WEISS);
    expect(findeLeiste(daten)?.x0).toBe(480);
  });

  it("hält Kästen, Flächen und einzelne Linien nicht für einen Maßstab", () => {
    const { daten, male } = bild(600, 300, WIESE);
    male(50, 50, 90, 14, WEISS);
    male(200, 100, 90, 1, WEISS);
    leiste(male, 350, 200, 90, 1, GRAU, 14);
    male(350, 186, 90, 1, GRAU);
    expect(findeLeiste(daten)).toBeNull();
  });
});
