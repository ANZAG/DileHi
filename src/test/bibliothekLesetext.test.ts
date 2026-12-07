import { describe, expect, it } from "vitest";
import { belegeAlsFussnoten, fuerLesende } from "@/lib/bibliothek";

describe("belegeAlsFussnoten", () => {
  it("macht aus einer Klammer mit Kartennummern Fußnoten am vorigen Wort", () => {
    expect(belegeAlsFussnoten("gedeckt war der Bedarf 1918 (PI21-0055).")).toBe(
      'gedeckt war der Bedarf 1918[PI21-0055](/intern/bibliothek/karte/PI21-0055 "fussnote").'
    );
  });

  it("trennt mehrere Nummern in einer Klammer", () => {
    expect(belegeAlsFussnoten("Stahl (PI21-0055, PI21-0056; ZEB-0001 und ZEB-0002)")).toBe(
      "Stahl" +
        '[PI21-0055](/intern/bibliothek/karte/PI21-0055 "fussnote")' +
        '[PI21-0056](/intern/bibliothek/karte/PI21-0056 "fussnote")' +
        '[ZEB-0001](/intern/bibliothek/karte/ZEB-0001 "fussnote")' +
        '[ZEB-0002](/intern/bibliothek/karte/ZEB-0002 "fussnote")'
    );
  });

  it("lässt Klammern mit weiterem Text und Bildtafeln stehen", () => {
    const text = "nicht belegt (PI21-0055 nennt 1917) und Fotos (PI21-T26, PI21-T29)";
    expect(belegeAlsFussnoten(text)).toBe(text);
  });
});

describe("fuerLesende", () => {
  it("nimmt die Herkunftszeile und das Etikett „Einordnung“ heraus", () => {
    const text = "**Einordnung:** Bei der Arbeit genügt das Skapulier.\n\n*Aus dem Themenpaket 2026-11-12_ZEB-kukulle.md, übernommen von Z0 am 13.11.2026.*";
    expect(fuerLesende(text)).toBe("Bei der Arbeit genügt das Skapulier.");
  });

  it("lässt gewöhnlichen Text unverändert", () => {
    expect(fuerLesende("Der Helm war matt feldgrau.")).toBe("Der Helm war matt feldgrau.");
  });
});
