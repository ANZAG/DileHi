import { describe, expect, it } from "vitest";
import { layoutCamp, type Stellflaeche } from "@/components/evaluation/campLayout";

const zelt = (id: string, w: number, h: number): Stellflaeche => ({ id, w, h, x: 0, y: 0 });
const PROFIL = { aspect: 4 / 3 };

const lager = () => [
  zelt("kueche", 8, 5),
  zelt("gross", 11, 11),
  ...Array.from({ length: 10 }, (_, i) => zelt(`zelt${i}`, 5, 5)),
];

const nach = (zelte: Stellflaeche[], id: string) => zelte.find((z) => z.id === id)!;
const ueberlappt = (a: Stellflaeche, b: Stellflaeche) =>
  a.x < b.x + b.w - 0.001 && a.x + a.w > b.x + 0.001 && a.y < b.y + b.h - 0.001 && a.y + a.h > b.y + 0.001;

describe("layoutCamp", () => {
  it("stellt das größte Zelt nach vorne in die Mitte", () => {
    const zelte = lager();
    layoutCamp(zelte, PROFIL);
    const gross = nach(zelte, "gross");
    const breite = Math.max(...zelte.map((z) => z.x + z.w));
    expect(gross.y).toBe(0);
    expect(Math.abs(gross.x + gross.w / 2 - breite / 2)).toBeLessThan(breite * 0.2);
  });

  it("stellt die übrigen ringsum, nicht in eine Reihe dahinter", () => {
    const zelte = lager();
    layoutCamp(zelte, PROFIL);
    const gross = nach(zelte, "gross");
    const mitten = zelte.filter((z) => z !== gross).map((z) => z.x + z.w / 2);
    expect(mitten.some((x) => x < gross.x)).toBe(true);
    expect(mitten.some((x) => x > gross.x + gross.w)).toBe(true);
  });

  it("stellt auf einer engen Wiese auch das größte Zelt an den Rand", () => {
    const zelte = lager();
    layoutCamp(zelte, { ...PROFIL, amRand: true });
    expect(nach(zelte, "gross").x).toBe(0);
  });

  it.each([{ amRand: false }, { amRand: true }, { fieldWidth: 12 }])("stellt kein Zelt auf ein anderes (%o)", (rest) => {
    const zelte = lager();
    layoutCamp(zelte, { ...PROFIL, ...rest });
    const paare = zelte.flatMap((a, i) => zelte.slice(i + 1).map((b) => [a, b]));
    expect(paare.filter(([a, b]) => ueberlappt(a, b))).toEqual([]);
  });

  it("verkraftet ein leeres Lager", () => {
    expect(() => layoutCamp([], PROFIL)).not.toThrow();
  });
});
