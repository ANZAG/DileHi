import { describe, expect, it } from "vitest";
import { abschnittsGrenzen, textAusWordXml } from "@/lib/scan/ohnePdf";

/** Ein weisses Bild mit Textzeilen: je 10 Punkte hoch schwarz-weiss gestreift, dann 10 Punkte Abstand. */
function seite(breite: number, hoehe: number) {
  const daten = new Uint8ClampedArray(breite * hoehe * 4).fill(255);
  for (let y = 0; y < hoehe; y++) {
    if (y % 20 >= 10) continue;
    for (let x = 0; x < breite; x += 2) daten.fill(0, (y * breite + x) * 4, (y * breite + x) * 4 + 3);
  }
  return { breite, hoehe, daten };
}

describe("abschnittsGrenzen", () => {
  it("schneidet ein langes Bild nur zwischen den Zeilen und lässt nichts aus", () => {
    const grenzen = abschnittsGrenzen(seite(40, 1000), 205, 40);
    expect(grenzen[0]).toBe(0);
    expect(grenzen.at(-1)).toBe(1000);
    for (const g of grenzen.slice(1, -1)) expect(g % 20).toBeGreaterThanOrEqual(10);
    grenzen.slice(1).forEach((g, i) => {
      expect(g).toBeGreaterThan(grenzen[i]);
      expect(g - grenzen[i]).toBeLessThanOrEqual(245);
    });
  });

  it("lässt ein kurzes Bild ganz", () => {
    expect(abschnittsGrenzen(seite(40, 200), 205, 40)).toEqual([0, 200]);
  });
});

describe("textAusWordXml", () => {
  it("macht aus Absätzen Zeilen und löst Umbrüche und Sonderzeichen auf", () => {
    const xml = '<w:document><w:body><w:p w:rsidR="1"><w:r><w:t>Mehl</w:t><w:tab/><w:t>250 g</w:t></w:r></w:p><w:p/>'
      + "<w:p><w:r><w:t>Salz &amp; Pfeffer</w:t><w:br/><w:t>nach Geschmack</w:t></w:r></w:p></w:body></w:document>";
    expect(textAusWordXml(xml)).toBe("Mehl 250 g\nSalz & Pfeffer nach Geschmack");
  });
});
