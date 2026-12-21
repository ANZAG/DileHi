import { beforeEach, describe, expect, it, vi } from "vitest";
import { doppelseitenFuer, nachfotografierenText, seitenLesen, seitenText } from "@/lib/scan/seitentausch";
import type { Sitzung } from "@/lib/scan/speicher";

/**
 * Seiten einer Quelle neu fotografieren: Eingabe der Seitenzahlen und was
 * der Abschluss daraus macht – ein PDF im Posteingang und ein Auftrag für
 * den Server, keine neue Quelle und kein Text vom Gerät.
 */

describe("seitenLesen", () => {
  it("nimmt Zahlen, wie man sie tippt", () => {
    expect(seitenLesen("26")).toEqual([26]);
    expect(seitenLesen(" 26, 38 ")).toEqual([26, 38]);
    expect(seitenLesen("26 38;40")).toEqual([26, 38, 40]);
    expect(seitenLesen("26.38")).toEqual([26, 38]);
    expect(seitenLesen("26-28, 40")).toEqual([26, 27, 28, 40]);
    expect(seitenLesen("26–27")).toEqual([26, 27]);
  });

  it("behält die Reihenfolge und lässt doppelte weg", () => {
    expect(seitenLesen("38, 26, 38")).toEqual([38, 26]);
  });

  it("lehnt ab, was keine Seitenzahl ist", () => {
    for (const falsch of ["", "  ", "0", "a", "26a", "28-26", "1-500", "-3"]) expect(seitenLesen(falsch)).toBeNull();
  });
});

describe("seitenText und doppelseitenFuer", () => {
  it("nennt die Seiten wie im Satz", () => {
    expect(seitenText([26])).toBe("Seite 26");
    expect(seitenText([26, 38])).toBe("Seite 26 und 38");
    expect(seitenText([26, 27, 38])).toBe("Seite 26, 27 und 38");
  });

  it("schaltet Doppelseiten nur bei Paaren nebeneinander ein", () => {
    expect(doppelseitenFuer([26])).toBe(false);
    expect(doppelseitenFuer([26, 27])).toBe(true);
    expect(doppelseitenFuer([26, 27, 38, 39])).toBe(true);
    expect(doppelseitenFuer([26, 38])).toBe(false);
    expect(doppelseitenFuer([26, 27, 28])).toBe(false);
  });
});

describe("nachfotografierenText", () => {
  it("fasst die Vorschläge des Servers nach Grund zusammen", () => {
    expect(nachfotografierenText([{ seite: 38, grund: "unscharf" }, { seite: 26, grund: "unscharf" }])).toBe("S. 26, 38 unscharf");
    expect(nachfotografierenText([{ seite: 26, grund: "unscharf" }, { seite: 41, grund: "kopf" }])).toBe("S. 26 unscharf · S. 41 steht auf dem Kopf");
  });
});

const hochgeladen = vi.fn();
const nachtsBestellt = vi.fn();
const bestellt = vi.fn();
const textAbgelegt = vi.fn();
const quelleAngelegt = vi.fn();

vi.mock("@/lib/sharePointFiles", () => ({
  uploadToSharePoint: (...a: unknown[]) => { hochgeladen(...a); return Promise.resolve({ id: "eingang-1", name: (a[0] as File).name }); },
  registerSource: (...a: unknown[]) => { quelleAngelegt(...a); return Promise.resolve({ id: "neu" }); },
  attachFile: vi.fn(),
}));
vi.mock("@/daten/quellen", () => ({
  seitenTauschBestellen: (...a: unknown[]) => { bestellt(...a); return Promise.resolve(); },
  legeTextAb: (...a: unknown[]) => { textAbgelegt(...a); return Promise.resolve(); },
  textNachtsBestellen: (...a: unknown[]) => { nachtsBestellt(...a); return Promise.resolve(); },
}));
vi.mock("@/lib/scan/speicher", () => ({
  // jsdom kennt Blob.arrayBuffer nicht.
  dateiLaden: () => Promise.resolve({ arrayBuffer: () => Promise.resolve(new Uint8Array([0xff, 0xd8]).buffer) }),
  textLaden: () => Promise.resolve(undefined),
}));
vi.mock("@/lib/scan/pdf", () => ({ pdfBauen: () => Promise.resolve(new Uint8Array([1, 2, 3])) }));

const sitzung = (seiten: number): Sitzung => ({
  version: 1,
  weiche: { art: "ersetzen", sourceId: "q1", titel: "Nassau und Oldenburg", seiten: [26, 38] },
  zuschnitt: { drehung: 0, viereck: [{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 1, y: 1 }, { x: 0, y: 1 }], doppelseite: false, bund: 0.5, farbig: false },
  schriftWahl: "auto",
  schrift: null,
  aufnahmen: Array.from({ length: seiten }, (_, i) => ({
    id: `a${i}`, rohId: `r${i}`,
    zuschnitt: { drehung: 0 as const, viereck: [{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 1, y: 1 }, { x: 0, y: 1 }], doppelseite: false, bund: 0.5, farbig: false },
    seiten: [{ id: `s${i}`, bildId: `b${i}`, breite: 1000, hoehe: 1500 }],
  })),
});

describe("abschliessen beim Ersetzen", () => {
  beforeEach(() => {
    vi.stubGlobal("fetch", () => Promise.resolve(new Response(null, { status: 404 })));
    for (const f of [hochgeladen, bestellt, textAbgelegt, quelleAngelegt, nachtsBestellt]) f.mockClear();
  });

  it("legt die Fotos in den Posteingang und bestellt den Austausch", async () => {
    const { abschliessen } = await import("@/lib/scan/abschluss");
    const stand = await abschliessen(sitzung(2), {}, () => undefined);
    expect(hochgeladen).toHaveBeenCalledTimes(1);
    const [datei, , , , eingang] = hochgeladen.mock.calls[0];
    expect(eingang).toBe(true);
    expect((datei as File).name).toContain("Nassau und Oldenburg – neue Seiten 26, 38");
    expect(bestellt).toHaveBeenCalledWith("q1", [26, 38], "eingang-1");
    expect(quelleAngelegt).not.toHaveBeenCalled();
    expect(textAbgelegt).not.toHaveBeenCalled();
    expect(nachtsBestellt).not.toHaveBeenCalled();
    expect(stand.quelleId).toBe("q1");
  });

  it("bestellt bei einem neuen Buch das Lesen beim Server, auch vom Rechner", async () => {
    const { abschliessen } = await import("@/lib/scan/abschluss");
    const neu: Sitzung = { ...sitzung(2), weiche: { art: "neu", epoch: "napoleonik", titel: "Stein", folderId: null } };
    const stand = await abschliessen(neu, {}, () => undefined);
    expect(quelleAngelegt).toHaveBeenCalledTimes(1);
    expect(textAbgelegt).not.toHaveBeenCalled();
    expect(nachtsBestellt).toHaveBeenCalledWith("eingang-1");
    expect(stand.nachtsBestellt).toBe(true);
  });

  it("lädt nichts hoch, wenn die Zahl der Fotos nicht passt", async () => {
    const { abschliessen } = await import("@/lib/scan/abschluss");
    await expect(abschliessen(sitzung(3), {}, () => undefined)).rejects.toThrow("Fotografiert sind 3 Seiten, ersetzt werden sollen 2.");
    expect(hochgeladen).not.toHaveBeenCalled();
  });
});
