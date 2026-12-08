// @vitest-environment node
import { describe, expect, it } from "vitest";
import { wortKorrigieren, zweifelhafteWoerter } from "@/lib/scan/korrektur";
import type { Wort } from "@/lib/scan/pdf";

/**
 * Gegenlesen: Nur unsichere Wörter kommen zur Durchsicht, und eine
 * Berichtigung trifft genau die Stelle, die gemeint ist – nicht ein
 * gleichlautendes Wort weiter oben.
 */

const wort = (text: string, sicher?: number): Wort => ({ text, x0: 0, y0: 0, x1: 1, y1: 1, sicher });

describe("Gegenlesen", () => {
  it("zeigt nur unsichere Wörter mit Buchstaben oder Ziffern", () => {
    const w = [wort("Das", 95), wort("Mi1itär", 41), wort("....", 10), wort("1806", 55), wort("alt")];
    expect(zweifelhafteWoerter(w)).toEqual([1, 3]);
  });

  it("berichtigt die gemeinte Fundstelle", () => {
    const seite = { text: "die Thür und die Thür\nder Thür", woerter: [wort("die"), wort("Thür"), wort("und"), wort("die"), wort("Thür", 30), wort("der"), wort("Thür")] };
    const neu = wortKorrigieren(seite, 4, "Tür");
    expect(neu.text).toBe("die Thür und die Tür\nder Thür");
    expect(neu.woerter[4]).toMatchObject({ text: "Tür", sicher: 100 });
    expect(neu.woerter[1].text).toBe("Thür");
  });

  it("leer heisst: kein Wort, fällt weg", () => {
    const seite = { text: "Das ~ Militär", woerter: [wort("Das"), wort("~", 5), wort("Militär")] };
    const neu = wortKorrigieren(seite, 1, "");
    expect(neu.text).toBe("Das Militär");
    expect(neu.woerter.map((w) => w.text)).toEqual(["Das", "Militär"]);
  });

  it("Sonderzeichen im Wort stören nicht", () => {
    const seite = { text: "S. (17) fort", woerter: [wort("S."), wort("(17)", 40), wort("fort")] };
    expect(wortKorrigieren(seite, 1, "(171)").text).toBe("S. (171) fort");
  });
});
