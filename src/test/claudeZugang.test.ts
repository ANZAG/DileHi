// @vitest-environment node
import { describe, expect, it } from "vitest";
import { beantworte, type Werkzeug } from "../../supabase/functions/mcp/protokoll";
import {
  alsBerlinerZeit, berlinerDatum, berlinerZeit, gleicherAufbau, pruefeSeitendaten,
} from "../../supabase/functions/mcp/eingaben";

/** Der Claude-Zugang (supabase/functions/mcp) ohne Datenbank: Protokoll und Eingaben. */

const echo: Werkzeug<string> = {
  name: "echo",
  description: "gibt den Kontext zurück",
  inputSchema: { type: "object" },
  async ausfuehren(e, k) {
    if (e.fehler) throw new Error("so nicht");
    return `${k}:${String(e.wort)}`;
  },
};
const frage = (nachricht: unknown) => beantworte(nachricht, [echo], "kontext", "Hinweis");

describe("Protokoll", () => {
  it("stellt sich vor und nimmt die erbetene Fassung", async () => {
    const a = await frage({ jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: "2025-06-18" } });
    expect(a).toMatchObject({ id: 1, result: { protocolVersion: "2025-06-18", capabilities: { tools: {} }, instructions: "Hinweis" } });
  });

  it("antwortet auf eine unbekannte Fassung mit der neuesten", async () => {
    const a = await frage({ jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: "1999-01-01" } });
    expect((a as { result: { protocolVersion: string } }).result.protocolVersion).toBe("2025-11-25");
  });

  it("schweigt auf Benachrichtigungen", async () => {
    expect(await frage({ jsonrpc: "2.0", method: "notifications/initialized" })).toBeNull();
  });

  it("listet Werkzeuge ohne ihre Ausführung", async () => {
    const a = await frage({ jsonrpc: "2.0", id: 2, method: "tools/list" }) as { result: { tools: object[] } };
    expect(a.result.tools).toEqual([{ name: "echo", description: "gibt den Kontext zurück", inputSchema: { type: "object" } }]);
  });

  it("ruft ein Werkzeug mit Kontext auf", async () => {
    const a = await frage({ jsonrpc: "2.0", id: 3, method: "tools/call", params: { name: "echo", arguments: { wort: "hallo" } } });
    expect(a).toMatchObject({ result: { content: [{ type: "text", text: "kontext:hallo" }] } });
  });

  it("gibt Fehler eines Werkzeugs als Ergebnis zurück, damit Claude sie liest", async () => {
    const a = await frage({ jsonrpc: "2.0", id: 4, method: "tools/call", params: { name: "echo", arguments: { fehler: true } } });
    expect(a).toMatchObject({ result: { isError: true, content: [{ text: "so nicht" }] } });
  });

  it("meldet unbekannte Werkzeuge und Methoden", async () => {
    expect(await frage({ jsonrpc: "2.0", id: 5, method: "tools/call", params: { name: "weg" } })).toMatchObject({ error: { code: -32602 } });
    expect(await frage({ jsonrpc: "2.0", id: 6, method: "resources/list" })).toMatchObject({ error: { code: -32601 } });
    expect(await frage([{ jsonrpc: "2.0", id: 7, method: "ping" }])).toMatchObject({ error: { code: -32600 } });
  });
});

describe("Berliner Zeit", () => {
  it("rechnet Winter- und Sommerzeit um", () => {
    expect(berlinerZeit("2027-01-15", "10:00")).toBe("2027-01-15T09:00:00.000Z");
    expect(berlinerZeit("2027-07-15", "10:00")).toBe("2027-07-15T08:00:00.000Z");
    expect(berlinerZeit("2027-03-28", "00:00")).toBe("2027-03-27T23:00:00.000Z");
    expect(berlinerZeit("2027-03-28", "12:00")).toBe("2027-03-28T10:00:00.000Z");
  });

  it("lehnt andere Schreibweisen ab", () => {
    expect(() => berlinerZeit("12.04.2027")).toThrow(/JJJJ-MM-TT/);
    expect(() => berlinerZeit("2027-04-12", "10 Uhr")).toThrow(/HH:MM/);
  });

  it("zeigt Zeitpunkte so, wie man sie in Berlin liest", () => {
    expect(alsBerlinerZeit("2027-04-12T08:00:00.000Z")).toBe("12.04.2027, 10:00");
    expect(alsBerlinerZeit("2027-04-11T22:00:00.000Z", true)).toBe("12.04.2027");
    expect(berlinerDatum(new Date("2027-04-11T22:30:00.000Z"))).toBe("2027-04-12");
  });
});

describe("Seitendaten", () => {
  const seite = {
    root: {},
    content: [
      { type: "Ueberschrift", props: { id: "a", text: "Alt" } },
      { type: "Spalten", props: { id: "b", links: [{ type: "Textabschnitt", props: { id: "c", inhalt: "<p>x</p>" } }] } },
    ],
  };

  it("nimmt die Form des Editors an und lehnt anderes ab", () => {
    expect(pruefeSeitendaten(seite)).toBeNull();
    expect(pruefeSeitendaten({ content: "x", root: {} })).toMatch(/Liste/);
    expect(pruefeSeitendaten({ content: [{ type: "X", props: {} }], root: {} })).toMatch(/props.id/);
    expect(pruefeSeitendaten({ content: [seite.content[0], seite.content[0]], root: {} })).toMatch(/zweimal/);
  });

  it("erkennt geänderten Text als gleichen Aufbau", () => {
    const neu = structuredClone(seite);
    neu.content[0].props.text = "Neu";
    expect(gleicherAufbau(seite, neu)).toBe(true);
  });

  it("erkennt verschobene, neue und verschachtelt geänderte Bausteine", () => {
    expect(gleicherAufbau(seite, { ...seite, content: [...seite.content].reverse() })).toBe(false);
    expect(gleicherAufbau(seite, { ...seite, content: [...seite.content, { type: "Bild", props: { id: "d" } }] })).toBe(false);
    const verschachtelt = structuredClone(seite);
    (verschachtelt.content[1].props as { links: unknown[] }).links = [];
    expect(gleicherAufbau(seite, verschachtelt)).toBe(false);
  });
});
