// @vitest-environment node
import { describe, expect, it } from "vitest";
import { parse, stringify } from "yaml";
import { themaSpeichern, type Umgebung } from "../../supabase/functions/mcp/themen";

/** Eigene Themenseiten über den Claude-Zugang: Niemand ändert fremde. */

const ANNA = { id: "anna", name: "Anna" };
const BERND = { id: "bernd", name: "Bernd" };
const ID = "NAS15-ausruestung-tornister";

const datei = (kopf = "", id = ID) =>
  `---\nid: ${id}\ndarstellung: NAS15\ntitel: Tornister\nkapitel: 8\n${kopf}---\n\n## Kurzantwort\n\nText.\n`;

function bibliothek({ vorhanden = [] as string[], wege = [] as string[] } = {}) {
  const dateien = new Map<string, { weg: string; inhalt: string; fassung: number }>(
    wege.map((weg, i) => [`alt${i}`, { weg, inhalt: "fremd", fassung: 1 }]));
  const autoren = new Map<string, { created_by: string; item_id: string | null }>();
  const als = (id: string) => ({ id, fassung: `v${dateien.get(id)!.fassung}` });
  const umgebung = (mitglied: typeof ANNA): Umgebung => ({
    mitglied,
    heute: "2027-01-05",
    yaml: { parse, stringify },
    ablage: {
      suchen: async (weg) => { const t = [...dateien].find(([, d]) => d.weg === weg); return t ? als(t[0]) : null; },
      holen: async (id) => (dateien.has(id) ? als(id) : null),
      lesen: async (id) => dateien.get(id)!.inhalt,
      anlegen: async (weg, inhalt) => { const id = `d${dateien.size}`; dateien.set(id, { weg, inhalt, fassung: 1 }); return als(id); },
      ersetzen: async (id, inhalt) => { const d = dateien.get(id)!; d.inhalt = inhalt; d.fassung++; return als(id); },
    },
    eigentum: {
      von: async (t) => autoren.get(t) ?? null,
      reservieren: async (t, m) => !autoren.has(t) && Boolean(autoren.set(t, { created_by: m, item_id: null })),
      merken: async (t, id) => { autoren.get(t)!.item_id = id; },
      freigeben: async (t) => { autoren.delete(t); },
    },
    darstellung: async (k) => (k === "NAS15" ? { chapters: [{ nr: 8 }, { nr: 9 }] } : null),
    vorhanden: async (t) => vorhanden.includes(t),
  });
  return { dateien, autoren, umgebung };
}

describe("Eine eigene Themenseite", () => {
  it("landet im Entwurfsordner, mit Stand und Verfasser", async () => {
    const b = bibliothek();
    const neu = await themaSpeichern(ID, datei("angelegt_von: Jemand\n"), null, b.umgebung(ANNA));
    const d = b.dateien.get(neu.id)!;
    expect(d.weg).toBe(`_themen_entwurf/NAS15/${ID}.md`);
    expect(d.inhalt).toContain("stand: 2027-01-05");
    expect(d.inhalt).toContain("angelegt_von: Anna");
    expect(d.inhalt).toContain("## Kurzantwort");
  });

  it("lässt sich mit der gelesenen Fassung ändern, ohne sie nicht", async () => {
    const b = bibliothek();
    const neu = await themaSpeichern(ID, datei(), null, b.umgebung(ANNA));
    await expect(themaSpeichern(ID, datei(), null, b.umgebung(ANNA))).rejects.toThrow("Lies das Thema");
    b.dateien.get(neu.id)!.fassung++; // die Pflege hat etwas geändert
    await expect(themaSpeichern(ID, datei(), neu.fassung, b.umgebung(ANNA))).rejects.toThrow("inzwischen geändert");
    await expect(themaSpeichern(ID, datei(), "v2", b.umgebung(ANNA))).resolves.toMatchObject({ fassung: "v3" });
  });

  it("ändert kein anderes Mitglied, auch nicht mit der richtigen Fassung", async () => {
    const b = bibliothek();
    const neu = await themaSpeichern(ID, datei(), null, b.umgebung(ANNA));
    await expect(themaSpeichern(ID, datei(), neu.fassung, b.umgebung(BERND))).rejects.toThrow("anderes Mitglied");
    expect(b.dateien.get(neu.id)!.inhalt).toContain("angelegt_von: Anna");
  });
});

describe("Was es schon gibt, bleibt unberührt", () => {
  it("eine Themenseite in der Bibliothek", async () => {
    const b = bibliothek({ vorhanden: [ID] });
    await expect(themaSpeichern(ID, datei(), null, b.umgebung(ANNA))).rejects.toThrow("gibt es schon");
    expect(b.dateien.size).toBe(0);
  });

  it("eine Datei der Pflege, auch wenn sie noch nicht eingelesen ist", async () => {
    for (const ordner of ["themen", "_themen_entwurf"]) {
      const b = bibliothek({ wege: [`${ordner}/NAS15/${ID}.md`] });
      await expect(themaSpeichern(ID, datei(), null, b.umgebung(ANNA))).rejects.toThrow("gibt es schon");
      expect(b.autoren.size).toBe(0);
    }
  });
});

describe("Eine unpassende Datei", () => {
  it("wird abgelehnt und belegt keine Kennung", async () => {
    const b = bibliothek();
    const u = b.umgebung(ANNA);
    for (const [id, inhalt] of [
      ["NAS15-../../x", datei()],
      ["nas15-klein", datei()],
      [ID, "ohne Kopfdaten"],
      [ID, datei("", "NAS15-anderes")],
      [ID, datei().replace("kapitel: 8", "kapitel: 2")],
      [ID, datei().replace("darstellung: NAS15", "darstellung: PI21")],
    ]) {
      await expect(themaSpeichern(id, inhalt, null, u), id + inhalt).rejects.toThrow();
    }
    expect(b.autoren.size).toBe(0);
    expect(b.dateien.size).toBe(0);
  });
});
