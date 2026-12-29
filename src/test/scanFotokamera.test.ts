// @vitest-environment node
import { afterEach, describe, expect, it, vi } from "vitest";
import { Fotokamera, fotoMoeglich, fotoWunsch, type FotoWunsch } from "@/lib/scan/fotokamera";

/** Das Fotografieren darf scheitern, aber nie hängen bleiben oder endlos aufhalten. */

const spur = {} as MediaStreamTrack;
const bild = new Blob(["x"], { type: "image/jpeg" });

function browserMit(takePhoto: (w?: FotoWunsch) => Promise<Blob>, kann = {}) {
  class ImageCapture {
    getPhotoCapabilities() { return Promise.resolve(kann); }
    takePhoto(w?: FotoWunsch) { return takePhoto(w); }
  }
  vi.stubGlobal("ImageCapture", ImageCapture);
}

afterEach(() => vi.unstubAllGlobals());

describe("Fotogrösse", () => {
  const kann = (b: number, h: number) => ({ imageWidth: { min: 640, max: b }, imageHeight: { min: 480, max: h } });

  it("nimmt das Grösste bis 12 Megapixel", () => {
    expect(fotoWunsch(kann(4032, 3024))).toMatchObject({ imageWidth: 4032, imageHeight: 3024 });
    expect(fotoWunsch(kann(3840, 2160))).toMatchObject({ imageWidth: 3840, imageHeight: 2160 });
  });

  it("fragt bei 48 Megapixeln nach einer Grösse, die 4032 × 3024 trifft", () => {
    const w = fotoWunsch(kann(8064, 6048));
    expect(w.imageWidth! > 3900 && w.imageWidth! <= 4032).toBe(true);
    expect(w.imageHeight! <= 3024).toBe(true);
  });

  it("schaltet den Blitz aus, wo es einen gibt", () => {
    expect(fotoWunsch({ fillLightMode: ["auto", "off"] })).toEqual({ fillLightMode: "off" });
    expect(fotoWunsch({})).toEqual({});
  });
});

describe("Fotokamera", () => {
  it("weiss, ob der Browser es kann", () => {
    expect(fotoMoeglich()).toBe(false);
    browserMit(async () => bild);
    expect(fotoMoeglich()).toBe(true);
  });

  it("liefert das Foto in der gewünschten Grösse", async () => {
    const takePhoto = vi.fn(async () => bild);
    browserMit(takePhoto, { imageWidth: { max: 4032 }, imageHeight: { max: 3024 } });
    expect(await new Fotokamera(spur).fotografieren()).toBe(bild);
    expect(takePhoto).toHaveBeenCalledWith({ imageWidth: 4032, imageHeight: 3024 });
  });

  it("antwortet die Kamera nicht, ist sofort Schluss mit Fotos", async () => {
    const takePhoto = vi.fn(() => new Promise<Blob>(() => undefined));
    browserMit(takePhoto);
    const k = new Fotokamera(spur, 10);
    expect(await k.fotografieren()).toBeNull();
    expect(k.grund).toContain("nicht geantwortet");
    expect(await k.fotografieren()).toBeNull();
    expect(takePhoto).toHaveBeenCalledTimes(1);
  });

  it("gibt nach drei Fehlern in Folge auf, ein gelungenes Foto zählt neu", async () => {
    browserMit(async () => { throw new Error("abgelehnt"); });
    const k = new Fotokamera(spur);
    await k.fotografieren();
    await k.fotografieren();
    k.gelungen();
    await k.fotografieren();
    await k.fotografieren();
    expect(k.grund).toBeNull();
    await k.fotografieren();
    expect(k.grund).toBe("abgelehnt");
  });
});
