import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { buchHolen, dateienHolen, Sicherung, type SicherungsStand, type Verbinden } from "@/lib/scan/sicherung";
import { textSpeichern, type Sitzung } from "@/lib/scan/speicher";

const dateien = new Map<string, Blob>();
const texte = new Map<string, unknown>();
const merker = new Map<string, unknown>();
const hoerer = new Set<(id: string) => void>();
const aufrufe: { action: string; namen?: string[] }[] = [];
const update = vi.fn();
/** `updated_at` des Buches in `scan_projects`. */
let eintrag: string | null = null;
/** Was im Ordner des Buches liegt, wenn ohne Namen gefragt wird. */
let ordner: string[] = [];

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
      return { dateien: (body.namen ?? ordner).filter((n) => !n.startsWith("fehlt")).map((n) => ({ name: n, size: 1, url: `https://sp.example/${n}` })) };
    }
    return { urls: Object.fromEntries((body.namen ?? []).map((n) => [n, `https://sp.example/${n}`])) };
  },
}));

vi.mock("@/daten/scanBuecher", () => ({
  buchStandEintragen: async (_p: string, stand: { zeit: string }, bisher: string) => {
    if (bisher !== eintrag) return null;
    update(stand);
    eintrag = stand.zeit;
    return eintrag;
  },
  buchZuletzt: async () => eintrag,
}));

const sitzung = (seiten: number) => ({
  version: 1,
  aufnahmen: Array.from({ length: seiten }, (_, i) => ({
    id: `a${i}`, rohId: `r${i}`, seiten: [{ id: `s${i}`, bildId: `b${i}`, breite: 1, hoehe: 1 }],
  })),
}) as unknown as Sitzung;

/** jsdom kennt `Blob.text` nicht. */
const textVon = (b: Blob) => new Promise<string>((ok) => {
  const leser = new FileReader();
  leser.onload = () => ok(String(leser.result));
  leser.readAsText(b);
});
const ohneVerbinden: Verbinden = async () => { throw new Error("Hier gibt es nichts zusammenzuführen."); };
const ANGELEGT = "2026-12-01T10:00:00Z";

const bis = async (bedingung: () => boolean) => {
  for (let i = 0; i < 100 && !bedingung(); i++) await new Promise((r) => setTimeout(r, 0));
};

