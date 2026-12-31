import { afterEach, describe, expect, it, vi } from "vitest";
import { textAbrufen } from "../../supabase/functions/_shared/abruf";

/** Dateien aus SharePoint laden, auch wenn es zwischendurch abweist. */

const antworten = (...folge: (Response | Error)[]) => {
  const holen = vi.fn(async () => {
    const naechste = folge.shift()!;
    if (naechste instanceof Error) throw naechste;
    return naechste;
  });
  vi.stubGlobal("fetch", holen);
  return holen;
};
const zuViel = (sekunden?: string) =>
  new Response("", { status: 429, headers: sekunden ? { "Retry-After": sekunden } : {} });

afterEach(() => vi.unstubAllGlobals());

describe("textAbrufen", () => {
  it("wartet so lange, wie SharePoint es verlangt, und lädt dann", async () => {
    const holen = antworten(zuViel("7"), new Error("weg"), zuViel("900"), new Response("Inhalt"));
    const warte = vi.fn(async () => {});
    expect(await textAbrufen("https://x", { warte })).toEqual({ text: "Inhalt" });
    expect(holen).toHaveBeenCalledTimes(4);
    expect(warte.mock.calls).toEqual([[7000], [2000], [20000]]);
  });

  it("nennt nach dem letzten Versuch den Grund", async () => {
    const holen = antworten(zuViel(), zuViel());
    expect(await textAbrufen("https://x", { versuche: 2, warte: async () => {} }))
      .toEqual({ fehler: "SharePoint antwortet mit 429" });
    expect(holen).toHaveBeenCalledTimes(2);
  });

  it("beginnt keinen neuen Versuch, wenn die Zeit dafür nicht reicht", async () => {
    const holen = antworten(zuViel("7"));
    expect(await textAbrufen("https://x", { bis: Date.now() + 6000 })).toEqual({ fehler: "SharePoint antwortet mit 429" });
    expect(holen).toHaveBeenCalledTimes(1);
  });

  it("versucht es nicht noch einmal, wenn die Datei nicht da ist", async () => {
    const holen = antworten(new Response("", { status: 404 }));
    expect(await textAbrufen("https://x")).toEqual({ fehler: "SharePoint antwortet mit 404" });
    expect(holen).toHaveBeenCalledTimes(1);
  });
});
