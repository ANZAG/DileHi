// @vitest-environment node
import { describe, expect, it } from "vitest";
import { klarLesbar, querGedruckt, stehtWaagrecht, type WortMitLage } from "@/lib/scan/pruefung";

const woerter = (n: number, sicherheit: number, waagrecht = true, text = "Kathedrale"): WortMitLage[] =>
  Array.from({ length: n }, () => ({ text, sicherheit, waagrecht }));

describe("Seite mit wenig Text", () => {
  it("ist scharf, wenn die Bildunterschrift klar ist, auch neben geratenen Zeichen aus der Zeichnung", () => {
    expect(klarLesbar([...woerter(8, 93), ...woerter(15, 20, true, "iuml")])).toBe(true);
    expect(klarLesbar([...woerter(20, 92, true, "157"), ...woerter(10, 30, true, "lll")])).toBe(true);
  });

  it("ist nicht klar, wenn sie verwackelt ist", () => {
    expect(klarLesbar(woerter(30, 45))).toBe(false);
    expect(klarLesbar([...woerter(5, 85), ...woerter(40, 30)])).toBe(false);
  });

  it("gilt nicht für volle Textseiten: Dort bleiben immer ein paar Wörter klar", () => {
    expect(klarLesbar([...woerter(100, 85), ...woerter(200, 30)])).toBe(false);
  });

  it("gilt für eine volle Tabelle, wenn ihre Kanten gestochen scharf sind", () => {
    const tabelle = [...woerter(27, 90), ...woerter(35, 30)];
    expect(klarLesbar(tabelle, 6600)).toBe(true);
    expect(klarLesbar(tabelle, 3000)).toBe(false);
    expect(klarLesbar([...woerter(8, 85), ...woerter(240, 25)], 6600)).toBe(false);
  });
});

describe("Quer gedruckte Seite", () => {
  it("wird erkannt, wenn ihre Schrift erst gedreht waagrecht steht", () => {
    expect(querGedruckt(woerter(20, 90, false), woerter(20, 90))).toBe(true);
    expect(querGedruckt([], woerter(6, 90))).toBe(true);
  });

  it("nicht bei einer Tabelle mit senkrechten Überschriften oder nur Zahlen", () => {
    expect(querGedruckt(woerter(30, 90), woerter(9, 90))).toBe(false);
    expect(querGedruckt([], woerter(30, 90, true, "1339"))).toBe(false);
  });

  it("steht waagrecht, wenn die meisten klaren Wörter es tun", () => {
    expect(stehtWaagrecht([...woerter(10, 90), ...woerter(4, 90, false)])).toBe(true);
    expect(stehtWaagrecht([...woerter(2, 90), ...woerter(10, 90, false)])).toBe(false);
    expect(stehtWaagrecht([])).toBe(true);
  });
});
