// @vitest-environment node
import { beforeAll, describe, expect, it, vi } from "vitest";
import type { PGlite } from "@electric-sql/pglite";
import { eintraegeEinspielen, nachUrsache, ordnerHolen, type Scan } from "@/lib/bibliothekEinlesen";
import type { Eintrag, OrdnerDatei } from "@/lib/bibliothekDateien";
import {
  texteEinsetzen, texteNachladen, type GemerkterText, type Textdatei, type Textspeicher,
} from "../../supabase/functions/library-files/texte";
import { installation } from "./hilfe/buehne";

/**
 * Einlesen der Bibliothek in Stücken: Ein Abbruch – am Handy genügt der
 * gesperrte Bildschirm – darf nicht heißen, dass alles von vorn beginnt.
 */

const sofort = async () => {};
const eintrag = (n: number, art: Eintrag["art"] = "quelle"): Eintrag => ({ art, datei: `${n}.md`, daten: { id: `q-${n}` }, text: null });

describe("Texte nachladen", () => {
  const speicherMit = (zeilen: GemerkterText[]) => {
    const da = new Map(zeilen.map((z) => [z.path, z]));
    const speicher: Textspeicher = {
      fassungen: async () => new Map([...da.values()].map((z) => [z.path, z.etag])),
      texte: async () => [...da.values()],
      merken: async (neu) => neu.forEach((z) => da.set(z.path, z)),
      vergessen: async (pfade) => pfade.forEach((p) => da.delete(p)),
    };
    return { da, speicher };
  };
  const ordner = (n: number): Textdatei[] => Array.from({ length: n }, (_, i) => ({ path: `${i}.md`, etag: "v1" }));

  it("holt nur Neues und Geändertes und vergisst, was nicht mehr im Ordner liegt", async () => {
    const { da, speicher } = speicherMit([
      { path: "0.md", etag: "v1", content: "alt, gilt noch" },
      { path: "1.md", etag: "v0", content: "überholt" },
      { path: "weg.md", etag: "v1", content: "gelöscht" },
    ]);
    const dateien = ordner(3);
    const laden = vi.fn(async (d: Textdatei) => ({ text: `neu ${d.path}` }));
    expect(await texteNachladen(dateien, speicher, laden, Infinity)).toBe(0);
    expect(laden.mock.calls.map(([d]) => d.path)).toEqual(["1.md", "2.md"]);
    await texteEinsetzen(dateien, speicher);
    expect(dateien.map((d) => d.text)).toEqual(["alt, gilt noch", "neu 1.md", "neu 2.md"]);
    expect([...da.keys()].sort()).toEqual(["0.md", "1.md", "2.md"]);
  });

  it("macht nach Ablauf der Zeit beim nächsten Mal dort weiter", async () => {
    const { speicher } = speicherMit([]);
    let jetzt = 0;
    const uhr = vi.spyOn(Date, "now").mockImplementation(() => jetzt);
    const laden = vi.fn(async () => { jetzt += 1; return { text: "x" }; });
    expect(await texteNachladen(ordner(100), speicher, laden, 50)).toBe(20);
    expect(await texteNachladen(ordner(100), speicher, laden, Infinity)).toBe(0);
    expect(laden).toHaveBeenCalledTimes(100);
    uhr.mockRestore();
  });

  it("merkt Fehlgeschlagenes nicht und nennt den Grund – nie einen veralteten Text", async () => {
    const { da, speicher } = speicherMit([{ path: "0.md", etag: "v0", content: "überholt" }]);
    const dateien = ordner(1);
    expect(await texteNachladen(dateien, speicher, async () => ({ fehler: "429" }), Infinity)).toBe(1);
    await texteEinsetzen(dateien, speicher);
    expect(dateien[0]).toMatchObject({ fehler: "429" });
    expect(dateien[0].text).toBeUndefined();
    expect(da.get("0.md")?.etag).toBe("v0");
  });
});

