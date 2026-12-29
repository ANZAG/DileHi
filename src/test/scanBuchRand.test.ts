// @vitest-environment node
import { describe, expect, it } from "vitest";
import { raenderErweitern } from "@/lib/scan/buchRand";
import type { Viereck } from "@/lib/scan/geometrie";

const rechteck = (x0: number, y0: number, x1: number, y1: number): Viereck => [{ x: x0, y: y0 }, { x: x1, y: y0 }, { x: x1, y: y1 }, { x: x0, y: y1 }];
const runden = (v: Viereck) => v.map((p) => [Math.round(p.x * 1000) / 1000, Math.round(p.y * 1000) / 1000]);

const LINKE_SEITE = rechteck(0.05, 0.1, 0.5, 0.9);
const ALLES = rechteck(0.05, 0.1, 0.95, 0.9);

describe("Rahmen um das ganze Buch", () => {
  it("rückt den Rand hinaus, wenn dahinter die farbige Nachbarseite liegt", () => {
    expect(runden(raenderErweitern(LINKE_SEITE, ALLES, () => true))).toEqual(runden(ALLES));
  });

  it("bleibt vor einer Hand am Rand: Sie füllt den Streifen nur zum Teil", () => {
    const hand = (_x: number, y: number) => y > 0.4 && y < 0.65;
    expect(raenderErweitern(LINKE_SEITE, ALLES, hand)).toBe(LINKE_SEITE);
  });

  it("entscheidet für jeden Rand einzeln", () => {
    const eng = rechteck(0.3, 0.1, 0.6, 0.9), weit = rechteck(0.05, 0.1, 0.95, 0.9);
    expect(runden(raenderErweitern(eng, weit, (x) => x > 0.5))).toEqual(runden(rechteck(0.3, 0.1, 0.95, 0.9)));
  });

  it("lässt kleine Unterschiede und engere Rahmen unbeachtet", () => {
    expect(raenderErweitern(ALLES, rechteck(0.04, 0.09, 0.96, 0.91), () => true)).toBe(ALLES);
    expect(raenderErweitern(ALLES, LINKE_SEITE, () => true)).toBe(ALLES);
  });
});
