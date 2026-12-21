import { alsIso } from "../datum";
import type { PdfAngaben } from "./pdf";
import type { BuchAngaben, Sitzung, Weiche } from "./speicher";

/**
 * Was ein gescanntes Buch als PDF ausmacht – Name, Titel, Angaben. Gleich
 * im Browser (wenige neu fotografierte Seiten) und auf dem Server (ganze
 * Bücher, scripts/quellen-nachbearbeiten.ts), damit beide dasselbe PDF bauen.
 */

/** Dateiname aus Titel und Datum; Zeichen, die SharePoint nicht mag, ersetzt der Server. */
export function dateiname(titel: string, heute = new Date()): string {
  const datum = alsIso(heute);
  const sauber = titel.replace(/\s+/g, " ").trim().slice(0, 120) || "Scan";
  return `${sauber} (Scan ${datum}).pdf`;
}

/** Die Seiten des Buches in ihrer Reihenfolge. */
export function seitenInReihenfolge(s: Pick<Sitzung, "aufnahmen">) {
  return s.aufnahmen.flatMap((a) => a.seiten);
}

/** Titel des PDFs: wie auf dem Titelblatt, sonst der beim Start getippte Name. */
export function buchTitel(weiche: Weiche, angaben: BuchAngaben = {}): string {
  return weiche.art === "ersetzen" ? `${weiche.titel} – neue Seiten ${weiche.seiten.join(", ")}` : angaben.titel || weiche.titel;
}

/** Titel, Autor, Thema, Stichwörter und Zählung fürs PDF (ohne Schrift). */
export function pdfAngaben(weiche: Weiche, angaben: BuchAngaben, titel: string): Omit<PdfAngaben, "schrift"> {
  return {
    titel,
    autor: angaben.autor,
    thema: [angaben.autor, titel, angaben.jahr].filter(Boolean).join(", "),
    stichwoerter: ["DileHi", "Quellensammlung", ...("epoch" in weiche ? [weiche.epoch] : []), ...(angaben.jahr ? [angaben.jahr] : [])],
    zaehlung: angaben.zaehlung,
  };
}
