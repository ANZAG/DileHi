import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

/** Am Handy liegt nur ein Modell im Speicher; der Wechsel darf keine laufende Lesung abschneiden. */
describe("Texterkennung am Handy", () => {
  const ablauf: string[] = [];

  beforeEach(() => {
    ablauf.length = 0;
    vi.resetModules();
    vi.stubGlobal("navigator", { userAgent: "iPhone", hardwareConcurrency: 6 });
    vi.stubGlobal("createImageBitmap", async () => ({ width: 100, height: 100, close: () => undefined }));
    vi.doMock("tesseract.js", () => ({
      OEM: { LSTM_ONLY: 1 }, PSM: { AUTO: "3" },
      createWorker: async (modell: string) => {
        let beendet = false;
        return {
          setParameters: async () => undefined,
          terminate: async () => { beendet = true; ablauf.push(`${modell} beendet`); },
          // Wie Tesseract: Nach dem Beenden kommt keine Antwort mehr.
          recognize: () => new Promise((ok) => setTimeout(() => {
            if (beendet) return;
            ablauf.push(`${modell} gelesen`);
            ok({ data: { text: "Wort", blocks: [], confidence: 90 } });
          }, 20)),
        };
      },
    }));
  });
  afterEach(() => { vi.doUnmock("tesseract.js"); vi.unstubAllGlobals(); });

  it("liest zu Ende, bevor das andere Modell kommt", async () => {
    const { erkennen } = await import("@/lib/scan/ocr");
    const bild = new Blob(["x"]);
    await Promise.all([erkennen(bild, 3000, "antiqua"), erkennen(bild, 3000, "fraktur")]);
    expect(ablauf).toEqual(["deu gelesen", "deu beendet", "frak2021 gelesen"]);
  });
});
