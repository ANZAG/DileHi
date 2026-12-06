import { describe, expect, it } from "vitest";
import { hexToHsl, hslToHex, hslToTokens, isDark, kontrast, lesbareSchriftfarbe, readableInk } from "@/lib/farben";

/**
 * Farbumrechnung für das Erscheinungsbild.
 *
 * Der Grund für diese Tests ist nicht die Mathematik, sondern der Ernstfall:
 * Ein fremder Verein stellt seine Vereinsfarbe ein, und die Knöpfe werden
 * unlesbar. Das merkt man nicht beim Entwickeln – bei uns ist die Farbe ja
 * orange und passt.
 */

describe("hexToHsl", () => {
  it("rechnet unsere Vereinsfarbe richtig um", () => {
    // #dd9933 ist der Wert aus app_settings. Im Stylesheet steht 36 72% 55% –
    // von Hand gerundet, exakt sind es 36 71% 53%. Der kaum sichtbare
    // Unterschied ist der Preis dafür, dass die Farbe aus der Datenbank
    // kommt statt aus der Datei.
    expect(hexToHsl("#dd9933")).toEqual({ h: 36, s: 71, l: 53 });
  });

  it("versteht Kurzform und fehlende Raute", () => {
    expect(hexToHsl("#fff")).toEqual({ h: 0, s: 0, l: 100 });
    expect(hexToHsl("dd9933")).toEqual(hexToHsl("#dd9933"));
    expect(hexToHsl("  #DD9933 ")).toEqual(hexToHsl("#dd9933"));
  });

  it("kommt mit Grautönen zurecht (keine Division durch null)", () => {
    expect(hexToHsl("#808080")).toEqual({ h: 0, s: 0, l: 50 });
    expect(hexToHsl("#000000")).toEqual({ h: 0, s: 0, l: 0 });
  });

  it.each(["", "#12345", "#gggggg", "blau", "#1234567"])(
    "gibt bei %s null zurück statt etwas Falschem",
    (eingabe) => {
      expect(hexToHsl(eingabe)).toBeNull();
    }
  );

  it("liefert die Schreibweise, die Tailwind erwartet", () => {
    expect(hslToTokens({ h: 36, s: 72, l: 55 })).toBe("36 72% 55%");
  });
});

describe("lesbare Schrift auf der Vereinsfarbe", () => {
  it("setzt dunkle Schrift auf helle Flächen", () => {
    expect(readableInk("#ffff00")).toBe("220 25% 10%"); // Gelb
    expect(readableInk("#ffffff")).toBe("220 25% 10%");
  });

  it("setzt helle Schrift auf dunkle Flächen", () => {
    expect(readableInk("#003366")).toBe("0 0% 100%"); // Dunkelblau
    expect(readableInk("#000000")).toBe("0 0% 100%");
  });

  it("wiegt Grün schwerer als Blau", () => {
    // Ohne die wahrnehmungsgerechte Gewichtung gälte reines Blau als hell und
    // bekäme schwarze Schrift, die niemand lesen kann. Umgekehrt ist reines
    // Grün hell, obwohl eine einfache Schwelle es für dunkel hält – deshalb
    // rechnet die Funktion nach WCAG.
    expect(readableInk("#0000ff")).toBe("0 0% 100%");
    expect(readableInk("#00ff00")).toBe("220 25% 10%");
  });

  it("trifft die eigene Vereinsfarbe wie das Stylesheet", () => {
    // Im Stylesheet steht --primary-foreground: 220 25% 10% auf dem Orange.
    expect(readableInk("#dd9933")).toBe("220 25% 10%");
  });

  it("wählt auf mittlerem Grau die besser lesbare Schrift", () => {
    // Schwarz auf #808080 hat rund 5,3:1, Weiss nur 3,9:1.
    expect(readableInk("#808080")).toBe("220 25% 10%");
  });

  it("verträgt Unsinn, ohne die Seite zu zerlegen", () => {
    expect(readableInk("keine farbe")).toBe("0 0% 100%");
  });
});

describe("isDark", () => {
  it("erkennt, was als dunkler Grund taugt", () => {
    expect(isDark("#1c1917")).toBe(true);
    expect(isDark("#f5f5f4")).toBe(false);
    // Eine helle "dunkle Farbe" wird verworfen, statt die Seite unlesbar zu
    // machen - siehe useBranding.
    expect(isDark("#ffffff")).toBe(false);
  });

  it("sagt bei Unsinn nein", () => {
    expect(isDark("#xyz")).toBe(false);
  });
});

describe("kontrast – für die Anzeige im Erscheinungsbild", () => {
  it("misst Schwarz auf Weiss als 21 : 1", () => {
    expect(kontrast("#000000", "#ffffff")).toBeCloseTo(21, 5);
  });

  it("ist gleich, egal welche Farbe zuerst steht", () => {
    expect(kontrast("#dc9832", "#f9f8f6")).toBeCloseTo(kontrast("#f9f8f6", "#dc9832")!, 10);
  });

  it("hält das Orange von dilehi.de als Schrift für zu blass", () => {
    // Gemessen auf der Seite: 2,2 : 1 auf dem Seitengrund.
    expect(kontrast("#dc9832", "#f9f8f6")!).toBeLessThan(3);
  });

  it("gibt bei ungültiger Farbe nichts zurück", () => {
    expect(kontrast("#xyz", "#ffffff")).toBeNull();
  });
});

describe("lesbareSchriftfarbe", () => {
  // #f4f2ee ist die Flächenfarbe aus app_settings; daraus wird der Kasten,
  // auf dem im Mitgliederbereich der größte Teil der Schrift steht.
  const flaeche = "#f4f2ee";

  it("macht die Vereinsfarbe als Schrift lesbar", () => {
    const ton = lesbareSchriftfarbe("#dd9933", flaeche)!;
    expect(kontrast(ton, flaeche)!).toBeGreaterThanOrEqual(4.5);
  });

  it("dunkelt nur so weit ab, wie nötig", () => {
    const ton = lesbareSchriftfarbe("#dd9933", flaeche)!;
    // Eine halbe Stufe heller würde das Maß schon verfehlen.
    const hsl = hexToHsl(ton)!;
    expect(hsl.l).toBeLessThan(hexToHsl("#dd9933")!.l);
    expect(kontrast(hslToHex({ ...hsl, l: hsl.l + 1 }), flaeche)!).toBeLessThan(4.5);
  });

  it("behält den Farbton bei", () => {
    const ton = lesbareSchriftfarbe("#dd9933", flaeche)!;
    expect(hexToHsl(ton)!.h).toBe(hexToHsl("#dd9933")!.h);
  });

  it("lässt eine ohnehin dunkle Vereinsfarbe unverändert", () => {
    expect(lesbareSchriftfarbe("#1c3f94", flaeche)).toBe("#1c3f94");
  });

  it("gibt bei ungültiger Farbe nichts zurück", () => {
    expect(lesbareSchriftfarbe("#xyz", flaeche)).toBeNull();
    expect(lesbareSchriftfarbe("#dd9933", "nicht-hex")).toBeNull();
  });
});
