// @vitest-environment node
import { describe, expect, it } from "vitest";
import { kaumAufrechterText, klareZeilen, klarLesbar, querGedruckt, stehtWaagrecht, unterschriftIn, type WortMitLage } from "@/lib/scan/pruefung";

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

describe("kaumAufrechterText", () => {
  it("eine Tafel ohne oder mit senkrecht gelesener Unterschrift wird auch quer gelesen", () => {
    expect(kaumAufrechterText([])).toBe(true);
    expect(kaumAufrechterText(woerter(20, 90, false))).toBe(true);
    expect(kaumAufrechterText(woerter(20, 40))).toBe(true);
  });

  it("eine Tafel mit klar gelesener Unterschrift bleibt aufrecht", () => {
    expect(kaumAufrechterText(woerter(8, 90))).toBe(false);
  });
});

describe("unterschriftIn", () => {
  it("findet die senkrecht gedruckte Unterschrift einer Tafel, auch eine kurze", () => {
    expect(unterschriftIn([], [[], woerter(3, 90), []])).toBe(1);
    expect(unterschriftIn(woerter(8, 40), [woerter(1, 90), [], woerter(9, 90)])).toBe(2);
  });

  it("findet eine aufrechte Unterschrift, die neben dem Bild unterging", () => {
    expect(unterschriftIn(woerter(3, 90), [woerter(9, 90), [], []])).toBe(0);
  });

  it("lässt kurze Textseiten und Tafeln ohne Unterschrift, wie sie sind", () => {
    expect(unterschriftIn(woerter(5, 90), [woerter(5, 90), [], []])).toBe(-1);
    expect(unterschriftIn(woerter(2, 90), [woerter(2, 90), woerter(4, 90), []])).toBe(-1);
    expect(unterschriftIn([], [woerter(1, 90), woerter(2, 90), []])).toBe(-1);
  });
});

describe("klareZeilen", () => {
  const gelesen = [...["Brüssel", "Chroniques", "Conquestes"].map((text) => ({ text, sicherheit: 92 })), { text: "iuml", sicherheit: 30 }];

  it("behält die Unterschrift und lässt den Zeichenmüll aus dem Bild weg", () => {
    expect(klareZeilen("N iuml Aag\nT 9 Nr. 99 Brüssel,\nChroniques et Conquestes", [...gelesen, { text: "Brüssel,", sicherheit: 90 }])).toBe("T 9 Nr. 99 Brüssel,\nChroniques et Conquestes");
  });

  it("behält auch Zeilen der Unterschrift, die nur recht sicher gelesen sind", () => {
    const blass = ["fol,", "Tavernier"].map((text) => ({ text, sicherheit: 68 }));
    expect(klareZeilen("Aag iuml Nna\nfol, 289. J. de Tavernier", [...gelesen, ...blass])).toBe("fol, 289. J. de Tavernier");
  });

  it("gibt nichts zurück, wenn kaum ein Wort klar ist", () => {
    expect(klareZeilen("Brüssel iuml", gelesen.slice(0, 1))).toBe("");
  });
});