describe("Sicherung eines angefangenen Buches", () => {
  beforeEach(() => {
    dateien.clear(); texte.clear(); merker.clear(); hoerer.clear(); aufrufe.length = 0; update.mockClear(); eintrag = ANGELEGT;
  });

  it("lädt Fotos und Seiten hoch, den Stand der Sitzung zuletzt, und nichts doppelt", async () => {
    for (let i = 0; i < 3; i++) { dateien.set(`r${i}`, new Blob(["foto"])); dateien.set(`b${i}`, new Blob(["seite"])); }
    const hochgeladen: string[] = [];
    const put = vi.fn(async (url: string) => { hochgeladen.push(String(url).split("/").pop()!); return new Response(null, { status: 201 }); });
    const staende: { offen: number }[] = [];
    const s = new Sicherung("p1", "handy", (st) => staende.push(st), ohneVerbinden, put as unknown as typeof fetch);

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

  it("ruft das fetch des Browsers so auf, dass Chrome es annimmt", async () => {
    dateien.set("r0", new Blob(["foto"])); dateien.set("b0", new Blob(["seite"]));
    vi.stubGlobal("fetch", async function (this: unknown) {
      if (this !== undefined && this !== globalThis) throw new TypeError("Illegal invocation");
      return new Response(null, { status: 201 });
    });
    const staende: SicherungsStand[] = [];
    const s = new Sicherung("p4", "rechner", (st) => staende.push(st), ohneVerbinden);
    vi.unstubAllGlobals();
    await s.geaendert(sitzung(1));
    await bis(() => update.mock.calls.length === 1 || !!staende.at(-1)?.fehler);
    expect(staende.at(-1)?.fehler).toBeUndefined();
    expect(update).toHaveBeenCalledTimes(1);
    s.beenden();
  });

  it("sichert einen Text, sobald er gelesen ist", async () => {
    dateien.set("r0", new Blob(["foto"])); dateien.set("b0", new Blob(["seite"]));
    const hochgeladen: string[] = [];
    const put = async (url: string) => { hochgeladen.push(String(url).split("/").pop()!); return new Response(null, { status: 201 }); };
    const s = new Sicherung("p2", "rechner", () => undefined, ohneVerbinden, put as unknown as typeof fetch);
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
      const s = new Sicherung("p3", "handy", (st) => staende.push(st), ohneVerbinden, put as unknown as typeof fetch);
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

describe("Dasselbe Buch auf zwei Geräten", () => {
  const ANDERES = "2027-01-01T10:00:00Z";
  const hochgeladen: string[] = [];
  /** `sitzung.json` im Ordner des Buches. */
  let oben: Sitzung;
  const put = (async (url: string, init: { body: Blob }) => {
    const name = String(url).split("/").pop()!;
    hochgeladen.push(name);
    if (name === "sitzung.json") oben = JSON.parse(await textVon(init.body));
    return new Response(null, { status: 201 });
  }) as unknown as typeof fetch;
  /** Die offene Sitzung des Geräts, wie sie die Seite hält. */
  let offen: Sitzung;
  const verbinden: Verbinden = async (zusammen) => (offen = zusammen(offen));
  const oeffnen = (staende: SicherungsStand[] = []) => new Sicherung("p1", "rechner", (st) => staende.push(st), verbinden, put);
  const aendern = (s: Sicherung, stand: Sitzung) => { offen = stand; return s.geaendert(stand); };
  const buch = (seiten: number) => ({ ...sitzung(seiten), projekt: "p1" });
  const kennungen = (s: Sitzung) => s.aufnahmen.map((a) => a.id);
  const dortDazu = (s: Sitzung, id: string): Sitzung => ({
    ...s, aufnahmen: [...s.aufnahmen, { ...s.aufnahmen[0], id, rohId: `r-${id}`, seiten: [{ id: `s-${id}`, bildId: `b-${id}`, breite: 1, hoehe: 1 }] }],
  });
  /** Ein Buch, das dieses Gerät schon einmal gesichert hat. */
  const gesichert = async (stand: Sitzung) => {
    const s = oeffnen();
    await aendern(s, stand);
    await s.bisAllesOben();
    s.beenden();
    hochgeladen.length = 0;
  };

  beforeEach(() => {
    dateien.clear(); texte.clear(); merker.clear(); hoerer.clear(); hochgeladen.length = 0; update.mockClear(); eintrag = ANGELEGT;
    for (let i = 0; i < 4; i++) { dateien.set(`r${i}`, new Blob(["foto"])); dateien.set(`b${i}`, new Blob(["seite"])); }
    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify(oben))));
  });
  afterEach(() => { vi.unstubAllGlobals(); });

  it("übernimmt beim Öffnen die Seiten des anderen Geräts, ohne etwas zu schreiben", async () => {
    await gesichert(buch(1));
    oben = dortDazu(buch(1), "x");
    eintrag = ANDERES;
    const s = oeffnen();
    await aendern(s, buch(1));
    await s.bisAllesOben();
    expect(kennungen(offen)).toEqual(["a0", "x"]);
    expect(hochgeladen).toEqual([]);
    expect(eintrag).toBe(ANDERES);
    s.beenden();
  });

  it("führt eigene neue Fotos mit dem anderen Stand zusammen und sichert beides", async () => {
    await gesichert(buch(1));
    oben = dortDazu(buch(1), "x");
    eintrag = ANDERES;
    const s = oeffnen();
    await aendern(s, buch(2));
    await s.bisAllesOben();
    expect(kennungen(oben)).toEqual(["a0", "x", "a1"]);
    expect([...hochgeladen].sort()).toEqual(["b1.jpg", "r1.jpg", "sitzung.json"]);
    s.beenden();
  });

  it("merkt mit nachsehen, dass inzwischen etwas dazukam", async () => {
    const s = oeffnen();
    await aendern(s, buch(1));
    await s.bisAllesOben();
    oben = dortDazu(oben, "x");
    eintrag = ANDERES;
    s.nachsehen();
    await s.bisAllesOben();
    expect(kennungen(offen)).toEqual(["a0", "x"]);
    s.beenden();
  });

  it("versucht es mit dem neuen Stand noch einmal, wenn beide im selben Augenblick sichern", async () => {
    await gesichert(buch(1));
    const s: Sicherung = new Sicherung("p1", "rechner", () => undefined, verbinden, (async (url: string, init: { body: Blob }) => {
      const r = await put(url, init as never);
      if (String(url).endsWith("sitzung.json") && eintrag !== ANDERES && update.mock.calls.length === 1) {
        oben = dortDazu(buch(1), "x");
        eintrag = ANDERES;
      }
      return r;
    }) as unknown as typeof fetch);
    await aendern(s, buch(2));
    await s.bisAllesOben();
    expect(kennungen(oben)).toEqual(["a0", "x", "a1"]);
    expect(kennungen(offen)).toEqual(["a0", "x", "a1"]);
    s.beenden();
  });

  it("behält die gemeinsame Grundlage, wenn das Zusammenführen abbricht", async () => {
    await gesichert(buch(1));
    const grundlage = merker.get("sicherung-inhalt:p1");
    oben = dortDazu(buch(1), "x");
    eintrag = ANDERES;
    const staende: SicherungsStand[] = [];
    const s = new Sicherung("p1", "rechner", (st) => staende.push(st), async () => { throw new Error("Speicher voll"); }, put);
    await s.geaendert(buch(1));
    await bis(() => !!staende.at(-1)?.fehler);
    expect(staende.at(-1)?.fehler).toBe("Speicher voll");
    expect(merker.get("sicherung-inhalt:p1")).toBe(grundlage);
    expect(merker.get("sicherung-stand:p1")).not.toBe(ANDERES);
    s.beenden();
  });

  it("sagt Bescheid, wenn es das Buch nicht mehr gibt, und schreibt nichts", async () => {
    await gesichert(buch(1));
    eintrag = null;
    const staende: SicherungsStand[] = [];
    const s = oeffnen(staende);
    await aendern(s, buch(1));
    await expect(s.bisAllesOben()).rejects.toThrow("nicht mehr");
    expect(staende.at(-1)?.weg).toBe(true);
    expect(hochgeladen).toEqual([]);
    s.beenden();
  });

  it("erkennt den eigenen Eintrag wieder, wenn nur die Antwort verloren ging", async () => {
    await gesichert(buch(1));
    merker.set("sicherung-versuch:p1", "2026-12-12T08:00:00.000Z");
    eintrag = "2026-12-12T08:00:00+00:00";
    const s = new Sicherung("p1", "rechner", () => undefined, ohneVerbinden, put);
    await s.geaendert(buch(2));
    await s.bisAllesOben();
    expect(hochgeladen.at(-1)).toBe("sitzung.json");
    s.beenden();
  });

  it("lädt nichts neu hoch, wenn sich nur der Rahmen der Kamera bewegt", async () => {
    await gesichert(buch(2));
    const s = oeffnen();
    for (let i = 0; i < 5; i++) await aendern(s, { ...buch(2), zuschnitt: { bund: i / 10 } } as unknown as Sitzung);
    await s.bisAllesOben();
    expect(hochgeladen).toEqual([]);
    s.beenden();
  });

  it("macht weiter, wenn eine Änderung genau am Ende eines Laufs kommt", async () => {
    const s: Sicherung = new Sicherung("p1", "handy", (st) => {
      if (st.offen === 0 && dateien.size === 8) { dateien.set("r4", new Blob(["foto"])); void s.geaendert(sitzung(5)); }
    }, ohneVerbinden, put);
    await s.geaendert(sitzung(1));
    await bis(() => hochgeladen.includes("r4.jpg") && hochgeladen.at(-1) === "sitzung.json");
    expect(hochgeladen).toContain("r4.jpg");
    expect(hochgeladen.at(-1)).toBe("sitzung.json");
    s.beenden();
  });
});

describe("Ein Buch holen", () => {
  beforeEach(() => { dateien.clear(); merker.clear(); eintrag = "2026-12-11T12:00:00Z"; });

  it("lässt bei einem Abbruch alles stehen, was schon hier liegt", async () => {
    dateien.set("b0", new Blob(["hier"]));
    vi.stubGlobal("fetch", vi.fn(async (url: string) => String(url).endsWith("sitzung.json")
      ? new Response(JSON.stringify(sitzung(3))) : Promise.reject(new Error("offline"))));
    ordner = ["sitzung.json", "b0.jpg", "b1.jpg", "b2.jpg"];
    await expect(buchHolen("p1", () => undefined)).rejects.toThrow("offline");
    expect(dateien.has("b0")).toBe(true);
    expect(merker.has("sicherung-stand:p1")).toBe(false);
    vi.unstubAllGlobals();
  });

  it("lädt nur, was hier fehlt", async () => {
    dateien.set("b0", new Blob(["hier"]));
    const holen = vi.fn(async (url: string) => new Response(String(url).endsWith("sitzung.json") ? JSON.stringify(sitzung(3)) : "bild"));
    vi.stubGlobal("fetch", holen);
    ordner = ["sitzung.json", "b0.jpg", "b1.jpg", "b2.jpg"];
    const geholt = await buchHolen("p1", () => undefined);
    expect(geholt.projekt).toBe("p1");
    expect(holen).toHaveBeenCalledTimes(3);
    expect([...dateien.keys()].sort()).toEqual(["b0", "b1", "b2"]);
    vi.unstubAllGlobals();
  });
});
