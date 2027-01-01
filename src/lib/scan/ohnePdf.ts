import type { Pixel } from "./geometrie";

/* Suchtext aus Quellen, die kein PDF sind (scripts/quellen-nachbearbeiten.ts). */

/** Angenommene Auflösung eines Bildschirmfotos: So gerendert, hat seine Schrift die Grösse, die die Texterkennung gut liest. */
export const ABSCHNITT_PPI = 150;
const ABSCHNITT_HOEHE = 2000;
const SPIELRAUM = 400;

/**
 * Zerlegt ein langes Bild (Bildschirmfoto einer ganzen Internetseite) in
 * Abschnitte und schneidet dabei zwischen den Textzeilen: in der Zeile mit den
 * wenigsten Helligkeitssprüngen. Ganz leere Zeilen gibt es oft nicht, weil
 * neben dem Text Abbildungen stehen.
 *
 * @returns Die Grenzen, von 0 bis zur Bildhöhe.
 */
export function abschnittsGrenzen(bild: Pixel, hoehe = ABSCHNITT_HOEHE, spielraum = SPIELRAUM): number[] {
  const spruenge = (y: number) => {
    let n = 0;
    for (let k = y * bild.breite * 4, ende = k + (bild.breite - 1) * 4; k < ende; k += 4) {
      if (Math.abs(bild.daten[k] - bild.daten[k + 4]) > 40) n++;
    }
    return n;
  };
  const grenzen = [0];
  for (let oben = 0; bild.hoehe - oben > hoehe + spielraum;) {
    let beste = oben + hoehe, wenigste = Infinity;
    for (let y = oben + hoehe - spielraum; y <= oben + hoehe; y++) {
      const n = spruenge(y);
      if (n <= wenigste) { wenigste = n; beste = y; }
    }
    grenzen.push(beste);
    oben = beste;
  }
  return [...grenzen, bild.hoehe];
}

/** Der Text einer Word-Datei aus ihrem `word/document.xml`, ein Absatz je Zeile. */
export function textAusWordXml(xml: string): string {
  return xml
    .replace(/<w:(tab|br|cr)\b[^>]*>/g, " ")
    .replace(/<\/w:p>/g, "\n")
    .replace(/<[^>]+>/g, "")
    .replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, "&")
    .split("\n").map((z) => z.replace(/\s+/g, " ").trim()).filter(Boolean).join("\n");
}
