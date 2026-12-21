import { beforeEach, describe, expect, it, vi } from "vitest";
import { dateienHolen, Sicherung } from "@/lib/scan/sicherung";
import { textSpeichern, type Sitzung } from "@/lib/scan/speicher";

const dateien = new Map<string, Blob>();
const texte = new Map<string, unknown>();
const merker = new Map<string, unknown>();
const hoerer = new Set<(id: string) => void>();
const aufrufe: { action: string; namen?: string[] }[] = [];
const update = vi.fn();

vi.mock("@/lib/scan/speicher", () => ({
  dateiLaden: async (id: string) => dateien.get(id),
  dateiSpeichern: async (id: string, b: Blob) => { dateien.set(id, b); },
  textLaden: async (id: string) => texte.get(id),
  textSpeichern: async (id: string, t: unknown) => { texte.set(id, t); for (const h of hoerer) h(id); },
  merkerLaden: async (k: string) => merker.get(k),
  merkerSpeichern: async (k: string, w: unknown) => { merker.set(k, w); },
  merkerLoeschen: async (k: string) => { merker.delete(k); },
  beiNeuemText: (h: (id: string) => void) => { hoerer.add(h); return () => hoerer.delete(h); },
}));

vi.mock("@/lib/functionError", () => ({
  invokeFunction: async (_name: string, { body }: { body: { action: string; namen?: string[] } }) => {
    aufrufe.push(body);
    if (body.action === "scan-dateien") {
      return { dateien: (body.namen ?? []).filter((n) => !n.startsWith("fehlt")).map((n) => ({ name: n, size: 1, url: `https://sp.example/${n}` })) };
    }
    return { urls: Object.fromEntries((body.namen ?? []).map((n) => [n, `https://sp.example/${n}`])) };
  },
}));

vi.mock("@/daten/scanBuecher", () => ({
  buchStandEintragen: async (_p: string, stand: unknown) => { update(stand); return "2026-12-11T12:00:00Z"; },
}));

const sitzung = (seiten: number) => ({
  version: 1,
  aufnahmen: Array.from({ length: seiten }, (_, i) => ({
    id: `a${i}`, rohId: `r${i}`, seiten: [{ id: `s${i}`, bildId: `b${i}`, breite: 1, hoehe: 1 }],
  })),
}) as unknown as Sitzung;

const bis = async (bedingung: () => boolean) => {
  for (let i = 0; i < 100 && !bedingung(); i++) await new Promise((r) => setTimeout(r, 0));
};

describe("Sicherung eines angefangenen Buches", () => {
  beforeEach(() => {
    dateien.clear(); texte.clear(); merker.clear(); hoerer.clear(); aufrufe.length = 0; update.mockClear();
  });

  it("lädt Fotos und Seiten hoch, den Stand der Sitzung zuletzt, und nichts doppelt", async () => {
    for (let i = 0; i < 3; i++) { dateien.set(`r${i}`, new Blob(["foto"])); dateien.set(`b${i}`, new Blob(["seite"])); }
    const hochgeladen: string[] = [];
    const put = vi.fn(async (url: string) => { hochgeladen.push(String(url).split("/").pop()!); return new Response(null, { status: 201 }); });
    const staende: { offen: number }[] = [];
    const s = new Sicherung("p1", "handy", (st) => staende.push(st), put as unknown as typeof fetch);

    await s.geaendert(sitzung(2));
    await bis(() => staende.at(-1)?.offen === 0 && update.mock.calls.length === 1);
    expect(hochgeladen.at(-1)).toBe("sitzung.json");
    expect(hochgeladen.slice(0, -1).sort()).toEqual(["b0.jpg", "b1.jpg", "r0.jpg", "r1.jpg"]);
    expect(update).toHaveBeenCalledWith(expect.objectContaining({ seiten: 2, geraet: "handy" }));

    hochgeladen.length = 0;
    await s.geaendert(sitzung(3));
    await bis(() => update.mock.calls.length === 2);
    expect(hochgeladen.sort()).toEqual(["b2.jpg", "r2.jpg", "sitzung.json"]);
    s.beenden();
  });

  it("sichert einen Text, sobald er gelesen ist", async () => {
    dateien.set("r0", new Blob(["foto"])); dateien.set("b0", new Blob(["seite"]));
    const hochgeladen: string[] = [];
    const put = async (url: string) => { hochgeladen.push(String(url).split("/").pop()!); return new Response(null, { status: 201 }); };
    const s = new Sicherung("p2", "rechner", () => undefined, put as unknown as typeof fetch);
    await s.geaendert(sitzung(1));
    await bis(() => update.mock.calls.length === 1);
    expect(hochgeladen).not.toContain("t-s0.json");

    await textSpeichern("s0", { text: "Nassau" } as never);
    await bis(() => hochgeladen.includes("t-s0.json"));
    expect(hochgeladen).toContain("t-s0.json");
    s.beenden();
  });

  it("meldet einen Fehler und behält die Dateien für den nächsten Versuch", async () => {
    vi.useFakeTimers();
    try {
      dateien.set("r0", new Blob(["foto"])); dateien.set("b0", new Blob(["seite"]));
      let netz = false;
      const put = vi.fn(async () => (netz ? new Response(null, { status: 201 }) : Promise.reject(new Error("offline"))));
      const staende: { offen: number; fehler?: string }[] = [];
      const s = new Sicherung("p3", "handy", (st) => staende.push(st), put as unknown as typeof fetch);
      await s.geaendert(sitzung(1));
      let oben = false;
      void s.bisAllesOben().then(() => { oben = true; });
      await vi.waitFor(() => expect(staende.at(-1)?.fehler).toBe("offline"));
      expect(staende.at(-1)?.offen).toBe(3);
      expect(oben).toBe(false);

      netz = true;
      await vi.advanceTimersByTimeAsync(30_000);
      await vi.waitFor(() => expect(staende.at(-1)).toEqual({ offen: 0, fehler: undefined }));
      await vi.waitFor(() => expect(oben).toBe(true));
      s.beenden();
    } finally {
      vi.useRealTimers();
    }
  });
});

describe("Fehlende Bilder vom Server holen", () => {
  beforeEach(() => { dateien.clear(); aufrufe.length = 0; });

  it("holt in Bündeln zu 50, legt sie ab und lässt weg, was auch der Server nicht hat", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response(new Blob(["x"]))));
    const ids = [...Array.from({ length: 60 }, (_, i) => `b${i}`), "fehlt1"];
    const geholt = await dateienHolen("p1", ids);
    expect(geholt.size).toBe(60);
    expect(dateien.has("b59")).toBe(true);
    expect(dateien.has("fehlt1")).toBe(false);
    expect(aufrufe.filter((a) => a.action === "scan-dateien").map((a) => a.namen?.length)).toEqual([50, 11]);
    vi.unstubAllGlobals();
  });
});
