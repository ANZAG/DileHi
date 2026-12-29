// @vitest-environment node
import { describe, expect, it } from "vitest";
import { exifDrehung, GANZES_BILD, liegtAufDerSeite } from "@/lib/scan/buchImFoto";

/** Der Anfang eines JPEG mit einer Drehung im EXIF-Block. */
function jpegKopf(wert: number, klein: boolean, davor: number[] = []): DataView {
  const u16 = (v: number) => (klein ? [v & 255, v >> 8] : [v >> 8, v & 255]);
  const u32 = (v: number) => (klein ? [...u16(v & 0xffff), ...u16(v >>> 16)] : [...u16(v >>> 16), ...u16(v & 0xffff)]);
  const feld = [...u16(0x0112), ...u16(3), ...u32(1), ...u16(wert), 0, 0];
  const tiff = [...(klein ? [0x49, 0x49] : [0x4d, 0x4d]), ...u16(42), ...u32(8), ...u16(1), ...feld, ...u32(0)];
  const exif = [0x45, 0x78, 0x69, 0x66, 0, 0, ...tiff];
  const laenge = exif.length + 2;
  return new DataView(new Uint8Array([0xff, 0xd8, ...davor, 0xff, 0xe1, laenge >> 8, laenge & 255, ...exif, 0xff, 0xda, 0, 2]).buffer);
}

describe("Drehung der Kamera", () => {
  it("liest sie in beiden Bytefolgen", () => {
    expect(exifDrehung(jpegKopf(6, false))).toBe(90);
    expect(exifDrehung(jpegKopf(8, true))).toBe(270);
    expect(exifDrehung(jpegKopf(3, true))).toBe(180);
    expect(exifDrehung(jpegKopf(1, false))).toBe(0);
  });

  it("überspringt andere Blöcke und kommt mit fremden Dateien zurecht", () => {
    expect(exifDrehung(jpegKopf(6, false, [0xff, 0xe0, 0, 4, 1, 1]))).toBe(90);
    expect(exifDrehung(new DataView(new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0, 0]).buffer))).toBe(0);
    expect(exifDrehung(new DataView(new ArrayBuffer(0)))).toBe(0);
    const ganz = jpegKopf(6, false);
    for (let n = 2; n < ganz.byteLength; n++) expect(() => exifDrehung(new DataView(ganz.buffer, 0, n))).not.toThrow();
  });
});

describe("Buch auf der Seite", () => {
  it("erkennt eine Doppelseite, die höher als breit im Foto steht", () => {
    expect(liegtAufDerSeite(GANZES_BILD, 3024, 4032)).toBe(true);
    expect(liegtAufDerSeite(GANZES_BILD, 4032, 3024)).toBe(false);
  });
});
