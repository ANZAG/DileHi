import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Zuschnitt } from "@/lib/scan/verarbeitung";

const aufDerSeite = vi.fn(async () => ({ seiten: ["seite"] }));
vi.mock("@/lib/scan/verarbeitungKern", () => ({ verarbeiten: aufDerSeite }));

/** Ein Worker, der tut, was der Test vorgibt. */
class FalscherWorker {
  static verhalten: ((w: FalscherWorker, id: number) => void)[] = [];
  static gebaut = 0;
  onmessage: ((e: { data: unknown }) => void) | null = null;
  onerror: (() => void) | null = null;
  beendet = false;
  constructor() { FalscherWorker.gebaut++; }
  postMessage({ id }: { id: number }) {
    const tun = FalscherWorker.verhalten.shift() ?? antwortet;
    queueMicrotask(() => tun(this, id));
  }
  terminate() { this.beendet = true; }
}
const antwortet = (w: FalscherWorker, id: number) => w.onmessage?.({ data: { id, ergebnis: { seiten: ["worker"] } } });
const stuerztAb = (w: FalscherWorker) => w.onerror?.();

const laden = async () => (await import("@/lib/scan/verarbeitung")).seitenAusAufnahme;
const foto = new Blob(["foto"]);
const z = {} as Zuschnitt;

describe("Bildverarbeitung im Worker", () => {
  beforeEach(() => {
    vi.resetModules();
    aufDerSeite.mockClear();
    FalscherWorker.verhalten = [];
    FalscherWorker.gebaut = 0;
    vi.stubGlobal("OffscreenCanvas", class {});
    vi.stubGlobal("Worker", FalscherWorker);
  });
  afterEach(() => vi.unstubAllGlobals());

  it("rechnet eine Aufnahme nach einem Absturz mit einem neuen Worker noch einmal", async () => {
    const seitenAusAufnahme = await laden();
    FalscherWorker.verhalten = [antwortet, stuerztAb, antwortet];
    await seitenAusAufnahme(foto, z);
    await expect(seitenAusAufnahme(foto, z)).resolves.toEqual({ seiten: ["worker"] });
    expect(FalscherWorker.gebaut).toBe(2);
  });

  it("gibt nach dem zweiten Absturz auf, statt für immer zu warten, und arbeitet danach weiter", async () => {
    const seitenAusAufnahme = await laden();
    FalscherWorker.verhalten = [antwortet, stuerztAb, stuerztAb, antwortet];
    await seitenAusAufnahme(foto, z);
    await expect(seitenAusAufnahme(foto, z)).rejects.toThrow("abgestürzt");
    await expect(seitenAusAufnahme(foto, z)).resolves.toEqual({ seiten: ["worker"] });
  });

  it("rechnet auf der Seite selbst, wenn sich der Worker nicht laden lässt", async () => {
    const seitenAusAufnahme = await laden();
    FalscherWorker.verhalten = [stuerztAb, stuerztAb];
    await expect(seitenAusAufnahme(foto, z)).resolves.toEqual({ seiten: ["seite"] });
    await seitenAusAufnahme(foto, z);
    expect(FalscherWorker.gebaut).toBe(2);
    expect(aufDerSeite).toHaveBeenCalledTimes(2);
  });
});
