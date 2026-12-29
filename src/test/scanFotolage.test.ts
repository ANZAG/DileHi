// @vitest-environment node
import { describe, expect, it } from "vitest";
import { fotolageFinden, zuschnittZumFoto, type Graubild } from "@/lib/scan/fotolage";
import { punktDrehen, type Drehung, type Viereck } from "@/lib/scan/geometrie";
import type { Zuschnitt } from "@/lib/scan/verarbeitungKern";

/**
 * Das Foto zeigt einen anderen Ausschnitt als das Videobild. Der Rahmen muss
 * trotzdem auf dem Buch liegen – oder es gibt ausdrücklich kein Ergebnis,
 * damit die Kamera das Videobild nimmt.
 */

/** Eine aufgeschlagene Doppelseite mit Zeilen und einer Abbildung auf dunklem Tuch; x und y in Metern. */
function szene(x: number, y: number): number {
  if (x < -0.2 || x > 0.2 || y < -0.13 || y > 0.13) return 45 + 12 * Math.sin(x * 31) * Math.cos(y * 23);
  if (Math.abs(x) < 0.004) return 120;
  if (x > 0.04 && x < 0.16 && y > -0.1 && y < 0) return 110 + 50 * Math.sin(x * 90 + y * 60);
  const zeile = Math.abs(x) > 0.02 && Math.abs(x) < 0.18 && Math.abs(y) < 0.11 && Math.sin(y * 700) > 0.2;
  return zeile && Math.sin(x * 400 + Math.floor(y * 110) * 2) > -0.6 ? 90 : 215 + 60 * x;
}

/** Was eine Kamera sieht, die `breite` Meter erfasst; `drehung`: so gedreht liefert sie das Bild. */
function aufnahme(b: number, h: number, breite: number, mitte = { x: 0, y: 0 }, drehung: Drehung = 0, ton = (v: number) => v): Graubild {
  const quer = drehung % 180 !== 0;
  const [bb, hh] = quer ? [h, b] : [b, h];
  const daten = new Float32Array(bb * hh);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < b; x++) {
      const p = punktDrehen({ x: (x + 0.5) / b, y: (y + 0.5) / h }, drehung);
      const s = szene(mitte.x + ((x + 0.5) / b - 0.5) * breite, mitte.y + ((y + 0.5) / h - 0.5) * ((breite * h) / b));
      daten[Math.floor(p.y * hh) * bb + Math.floor(p.x * bb)] = ton(s);
    }
  }
  return { breite: bb, hoehe: hh, daten };
}

const viereck: Viereck = [{ x: 0.2, y: 0.15 }, { x: 0.8, y: 0.15 }, { x: 0.8, y: 0.85 }, { x: 0.2, y: 0.85 }];
const zuschnitt = (drehung: Drehung = 0): Zuschnitt => ({ drehung, viereck, doppelseite: true, bund: 0.5, farbig: false });
const VIDEO = () => aufnahme(240, 135, 0.6);

describe("Foto und Videobild zur Deckung bringen", () => {
  it("gleicher Ausschnitt: der Rahmen bleibt, wo er ist", () => {
    const lage = fotolageFinden(VIDEO(), aufnahme(240, 135, 0.6, undefined, 0, (v) => v * 0.7 + 40))!;
    expect(lage.drehung).toBe(0);
    const z = zuschnittZumFoto(zuschnitt(), lage)!;
    z.viereck.forEach((p, i) => {
      expect(Math.abs(p.x - viereck[i].x)).toBeLessThan(0.004);
      expect(Math.abs(p.y - viereck[i].y)).toBeLessThan(0.004);
    });
  });

  it("Foto in 4:3 zeigt oben und unten mehr", () => {
    const lage = fotolageFinden(VIDEO(), aufnahme(240, 180, 0.6))!;
    expect(lage.breite).toBeCloseTo(1, 1);
    expect(Math.abs(lage.hoehe - 0.75)).toBeLessThan(0.01);
    expect(Math.abs(lage.oben - 0.125)).toBeLessThan(0.006);
  });

  it("Bildstabilisierung: das Video zeigt weniger, und die Hand hat gewackelt", () => {
    const lage = fotolageFinden(VIDEO(), aufnahme(240, 180, 0.68, { x: 0.015, y: -0.01 }))!;
    expect(Math.abs(lage.breite - 0.6 / 0.68)).toBeLessThan(0.01);
    expect(Math.abs(lage.links - (0.04 - 0.015) / 0.68)).toBeLessThan(0.006);
  });

  it.each([90, 180, 270] as const)("Foto um %i° gedreht geliefert", (gedreht) => {
    const lage = fotolageFinden(VIDEO(), aufnahme(240, 180, 0.6, undefined, gedreht))!;
    expect(lage.drehung).toBe(360 - gedreht);
    const z = zuschnittZumFoto(zuschnitt(90), lage)!;
    expect(z.drehung).toBe((90 + 360 - gedreht) % 360);
  });

  it("dazwischen umgeblättert oder verdeckt: kein Ergebnis", () => {
    const fremd: Graubild = { breite: 240, hoehe: 180, daten: Float32Array.from({ length: 240 * 180 }, (_, i) => 128 + 90 * Math.sin((i % 240) / 9) * Math.cos(i / 240 / 7)) };
    expect(fotolageFinden(VIDEO(), fremd)).toBeNull();
    expect(fotolageFinden(VIDEO(), { breite: 240, hoehe: 180, daten: new Float32Array(240 * 180).fill(200) })).toBeNull();
  });

  it("der Rahmen folgt dem Foto auch bei gedrehtem Zuschnitt", () => {
    // Im um 90° gedrehten Bild liegt die Höhe des Videobilds waagerecht.
    const z = zuschnittZumFoto(zuschnitt(90), { drehung: 0, links: 0, oben: 0.125, breite: 1, hoehe: 0.75, guete: 1 })!;
    expect(z.viereck[0].x).toBeCloseTo(0.125 + 0.2 * 0.75);
    expect(z.viereck[0].y).toBeCloseTo(0.15);
    expect(z.viereck[2].x).toBeCloseTo(0.125 + 0.8 * 0.75);
  });

  it("ragt der Rahmen aus dem Foto, gilt das Videobild", () => {
    expect(zuschnittZumFoto(zuschnitt(), { drehung: 0, links: -0.4, oben: 0, breite: 1.8, hoehe: 1, guete: 1 })).toBeNull();
  });
});
