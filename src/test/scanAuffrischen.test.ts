// @vitest-environment node
import { describe, expect, it } from "vitest";
import { seitenAuffrischen } from "@/lib/scan/auffrischen";
import type { ScanSeite } from "@/lib/scan/speicher";

const seite = (id: string, bildId: string, breite = 1000, hoehe = 1400): ScanSeite => ({ id, bildId, breite, hoehe });

describe("Vorschauen auffrischen", () => {
  it("tauscht die Bilder und behält die Kennung der Seiten", () => {
    const r = seitenAuffrischen([seite("a", "alt1"), seite("b", "alt2")], [seite("x", "neu1", 1010), seite("y", "neu2")]);
    expect(r.seiten.map((s) => [s.id, s.bildId, s.breite])).toEqual([["a", "neu1", 1010], ["b", "neu2", 1000]]);
    expect(r.getauscht.map((g) => [g.alt.bildId, g.neu.bildId])).toEqual([["alt1", "neu1"], ["alt2", "neu2"]]);
    expect(r.verworfen).toEqual([]);
  });

  it("lässt eine von Hand gedrehte Seite, wie sie war", () => {
    const r = seitenAuffrischen([seite("a", "alt1", 1400, 1000), seite("b", "alt2")], [seite("x", "neu1"), seite("y", "neu2")]);
    expect(r.seiten.map((s) => s.bildId)).toEqual(["alt1", "neu2"]);
    expect(r.verworfen.map((s) => s.bildId)).toEqual(["neu1"]);
  });

  it("ersetzt eine von Hand gedrehte Seite, wenn sich die neue selbst aufstellt", () => {
    const r = seitenAuffrischen([seite("a", "alt1", 1400, 1000)], [seite("x", "neu1")], new Set(["neu1"]));
    expect(r.seiten.map((s) => [s.id, s.bildId])).toEqual([["a", "neu1"]]);
    expect(r.verworfen).toEqual([]);
  });

  it("übernimmt die neue Lage, wenn die Aufbereitung die Seite selbst gedreht hatte", () => {
    const alt = { ...seite("a", "alt1", 1400, 1000), befund: { quer: true } as ScanSeite["befund"] };
    const r = seitenAuffrischen([alt], [seite("x", "neu1")]);
    expect(r.seiten.map((s) => [s.bildId, s.breite, s.hoehe])).toEqual([["neu1", 1000, 1400]]);
  });

  it("ändert nichts, wenn die Zahl der Seiten nicht stimmt", () => {
    const alt = [seite("a", "alt1")];
    const r = seitenAuffrischen(alt, [seite("x", "neu1"), seite("y", "neu2")]);
    expect(r.seiten).toBe(alt);
    expect(r.verworfen).toHaveLength(2);
  });
});
