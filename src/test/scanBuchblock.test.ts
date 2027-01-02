// @vitest-environment node
import { describe, expect, it } from "vitest";
import { buchblockEntfernen, buchblockFinden } from "@/lib/scan/buchblock";
import type { Pixel } from "@/lib/scan/geometrie";

/**
 * Papierkanten neben der Seite. Was nicht passieren darf: dass eine Abbildung
 * oder Zeichnung am Rand für den Stapel gehalten und abgeschnitten wird.
 */

const PAPIER = 236, BREITE = 1000, HOEHE = 600;

interface Fleck { x0: number; x1: number; y0?: number; y1?: number; farbe: [number, number, number] }

function seite(flecken: Fleck[], kanten: { x: number; y0?: number; y1?: number }[] = []): Pixel {
  const daten = new Uint8ClampedArray(BREITE * HOEHE * 4).fill(255);
  const setzen = (x: number, y: number, f: [number, number, number]) => daten.set(f, (y * BREITE + x) * 4);
  for (let y = 0; y < HOEHE; y++) for (let x = 0; x < BREITE; x++) {
    setzen(x, y, flecken.find((f) => x >= f.x0 && x < f.x1 && y >= (f.y0 ?? 0) && y < (f.y1 ?? HOEHE))?.farbe ?? [PAPIER, PAPIER, PAPIER]);
  }
  // Eine Blattkante ist im Foto eine weiche, dünne Linie.
  for (const k of kanten) for (let y = k.y0 ?? 0; y < (k.y1 ?? HOEHE); y++) {
    [215, 180, 215].forEach((grau, i) => setzen(k.x - 1 + i, y, [grau, grau, grau]));
  }
  return { breite: BREITE, hoehe: HOEHE, daten };
}
const gespiegelt = (b: Pixel): Pixel => {
  const daten = new Uint8ClampedArray(b.daten.length);
  for (let y = 0; y < b.hoehe; y++) for (let x = 0; x < b.breite; x++) {
    daten.set(b.daten.subarray((y * b.breite + x) * 4, (y * b.breite + x) * 4 + 4), (y * b.breite + b.breite - 1 - x) * 4);
  }
  return { ...b, daten };
};
const hell = (b: Pixel, x: number, y: number) => b.daten[(y * b.breite + x) * 4];

const ZEILEN: Fleck[] = Array.from({ length: 20 }, (_, i) => ({ x0: 150, x1: 900, y0: 60 + i * 25, y1: 70 + i * 25, farbe: [40, 40, 40] as [number, number, number] }));
const STAPEL = [6, 15, 24, 33, 42, 51, 60].map((x) => ({ x }));

describe("Papierkanten neben der Seite", () => {
  it("findet den Stapel und schneidet ihn bis zur Kante der Seite ab", () => {
    const bild = seite(ZEILEN, STAPEL);
    const block = buchblockFinden(bild, "links");
    expect(block).not.toBeNull();
    expect(block!.tiefe[300]).toBeGreaterThan(60);
    expect(block!.tiefe[300]).toBeLessThan(70);
    const ohne = buchblockEntfernen(bild, block!);
    expect(ohne.breite).toBeGreaterThan(BREITE - 70);
    expect(ohne.breite).toBeLessThan(BREITE - 60);
    for (let x = 0; x < 60; x++) expect(hell(ohne, x, 300)).toBe(PAPIER);
    expect(hell(ohne, 150 - (BREITE - ohne.breite), 65)).toBe(40);
  });

  it("findet ihn auch rechts", () => {
    const bild = gespiegelt(seite(ZEILEN, STAPEL));
    const block = buchblockFinden(bild, "rechts");
    expect(block?.tiefe[300]).toBeGreaterThan(60);
    const ohne = buchblockEntfernen(bild, block!);
    expect(ohne.breite).toBeLessThan(BREITE - 60);
    expect(hell(ohne, ohne.breite - 5, 300)).toBe(PAPIER);
    expect(hell(ohne, 100, 65)).toBe(40);
  });

  it("überbrückt den Daumen, der auf dem Stapel liegt", () => {
    const bild = seite([{ x0: 0, x1: 120, y0: 250, y1: 350, farbe: [205, 150, 130] }, ...ZEILEN], STAPEL);
    const block = buchblockFinden(bild, "links");
    expect(block?.tiefe[300]).toBeGreaterThan(60);
    expect(block?.tiefe[300]).toBeLessThan(70);
  });

  it("nimmt die einzelne Kante eines Vorsatzblatts über die ganze Höhe", () => {
    const block = buchblockFinden(seite([], [{ x: 40 }]), "links");
    expect(block?.tiefe[300]).toBeGreaterThan(40);
    expect(block?.tiefe[300]).toBeLessThan(50);
  });

  it("lässt eine Seite, die bis an den Bildrand reicht, wie sie ist", () => {
    expect(buchblockFinden(seite(ZEILEN), "links")).toBeNull();
  });

  it("hält zwei Striche einer Zeichnung am Rand nicht für den Stapel", () => {
    expect(buchblockFinden(seite(ZEILEN, [{ x: 6, y0: 100, y1: 400 }, { x: 16, y0: 100, y1: 400 }]), "links")).toBeNull();
  });

  it("hält den Rahmen einer Abbildung nicht für die Kante eines Blatts", () => {
    expect(buchblockFinden(seite(ZEILEN, [{ x: 40, y0: 100, y1: 400 }]), "links")).toBeNull();
  });

  it("schneidet eine Abbildung am Rand nicht ab, neben der die dunkle Unterlage liegt", () => {
    const bild = seite([{ x0: 0, x1: 30, farbe: [50, 45, 40] }, { x0: 30, x1: 400, farbe: [150, 120, 90] }]);
    expect(buchblockFinden(bild, "links")).toBeNull();
  });
});
