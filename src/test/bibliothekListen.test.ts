// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";

/**
 * Listen der Bibliothek vom Gerät: nur solange die Datenbank denselben Stand
 * meldet, nie für Gäste, nie über die Abmeldung hinaus.
 */

const { db, geraet } = vi.hoisted(() => ({
  db: {
    stand: { cards: "1", sources: "1" } as Record<string, string> | null,
    zeilen: [{ id: "A" }] as { id: string }[],
    sitzung: {} as object | null,
    gelesen: [] as string[],
    standAbfragen: 0,
  },
  geraet: new Map<string, unknown>(),
}));

vi.mock("@/lib/geraetespeicher", () => ({
  geraetespeicher: () => ({
    lesen: async (_ablage: string, name: string) => structuredClone(geraet.get(name)),
    auftrag: async (_ablage: string, _modus: string, tun: (s: unknown) => unknown) =>
      tun({ put: (wert: unknown, name: string) => geraet.set(name, structuredClone(wert)), clear: () => geraet.clear() }),
  }),
}));
vi.mock("@/daten/bibliothekFreigabe", () => ({
  gastSchluessel: async () => (db.sitzung ? null : "gast"),
  liesFreigabe: async () => [{ id: "GAST" }],
}));
vi.mock("@/integrations/supabase/client", () => {
  const abfrage = (tabelle: string) => {
    const kette = {
      select: () => kette,
      order: () => kette,
      range: async () => {
        db.gelesen.push(tabelle);
        return { data: db.zeilen, error: null, count: db.zeilen.length };
      },
    };
    return kette;
  };
  return {
    supabase: {
      from: abfrage,
      rpc: async () => {
        db.standAbfragen++;
        return db.stand ? { data: db.stand, error: null } : { data: null, error: { message: "gibt es nicht" } };
      },
      auth: { getSession: async () => ({ data: { session: db.sitzung } }) },
    },
  };
});

const nachgereicht = vi.fn();

/** Die Website frisch geöffnet: Was nur im Arbeitsspeicher lag, ist weg. */
async function oeffnen() {
  vi.resetModules();
  const [daten, { listenspeicher }] = await Promise.all([import("@/daten/bibliothek"), import("@/lib/listenspeicher")]);
  return { ...daten, listenspeicher };
}

beforeEach(() => {
  Object.assign(db, { stand: { cards: "1", sources: "1" }, zeilen: [{ id: "A" }], sitzung: {}, gelesen: [], standAbfragen: 0 });
  geraet.clear();
  nachgereicht.mockReset();
});

describe("Listen der Bibliothek", () => {
  it("kommen beim nächsten Öffnen vom Gerät", async () => {
    expect(await (await oeffnen()).ladeKarten(nachgereicht)).toEqual([{ id: "A" }]);
    expect(await (await oeffnen()).ladeKarten(nachgereicht)).toEqual([{ id: "A" }]);
    expect(db.gelesen).toEqual(["library_cards"]);
  });

  it("werden neu geladen, sobald sich ihr Stand ändert – und nur sie", async () => {
    const b = await oeffnen();
    await Promise.all([b.ladeKarten(nachgereicht), b.ladeBibliotheksquellen(nachgereicht)]);
    db.gelesen = [];
    db.stand = { cards: "2", sources: "1" };
    db.zeilen = [{ id: "B" }];
    expect(await b.ladeKarten(nachgereicht)).toEqual([{ id: "B" }]);
    expect(await b.ladeBibliotheksquellen(nachgereicht)).toEqual([{ id: "A" }]);
    expect(db.gelesen).toEqual(["library_cards"]);
  });

  it("stehen beim nächsten Öffnen sofort da, auch wenn sich etwas geändert hat; die neue folgt", async () => {
    await (await oeffnen()).ladeKarten(nachgereicht);
    db.stand = { cards: "2", sources: "1" };
    db.zeilen = [{ id: "B" }];
    expect(await (await oeffnen()).ladeKarten(nachgereicht)).toEqual([{ id: "A" }]);
    await vi.waitFor(() => expect(nachgereicht).toHaveBeenCalledExactlyOnceWith([{ id: "B" }]));
    expect(await (await oeffnen()).ladeKarten(nachgereicht)).toEqual([{ id: "B" }]);
  });

  it("reichen nichts nach, wenn alles beim Alten ist", async () => {
    await (await oeffnen()).ladeKarten(nachgereicht);
    const b = await oeffnen();
    await b.ladeKarten(nachgereicht);
    // Erst nach dieser Antwort ist auch die Prüfung davor beendet.
    await b.ladeKarten(nachgereicht);
    expect(nachgereicht).not.toHaveBeenCalled();
    expect(db.gelesen).toEqual(["library_cards"]);
  });

  it("fragen zusammen nur einmal nach dem Stand", async () => {
    const b = await oeffnen();
    await Promise.all([b.ladeKarten(nachgereicht), b.ladeBibliotheksquellen(nachgereicht), b.ladeTafeln(nachgereicht)]);
    expect(db.standAbfragen).toBe(1);
  });

  it("kommen aus der Datenbank, wenn der Stand nicht zu ermitteln ist", async () => {
    db.stand = null;
    const b = await oeffnen();
    expect(await b.ladeKarten(nachgereicht)).toEqual([{ id: "A" }]);
    expect(geraet.size).toBe(0);
  });

  it("gelten nicht mehr, wenn die Website andere Spalten abfragt", async () => {
    const { listenspeicher } = await oeffnen();
    await listenspeicher.merke("cards", "1", "id", [{ id: "ALT" }]);
    expect(await (await oeffnen()).ladeKarten(nachgereicht)).toEqual([{ id: "A" }]);
  });

  it("bleiben bei Gästen nicht auf dem Gerät", async () => {
    db.sitzung = null;
    expect(await (await oeffnen()).ladeKarten(nachgereicht)).toEqual([{ id: "GAST" }]);
    expect(geraet.size).toBe(0);
    expect(db.standAbfragen).toBe(0);
  });

  it("sind nach der Abmeldung weg, auch wenn gerade noch geladen wurde", async () => {
    const b = await oeffnen();
    await b.ladeKarten(nachgereicht);
    expect(geraet.size).toBe(1);
    const laden = b.ladeBibliotheksquellen(nachgereicht);
    db.sitzung = null;
    await b.listenspeicher.leeren();
    await laden;
    expect(geraet.size).toBe(0);
  });
});