describe("Ordner holen", () => {
  const files: OrdnerDatei[] = [];

  it("fragt weiter, bis alle Texte da sind, auch über eine abgerissene Anfrage hinweg", async () => {
    const folge: (Scan | Error)[] = [{ offen: 60, gesamt: 100 }, new Error("weg"), { offen: 10, gesamt: 100 }, { files }];
    const scan = vi.fn(async () => {
      const a = folge.shift()!;
      if (a instanceof Error) throw a;
      return a;
    });
    const melde = vi.fn();
    expect(await ordnerHolen(scan, melde, sofort)).toBe(files);
    expect(melde.mock.calls).toEqual([[40, 100], [90, 100]]);
  });

  it("nimmt, was da ist, wenn nichts mehr dazukommt", async () => {
    const scan = vi.fn(async (teilweise: boolean): Promise<Scan> => teilweise ? { offen: 3, gesamt: 9 } : { files });
    expect(await ordnerHolen(scan, () => {}, sofort)).toBe(files);
    expect(scan.mock.calls.map(([t]) => t)).toEqual([true, true, true, true, false]);
  });
});

describe("Einträge einspielen", () => {
  it("in Stücken; scheitert eines endgültig, stehen seine Einträge in der Liste", async () => {
    const spieleEin = vi.fn(async (stueck: Eintrag[]) => {
      if (stueck[0].datei === "50.md") throw new Error("weg");
      return stueck.filter((e) => e.datei === "7.md").map(({ datei }) => ({ datei, meldung: "abgelehnt" }));
    });
    const { eingespielt, fehler } = await eintraegeEinspielen(Array.from({ length: 101 }, (_, i) => eintrag(i)), spieleEin, () => {}, sofort);
    expect(eingespielt).toBe(50);
    expect(fehler).toHaveLength(51);
    expect(fehler[0]).toEqual({ datei: "7.md", meldung: "abgelehnt" });
    expect(spieleEin).toHaveBeenCalledTimes(1 + 3 + 1);
  });
});

describe("Abgelehntes nach Ursache", () => {
  it("fasst Karten bei der Quelle oder Tafel zusammen, an der sie scheitern", () => {
    const quelle = { datei: "quellen/alt.md", meldung: "Quelle alt: rechte_status fehlt oder ist unbekannt (frei, intern oder offen)." };
    const einzeln = { datei: "karten/TST-3.md", meldung: "Karte TST-3: Quelle „neu“ steht nicht im Register." };
    expect(nachUrsache([
      einzeln, quelle,
      { datei: "karten/TST-1.md", meldung: "Karte TST-1: Quelle „alt“ steht nicht im Register." },
      { datei: "karten/TST-2.md", meldung: "Karte TST-2: Quelle „alt“ steht nicht im Register." },
    ])).toEqual([{ ...quelle, folgen: ["karten/TST-1.md", "karten/TST-2.md"] }, { ...einzeln, folgen: [] }]);
  });
});

describe("library_import_batch", () => {
  let db: PGlite;
  beforeAll(async () => { db = await installation(); }, 60_000);

  it("ein abgelehnter Eintrag hält die übrigen nicht auf, und die Reihenfolge bleibt", async () => {
    const eintraege = [
      { datei: "a.md", art: "darstellung", daten: { id: "TST", titel: "Probe", ebenen: ["Armee"] }, text: null },
      { datei: "b.md", art: "quelle", daten: { id: "ohne-rechte", titel: "Ohne Rechte" }, text: null },
      { datei: "c.md", art: "bild", daten: { id: "TST-T1", darstellung: "TST", titel: "Tafel", rechte_status: "frei" }, text: "Text" },
    ];
    const { rows } = await db.query<{ r: { datei: string; meldung: string }[] }>(
      "select public.library_import_batch($1::jsonb) as r", [JSON.stringify(eintraege)]);
    expect(rows[0].r).toEqual([{ datei: "b.md", meldung: expect.stringContaining("rechte_status") }]);
    expect((await db.query("select id, body from public.library_plates")).rows).toEqual([{ id: "TST-T1", body: "Text" }]);
  });

  it("an die gemerkten Texte kommt nur der Server", async () => {
    const { rows } = await db.query<{ wer: string; darf: boolean }>(
      `select r as wer, has_table_privilege(r, 'public.library_file_texts', 'select') as darf
       from unnest(array['anon', 'authenticated', 'service_role']) r`);
    expect(rows.map((z) => z.darf)).toEqual([false, false, true]);
  });
});
