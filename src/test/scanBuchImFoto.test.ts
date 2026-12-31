// @vitest-environment node
import { describe, expect, it } from "vitest";
import { exifDrehung, GANZES_BILD, liegtAufDerSeite, nurEineSeite, zuschnittVeraltet, type BuchFund } from "@/lib/scan/buchImFoto";
import { viereckDrehenUm, type Viereck } from "@/lib/scan/geometrie";
import type { Zuschnitt } from "@/lib/scan/verarbeitungKern";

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

const rechteck = (x0: number, y0: number, x1: number, y1: number): Viereck => [{ x: x0, y: y0 }, { x: x1, y: y0 }, { x: x1, y: y1 }, { x: x0, y: y1 }];

describe("Nur eine der beiden Seiten gefunden", () => {
  it("erkennt es im Querformat daran, dass der Rahmen neben der Mitte sitzt", () => {
    expect(nurEineSeite(rechteck(0.5, 0.05, 0.95, 0.95), 4032, 3024)).toBe(true);
    expect(nurEineSeite(rechteck(0.25, 0.02, 0.75, 0.98), 4032, 3024)).toBe(false);
  });

  it("nicht bei einer ganzen Doppelseite und nicht im Hochformat", () => {
    expect(nurEineSeite(rechteck(0.05, 0.05, 0.95, 0.95), 4032, 3024)).toBe(false);
    expect(nurEineSeite(rechteck(0, 0.02, 0.6, 0.98), 3024, 4032)).toBe(false);
  });
});

describe("Zuschnitt eines übernommenen Fotos erneuern", () => {
  const HALB = rechteck(0.5, 0.05, 0.95, 0.95), GANZ = rechteck(0.05, 0.05, 0.95, 0.95);
  const alt = (viereck: Viereck, drehung: Zuschnitt["drehung"] = 0): Zuschnitt => ({ viereck, drehung, doppelseite: true, bund: 0.5, farbig: false });
  const fund = (mehr: Partial<BuchFund>): BuchFund => ({ viereck: GANZ, drehung: 0, querformat: true, ...mehr });

  it("wenn eine einzelne Seite gedreht und geteilt wurde, auch nachdem sie auf den Kopf gestellt war", () => {
    expect(zuschnittVeraltet(alt(viereckDrehenUm(HALB, 90), 90), false, fund({ vorher: HALB }))).toBe(true);
    expect(zuschnittVeraltet(alt(viereckDrehenUm(HALB, 270), 270), true, fund({}))).toBe(true);
  });

  it("wenn der alte Rahmen mitten im Buch endete", () => {
    expect(zuschnittVeraltet(alt(HALB), false, fund({ vorher: HALB }))).toBe(true);
    expect(zuschnittVeraltet(alt(viereckDrehenUm(HALB, 180), 180), true, fund({ vorher: HALB }))).toBe(true);
    // Ein anderes Gerät verkleinert das Foto etwas anders: Die Ecken wandern, der Rand am Bild bleibt.
    const anderesGeraet: Viereck = [{ x: 0.5, y: 0.08 }, { x: 0.92, y: 0.05 }, { x: 0.95, y: 0.91 }, { x: 0.5, y: 0.93 }];
    expect(zuschnittVeraltet(alt(anderesGeraet), false, fund({ vorher: HALB }))).toBe(true);
  });

  it("nicht, wenn er von Hand gezogen ist oder schon stimmt", () => {
    expect(zuschnittVeraltet(alt(rechteck(0.46, 0.09, 0.91, 0.91)), false, fund({ vorher: HALB }))).toBe(false);
    expect(zuschnittVeraltet(alt(GANZ), false, fund({}))).toBe(false);
  });

  it("bei einem Buch auf der Seite nur, solange niemand die Seiten gerichtet hat", () => {
    const quer = fund({ drehung: 90, querformat: false });
    expect(zuschnittVeraltet(alt(GANZ), false, quer)).toBe(true);
    expect(zuschnittVeraltet(alt(GANZ), true, quer)).toBe(false);
    expect(zuschnittVeraltet(alt(GANZ, 90), false, quer)).toBe(false);
  });

  it("bei einem Einband, wenn nur das helle Bild darauf ausgeschnitten war", () => {
    const einzeln = (viereck: Viereck): Zuschnitt => ({ ...alt(viereck), doppelseite: false });
    const einband = fund({ querformat: false, vorher: HALB });
    expect(zuschnittVeraltet(einzeln(rechteck(0.52, 0.08, 0.93, 0.97)), false, einband)).toBe(true);
    expect(zuschnittVeraltet(einzeln(GANZ), false, einband)).toBe(false);
    expect(zuschnittVeraltet(einzeln(HALB), false, fund({ querformat: false }))).toBe(false);
  });
});
