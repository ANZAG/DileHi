/**
 * Leinwände und kleine Vorschaubilder – sparsam mit dem Speicher.
 *
 * Safari auf dem iPhone gibt einer Seite nur begrenzt Speicher für
 * Leinwände und lädt sie neu, wenn es zu viel wird. Eine Leinwand in voller
 * Kameragrösse belegt über 30 MB, bis der Speicherbereiniger sie irgendwann
 * holt; auf null gesetzt, gibt sie ihn sofort frei.
 */

/** Den Speicher einer Leinwand sofort freigeben. */
export function leinwandFreigeben(c: HTMLCanvasElement): void {
  c.width = 0;
  c.height = 0;
}

/** Breite der Vorschaubilder in der Seitenliste (Punkte). */
const VORSCHAU_BREITE = 360;

/**
 * Ein kleines JPEG für die Seitenliste. Ein ganzes Seitenbild belegt
 * entpackt rund 7 MB; bei hundert Seiten wären das 700 MB.
 *
 * @returns Das verkleinerte Bild, oder das Original, wenn es schon klein ist
 *          oder sich nicht verkleinern lässt.
 */
export async function vorschauBild(bild: Blob): Promise<Blob> {
  if (typeof createImageBitmap === "undefined" || typeof document === "undefined") return bild;
  try {
    const bmp = await createImageBitmap(bild);
    if (bmp.width <= VORSCHAU_BREITE) { bmp.close(); return bild; }
    const c = document.createElement("canvas");
    c.width = VORSCHAU_BREITE;
    c.height = Math.max(1, Math.round((bmp.height * VORSCHAU_BREITE) / bmp.width));
    const ctx = c.getContext("2d")!;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(bmp, 0, 0, c.width, c.height);
    bmp.close();
    const klein = await new Promise<Blob | null>((ok) => c.toBlob(ok, "image/jpeg", 0.8));
    leinwandFreigeben(c);
    return klein ?? bild;
  } catch {
    return bild;
  }
}
