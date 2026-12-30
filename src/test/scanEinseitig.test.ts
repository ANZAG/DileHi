import { describe, expect, it } from "vitest";
import { einseitigUnscharf, LESBAR_GRENZE } from "@/lib/scan/pruefung";

/** Eine Seite aus vier Spalten: Wörter je Spalte und ihre Sicherheit. */
const seite = (...spalten: [zahl: number, sicherheit: number][]) => spalten.flatMap(([zahl, sicherheit], s) =>
  Array.from({ length: zahl }, (_, i) => ({ text: "Werkmeister", sicherheit: sicherheit + (i % 2 ? 4 : -4), mitte: s * 100 + 100 * ((i + 0.5) / zahl) })));

describe("einseitigUnscharf", () => {
  it("erkennt eine Textseite, deren rechter Rand verwischt ist", () => {
    const wert = einseitigUnscharf(seite([106, 75], [87, 75], [79, 66], [78, 43]));
    expect(wert).not.toBeNull();
    expect(wert!).toBeLessThan(LESBAR_GRENZE);
  });

  it("erkennt eine volle Textseite, die an beiden Rändern leicht doppelt ist", () => {
    expect(einseitigUnscharf(seite([80, 58], [79, 80], [91, 72], [99, 59]))).toBeLessThan(LESBAR_GRENZE);
  });

  it("erkennt eine Bildunterschrift mit verwischtem Ende", () => {
    expect(einseitigUnscharf(seite([46, 81], [65, 79], [48, 75], [36, 37]))).toBeLessThan(LESBAR_GRENZE);
  });

  it("lässt eine gleichmässig scharfe Seite durch", () => {
    expect(einseitigUnscharf(seite([98, 85], [96, 94], [101, 93], [99, 90]))).toBeNull();
  });

  it("lässt Zeichnungen mit wenig Text durch", () => {
    expect(einseitigUnscharf(seite([20, 95], [20, 93], [20, 72], [28, 58]))).toBeNull();
    expect(einseitigUnscharf(seite([28, 67], [38, 58], [36, 51], [25, 83]))).toBeNull();
  });

  it("urteilt nicht über Handschrift, die überall schlecht liest", () => {
    expect(einseitigUnscharf(seite([40, 42], [30, 45], [30, 48], [40, 40]))).toBeNull();
  });

  it("urteilt nicht bei wenigen Wörtern", () => {
    expect(einseitigUnscharf(seite([3, 90], [3, 20]))).toBeNull();
  });
});
