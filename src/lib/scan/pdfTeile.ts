import { PDFDocument } from "pdf-lib";

/** So gross darf ein Teil höchstens sein: Der Microsoft-365-Konnektor von Claude liest keine Dateien über 10 MB. */
export const TEIL_HOECHSTENS = 9_000_000;

/** Ein Ausschnitt aus einem PDF. */
export interface PdfTeil {
  /** Erste und letzte Seite, gezählt im ganzen PDF ab 1. */
  von: number;
  bis: number;
  bytes: Uint8Array;
}

/** Volle Zehner: „Seiten 41–80“ findet man leichter als „Seiten 44–86“. */
const runden = (seiten: number) => (seiten >= 10 ? Math.floor(seiten / 10) * 10 : Math.max(1, seiten));

/**
 * Teilt ein PDF in Stücke unter einer Höchstgrösse. Bilder und Textebene
 * bleiben, wie sie sind.
 *
 * @param pdf        Das ganze PDF; es wird nicht verändert.
 * @param hoechstens Höchstgrösse eines Teils in Bytes. Nur eine einzelne
 *                   Seite, die schon allein grösser ist, liegt darüber.
 */
export async function inTeile(pdf: Uint8Array, hoechstens = TEIL_HOECHSTENS): Promise<PdfTeil[]> {
  const ganz = await PDFDocument.load(pdf, { updateMetadata: false });
  const seiten = ganz.getPageCount();
  const titel = ganz.getTitle();
  const teile: PdfTeil[] = [];

  const ausschneiden = async (von: number, bis: number): Promise<void> => {
    const teil = await PDFDocument.create({ updateMetadata: false });
    const kopien = await teil.copyPages(ganz, Array.from({ length: bis - von + 1 }, (_, i) => von - 1 + i));
    for (const seite of kopien) teil.addPage(seite);
    if (titel) teil.setTitle(`${titel}, PDF-Seiten ${von}–${bis}`);
    const bytes = await teil.save();
    if (bytes.length < hoechstens || von === bis) {
      teile.push({ von, bis, bytes });
      return;
    }
    const mitte = von + runden(Math.ceil((bis - von + 1) / 2)) - 1;
    await ausschneiden(von, mitte);
    await ausschneiden(mitte + 1, bis);
  };

  // Etwas Luft, weil Seiten mit Bildern grösser sind als der Durchschnitt.
  const jeTeil = runden(Math.floor((hoechstens * 0.9) / (pdf.length / seiten)));
  for (let von = 1; von <= seiten; von += jeTeil) await ausschneiden(von, Math.min(seiten, von + jeTeil - 1));
  return teile;
}
