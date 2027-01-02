import { describe, expect, it } from "vitest";
import { IM_BEUTEL, aufDemTisch, biete, brettaussicht, geraetAntwortet, geraetSetzt, haltMit, hoechstens, leererTisch, stelleAuf, zahleAnteil, zahleAus, type Tisch } from "@/lib/spiele/einsatz";
import { BRETTSPIELE } from "@/lib/spiele";

const ZWEI = ["hell", "dunkel"] as const;
type Wer = (typeof ZWEI)[number];
const gesetzt = (n: number): Tisch<Wer> => haltMit(biete(leererTisch(ZWEI), "hell", n), "dunkel");
const alles = (tisch: Tisch<Wer>) => tisch.beutel.hell + tisch.beutel.dunkel + aufDemTisch(tisch);

describe("Münzen setzen", () => {
  it("legt beim Mitgehen dasselbe dazu", () => {
    const tisch = gesetzt(3);
    expect(tisch).toMatchObject({ beutel: { hell: 17, dunkel: 17 }, liegt: { hell: 3, dunkel: 3 } });
    expect(tisch.gebot).toBeUndefined();
  });

  it("hält beim Erhöhen erst mit und fragt dann zurück", () => {
    const tisch = biete(biete(leererTisch(ZWEI), "hell", 2), "dunkel", 3);
    expect(tisch).toMatchObject({ liegt: { hell: 2, dunkel: 5 }, gebot: { von: "dunkel", mehr: 3 } });
    expect(haltMit(tisch, "hell").liegt).toEqual({ hell: 5, dunkel: 5 });
  });

  it("begrenzt den ersten Einsatz und beim Nachsetzen auf das, was schon liegt", () => {
    expect(hoechstens(leererTisch(ZWEI), ZWEI, "hell")).toBe(5);
    expect(hoechstens(gesetzt(2), ZWEI, "hell")).toBe(4);
  });

  it("lässt niemanden mehr setzen, als der andere halten kann", () => {
    const tisch = { ...gesetzt(5), beutel: { hell: 27, dunkel: 3 } };
    expect(hoechstens(tisch, ZWEI, "hell")).toBe(3);
    const geboten = biete(tisch, "hell", 3);
    expect(hoechstens(geboten, ZWEI, "dunkel")).toBe(0);
    expect(haltMit(geboten, "dunkel").beutel.dunkel).toBe(0);
  });

  it("zahlt alles dem Sieger aus und gibt bei Unentschieden zurück", () => {
    expect(zahleAus(gesetzt(4), ZWEI, "dunkel").beutel).toEqual({ hell: 16, dunkel: 24 });
    expect(zahleAus(gesetzt(4), ZWEI, null).beutel).toEqual({ hell: IM_BEUTEL, dunkel: IM_BEUTEL });
    // Wer aufgibt, verliert nur, was er schon gesetzt hat.
    expect(zahleAus(biete(gesetzt(2), "hell", 3), ZWEI, "hell").beutel).toEqual({ hell: 22, dunkel: 18 });
  });

  it("gibt beim Panquist den Rest zurück an den, der aufgestellt hat", () => {
    const tisch = stelleAuf(leererTisch(ZWEI), "dunkel", 4);
    expect(zahleAnteil(tisch, ZWEI, "hell", 3).beutel).toEqual({ hell: 23, dunkel: 17 });
    expect(zahleAnteil(tisch, ZWEI, "dunkel", 2).beutel).toEqual({ hell: 20, dunkel: 20 });
  });

  it("verliert unterwegs keine Münze", () => {
    for (const tisch of [gesetzt(5), biete(gesetzt(3), "dunkel", 4), zahleAus(gesetzt(5), ZWEI, "hell"), zahleAnteil(stelleAuf(leererTisch(ZWEI), "hell", 4), ZWEI, "dunkel", 1)]) expect(alles(tisch)).toBe(2 * IM_BEUTEL);
  });
});

describe("Das Gerät setzt", () => {
  const gebot = biete(gesetzt(2), "hell", 4);

  it("gibt auf, wenn es kaum noch gewinnen kann, und geht sonst mit", () => {
    expect(geraetAntwortet(gebot, ZWEI, "dunkel", 0.05)).toBeNull();
    expect(geraetAntwortet(gebot, ZWEI, "dunkel", 0.5)).toBe(0);
  });

  it("erhöht nur, wenn es sich sicher fühlt, und nie zu hoch", () => {
    const mehr = geraetAntwortet(gebot, ZWEI, "dunkel", 0.9, () => 0.29)!;
    expect(mehr).toBeGreaterThan(0);
    expect(mehr).toBeLessThanOrEqual(hoechstens(gebot, ZWEI, "dunkel"));
    expect(geraetSetzt(gesetzt(2), ZWEI, "dunkel", 0.5)).toBe(0);
  });

  it("sieht am Anfang keine Seite vorn und einen Mehrstein als Vorteil", () => {
    const muehle = BRETTSPIELE.muehle;
    const anfang = muehle.anfang();
    expect(brettaussicht(muehle, anfang, "hell")).toBeCloseTo(0.5);
    const ohne = { ...anfang, steine: anfang.steine.map((s, i) => (i < 4 ? { ...s, ort: "weg" } : s)) };
    expect(brettaussicht(muehle, ohne, "dunkel")).toBeGreaterThan(0.6);
  });
});
