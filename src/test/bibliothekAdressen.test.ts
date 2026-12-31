// @vitest-environment node
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { adressenHolen, mitLaufwerk, modellHolen } from "../../supabase/functions/library-files/adressen";

/**
 * Bildadressen und 3D-Modelle aus SharePoint: mit dem gemerkten Laufwerk ohne
 * Umweg, und trotzdem richtig, wenn es nicht mehr stimmt.
 */

let anfragen: string[];
/** In welchem Laufwerk und Ordner die Dateien liegen. */
let laufwerk: string;
let ordner: string;

const antwort = (weg: string, body: string): Response => {
  if (weg.includes("login.microsoftonline.com")) return Response.json({ access_token: "zugang", expires_in: 3600 });
  const parentReference = { path: `/drives/x/root:/${ordner}/bilder` };
  if (weg.endsWith("/$batch")) {
    const { requests } = JSON.parse(body) as { requests: { id: string; url: string }[] };
    return Response.json({ responses: requests.map(({ id, url }) => {
      const [, drive, item] = url.match(/^\/drives\/([^/]+)\/items\/([^?]+)/)!;
      return drive !== laufwerk ? { id, status: 404, body: {} } : { id, status: 200, body: {
        id: item, name: `${item}.jpg`, parentReference,
        "@microsoft.graph.downloadUrl": `https://voll/${item}`, thumbnails: [{ large: { url: `https://klein/${item}` } }],
      } };
    }) });
  }
  if (!weg.includes(`/drives/${laufwerk}/`)) return Response.json({}, { status: 404 });
  return weg.endsWith("/content") ? new Response("GLB") : Response.json({ parentReference });
};

beforeAll(() => {
  const umgebung: Record<string, string> = {
    MS_TENANT_ID: "mandant", SHAREPOINT_CLIENT_ID: "app", SHAREPOINT_CLIENT_SECRET: "geheim", SHAREPOINT_DURCHREICHEN: "nein",
  };
  vi.useFakeTimers({ now: new Date("2027-01-05T12:00:00Z"), toFake: ["Date"] });
  vi.stubGlobal("Deno", { env: { get: (n: string) => umgebung[n] } });
  vi.stubGlobal("fetch", vi.fn(async (ziel: string, init: RequestInit = {}) => {
    anfragen.push(ziel);
    return antwort(ziel, String(init.body ?? ""));
  }));
});
afterAll(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

beforeEach(() => {
  anfragen = [];
  laufwerk = "b1";
  ordner = "Bibliothek";
});

const bilder = (n: number) => Array.from({ length: n }, (_, i) => ({ path: `buch/s${i}.jpg`, item_id: `i${i}` }));

describe("Bildadressen", () => {
  it("nennen das ganze Bild und die Vorschau", async () => {
    expect(await adressenHolen("b1", "Bibliothek", bilder(1)))
      .toEqual({ "buch/s0.jpg": { full: "https://voll/i0", preview: "https://klein/i0" } });
  });

  it("stimmen auch bei mehr Bildern, als in ein Bündel passen", async () => {
    const urls = await adressenHolen("b1", "Bibliothek", bilder(45));
    expect(anfragen.filter((a) => a.endsWith("$batch"))).toHaveLength(3);
    expect(Object.keys(urls!)).toHaveLength(45);
    expect(urls!["buch/s44.jpg"].full).toBe("https://voll/i44");
  });

  it("gibt es nicht für Dateien außerhalb des Ordners", async () => {
    ordner = "Vorstand";
    expect(await adressenHolen("b1", "Bibliothek", bilder(1))).toEqual({});
  });

  it("melden sich bei Graph nur einmal an, auch wenn mehrere Bündel zugleich fragen", async () => {
    vi.resetModules();
    const frisch = await import("../../supabase/functions/library-files/adressen");
    await frisch.adressenHolen("b1", "Bibliothek", bilder(45));
    expect(anfragen.filter((a) => a.includes("login."))).toHaveLength(1);
  });
});

describe("Das gemerkte Laufwerk", () => {
  const holen = (gemerkt: string | null, ermitteln: () => Promise<string>) =>
    mitLaufwerk(gemerkt, ermitteln, (driveId) => adressenHolen(driveId, "Bibliothek", bilder(1)));

  it("genügt, solange die Dateien dort liegen", async () => {
    const ermitteln = vi.fn(async () => "b1");
    expect(Object.keys((await holen("b1", ermitteln))!)).toEqual(["buch/s0.jpg"]);
    expect(ermitteln).not.toHaveBeenCalled();
  });

  it("wird ermittelt, wenn noch keines gemerkt ist", async () => {
    expect(Object.keys((await holen(null, async () => "b1"))!)).toEqual(["buch/s0.jpg"]);
  });

  it("wird neu ermittelt, wenn die Dateien dort nicht mehr liegen", async () => {
    laufwerk = "b2";
    expect(Object.keys((await holen("b1", async () => "b2"))!)).toEqual(["buch/s0.jpg"]);
  });

  it("wird nicht zweimal durchsucht, wenn es sich nicht geändert hat", async () => {
    laufwerk = "b2";
    expect(await holen("b1", async () => "b1")).toBeNull();
    expect(anfragen.filter((a) => a.endsWith("$batch"))).toHaveLength(1);
  });
});

describe("3D-Modelle", () => {
  it("kommen als Datei", async () => {
    expect(await (await modellHolen("b1", "Bibliothek", "m1"))!.text()).toBe("GLB");
  });

  it("gibt es nicht aus einem fremden Ordner oder Laufwerk", async () => {
    expect(await modellHolen("b2", "Bibliothek", "m1")).toBeNull();
    ordner = "Vorstand";
    expect(await modellHolen("b1", "Bibliothek", "m1")).toBeNull();
  });
});
