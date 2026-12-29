/**
 * Leinwände und kleine Vorschaubilder – sparsam mit dem Speicher.
 *
 * Safari auf dem iPhone gibt einer Seite nur begrenzt Speicher für
 * Leinwände und lädt sie neu, wenn es zu viel wird. Eine Leinwand in voller
 * Kameragrösse belegt über 30 MB, bis der Speicherbereiniger sie irgendwann
 * holt; auf null gesetzt, gibt sie ihn sofort frei.
 */

import type { Graubild } from "./fotolage";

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

/** Ein Seitenbild um 90° oder 270° im Uhrzeigersinn drehen, als JPEG. */
export async function jpegDrehen(bild: Blob, grad: 90 | 270): Promise<Blob> {
  const bmp = await createImageBitmap(bild);
  const c = document.createElement("canvas");
  c.width = bmp.height;
  c.height = bmp.width;
  const ctx = c.getContext("2d")!;
  ctx.translate(c.width / 2, c.height / 2);
  ctx.rotate((grad * Math.PI) / 180);
  ctx.drawImage(bmp, -bmp.width / 2, -bmp.height / 2);
  bmp.close();
  const neu = await new Promise<Blob>((ok, fehler) => c.toBlob((b) => (b ? ok(b) : fehler(new Error("Drehen fehlgeschlagen."))), "image/jpeg", 0.85));
  leinwandFreigeben(c);
  return neu;
}

/** Ein Bild als kleines Graubild, die lange Seite `kante` Punkte. */
export function graubild(bild: CanvasImageSource, breite: number, hoehe: number, kante: number): Graubild {
  const f = Math.min(1, kante / Math.max(breite, hoehe));
  const c = document.createElement("canvas");
  c.width = Math.max(1, Math.round(breite * f));
  c.height = Math.max(1, Math.round(hoehe * f));
  const ctx = c.getContext("2d", { willReadFrequently: true })!;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(bild, 0, 0, c.width, c.height);
  const farbig = ctx.getImageData(0, 0, c.width, c.height).data;
  const daten = new Uint8ClampedArray(c.width * c.height);
  for (let i = 0; i < daten.length; i++) daten[i] = (farbig[i * 4] * 77 + farbig[i * 4 + 1] * 150 + farbig[i * 4 + 2] * 29) >> 8;
  const grau = { breite: c.width, hoehe: c.height, daten };
  leinwandFreigeben(c);
  return grau;
}
