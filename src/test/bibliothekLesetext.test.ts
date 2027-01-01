import { describe, expect, it } from "vitest";
import { belegeAlsFussnoten, fuerLesende, hintergrundOhneBeleg } from "@/lib/bibliothek";

describe("belegeAlsFussnoten", () => {
  it("lässt ein Ausrufezeichen vor dem Beleg kein Bild daraus machen", () => {
    expect(belegeAlsFussnoten("„Wirf mir her!“ oder: Wirf her! (SPIEL-0250)")).not.toContain("![");
  });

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

  it("lässt Klammern mit weiterem Text stehen", () => {
    const text = "nicht belegt (PI21-0055 nennt 1917) und Fotos (siehe PI21-T26)";
    expect(belegeAlsFussnoten(text)).toBe(text);
  });

  it("macht Tafeln in Klammern zu Fußnoten, allein und gemischt mit Karten", () => {
    const tafel = (id: string) => `[${id}](/intern/bibliothek/tafel/${id} "fussnote")`;
    const karte = (id: string) => `[${id}](/intern/bibliothek/karte/${id} "fussnote")`;
    expect(belegeAlsFussnoten("Röcke verschiedener Ausführung (PI21-T05).")).toBe(`Röcke verschiedener Ausführung${tafel("PI21-T05")}.`);
    expect(belegeAlsFussnoten("Mantel (PI21-T25, PI21-0085)")).toBe(`Mantel${tafel("PI21-T25")}${karte("PI21-0085")}`);
    expect(belegeAlsFussnoten("Fotos (PI21-T64, PI21-T65, PI21-T66)")).toBe(
      `Fotos${tafel("PI21-T64")}${tafel("PI21-T65")}${tafel("PI21-T66")}`
    );
  });

  it("lässt eine Tafel im Satz und Themenseiten in Klammern stehen", () => {
    const text = "Das Datum steht auf PI21-T68. Mehr dazu (PI21-ausruestung-mantel).";
    expect(belegeAlsFussnoten(text)).toBe(text);
  });
});

describe("fuerLesende", () => {
  it("nimmt die Herkunftszeile und das Etikett „Einordnung“ heraus", () => {
    const text = "**Einordnung:** Bei der Arbeit genügt das Skapulier.\n\n*Aus dem Themenpaket 2026-11-12_ZEB-kukulle.md, übernommen von Z0 am 13.11.2026.*";
    expect(fuerLesende(text)).toBe("Bei der Arbeit genügt das Skapulier.");
  });

  it("nimmt „(Einordnung)“ für Lesende heraus und lässt es Pflegenden dezent", () => {
    const text = "Die alten Röcke und Mäntel wurden aber weitergetragen (Einordnung). Neu kam der Mantel (PI21-0085).";
    expect(fuerLesende(text)).toBe("Die alten Röcke und Mäntel wurden aber weitergetragen. Neu kam der Mantel (PI21-0085).");
    expect(fuerLesende(text, { einordnungZeigen: true })).toBe(
      "Die alten Röcke und Mäntel wurden aber weitergetragen [(Einordnung)](#einordnung). Neu kam der Mantel (PI21-0085)."
    );
  });

  it("lässt „(Einordnung)“ für die Prüfung beim Einlesen gelten", () => {
    expect(hintergrundOhneBeleg("Die alten Röcke wurden weitergetragen (Einordnung). Ohne alles.")).toEqual(["Ohne alles."]);
  });

  it("trennt nach einer Klammer auch vor einer Jahreszahl, aber nicht nach einem Anfangsbuchstaben", () => {
    expect(hintergrundOhneBeleg("Die Namen passen dazu (Einordnung). 1306 ist P. Beispiel im Amt (TST-0001).")).toEqual([]);
    expect(hintergrundOhneBeleg("Das steht fest (TST-0001). 1306 ist unbelegt.")).toEqual(["1306 ist unbelegt."]);
  });

  it("hält „hl.“ nicht für ein Satzende", () => {
    expect(hintergrundOhneBeleg("Der Rock des hl. Beispiel ist erhalten (TST-0001). Die Röcke der Hll. Drei auch (TST-0002).")).toEqual([]);
  });

  it("lässt gewöhnlichen Text unverändert", () => {
    expect(fuerLesende("Der Helm war matt feldgrau.")).toBe("Der Helm war matt feldgrau.");
  });
});
