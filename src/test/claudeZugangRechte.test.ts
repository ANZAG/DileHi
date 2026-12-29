// @vitest-environment node
import { beforeAll, describe, expect, it } from "vitest";
import type { PGlite } from "@electric-sql/pglite";
import { installation } from "./hilfe/buehne";
import { istAnwendungsSchluessel } from "../../supabase/functions/_shared/zugang";
import { istBekannteAnwendung } from "../lib/anwendungsAdresse";

/**
 * Der Schlüssel, den eine verbundene Anwendung bekommt, trägt alle Rechte des
 * Mitglieds. Er darf nur über den Claude-Zugang etwas bewirken.
 */

const MITGLIED = "c1a0de00-0000-4000-8000-000000000001";
const SITZUNG = "c1a0de00-0000-4000-8000-0000000000aa";
const ANWENDUNG = { sub: MITGLIED, client_id: "app", session_id: SITZUNG };

let db: PGlite;
let ausweis: string;

beforeAll(async () => {
  db = await installation();
  await db.query("insert into auth.users (id, email) values ($1, 'clara@example.org') on conflict (id) do nothing", [MITGLIED]);
  await db.query("insert into auth.sessions (id, user_id) values ($1, $2) on conflict (id) do nothing", [SITZUNG, MITGLIED]);
  ausweis = (await db.query<{ a: string }>("select public.mcp_schluessel() as a")).rows[0].a;
}, 240_000);

/** Eine Anfrage, wie die Schnittstelle sie sieht: Rolle, Angaben aus dem Schlüssel, Kopfzeilen. */
async function anfrage<T>(angaben: object | null, koepfe: object, sql: string): Promise<T[]> {
  await db.query("select set_config('request.jwt.claims', $1, false), set_config('request.headers', $2, false)",
    [angaben ? JSON.stringify(angaben) : "", JSON.stringify(koepfe)]);
  await db.exec("set role authenticated");
  try {
    return (await db.query<T>(sql)).rows;
  } finally {
    await db.exec("reset role");
    await db.exec("select set_config('request.jwt.claims', '', false), set_config('request.headers', '', false)");
  }
}

const pruefen = (angaben: object | null, koepfe: object = {}) =>
  anfrage(angaben, koepfe, "select intern.anfrage_pruefen()");

describe("Vor jeder Anfrage an die Datenbank", () => {
  it("läuft die Prüfung", async () => {
    const { rows } = await db.query<{ einstellung: string[] }>(
      "select s.setconfig as einstellung from pg_db_role_setting s join pg_roles r on r.oid = s.setrole where r.rolname = 'authenticator'");
    expect(rows[0].einstellung).toContain("pgrst.db_pre_request=intern.anfrage_pruefen");
  });

  it("die Anmeldung in der Website bleibt unberührt", async () => {
    await expect(pruefen({ sub: MITGLIED, session_id: SITZUNG })).resolves.toBeDefined();
    await expect(pruefen(null)).resolves.toBeDefined();
  });

  it("eine Anwendung kommt direkt nicht an die Datenbank", async () => {
    await expect(pruefen(ANWENDUNG)).rejects.toThrow("nur für die verbundene Anwendung");
    await expect(pruefen(ANWENDUNG, { "x-ding-mcp": "geraten" })).rejects.toThrow();
  });

  it("über den Claude-Zugang schon", async () => {
    await expect(pruefen(ANWENDUNG, { "x-ding-mcp": ausweis })).resolves.toBeDefined();
  });

  it("nach dem Trennen auch darüber nicht mehr", async () => {
    const getrennt = { ...ANWENDUNG, session_id: "c1a0de00-0000-4000-8000-0000000000bb" };
    await expect(pruefen(getrennt, { "x-ding-mcp": ausweis })).rejects.toThrow();
  });

  it("den Ausweis des Claude-Zugangs liest kein Mitglied", async () => {
    await expect(anfrage(null, {}, "select public.mcp_schluessel()")).rejects.toThrow("permission denied");
    await expect(anfrage(null, {}, "select wert from intern.mcp_schluessel")).rejects.toThrow("permission denied");
  });
});

describe("Die Dateiablage", () => {
  it("zeigt einer Anwendung nichts und nimmt nichts von ihr an", async () => {
    await db.exec(`
      grant usage on schema storage to authenticated;
      grant select, insert on storage.objects to authenticated;
      insert into storage.buckets (id, name) values ('gallery', 'gallery') on conflict (id) do nothing;
      insert into storage.objects (bucket_id, name) values ('gallery', 'probe.jpg');`);
    const lesen = "select name from storage.objects where name = 'probe.jpg'";
    expect(await anfrage({ sub: MITGLIED }, {}, lesen)).toHaveLength(1);
    expect(await anfrage(ANWENDUNG, {}, lesen)).toHaveLength(0);
    await expect(anfrage(ANWENDUNG, {}, "insert into storage.objects (bucket_id, name) values ('gallery', 'x.jpg')"))
      .rejects.toThrow("row-level security");
  });
});

describe("Die übrigen Server-Funktionen", () => {
  const schluessel = (angaben: object) => `Bearer kopf.${btoa(JSON.stringify(angaben))}.unterschrift`;

  it("erkennen den Schlüssel einer Anwendung", () => {
    expect(istAnwendungsSchluessel(schluessel({ sub: "a", client_id: "app" }))).toBe(true);
    expect(istAnwendungsSchluessel(`  bearer   ${schluessel({ client_id: "app" }).slice(7)} `)).toBe(true);
    expect(istAnwendungsSchluessel(schluessel({ sub: "a", session_id: "s" }))).toBe(false);
  });

  it("lehnen ab, was sich nicht lesen lässt", () => {
    expect(istAnwendungsSchluessel("Bearer kaputt")).toBe(true);
    expect(istAnwendungsSchluessel("")).toBe(true);
  });
});

describe("Die Zustimmungsseite", () => {
  it("verbindet nur Claude und den eigenen Rechner", () => {
    expect(istBekannteAnwendung("https://claude.ai/api/mcp/auth_callback")).toBe(true);
    expect(istBekannteAnwendung("https://claude.com/api/mcp/auth_callback")).toBe(true);
    expect(istBekannteAnwendung("http://localhost:33418/callback")).toBe(true);
    for (const fremd of [
      "https://claude.ai.example.org/cb", "https://example.org/claude.ai", "http://claude.ai/cb",
      "https://claude.ai@example.org/cb", "boese://claude.ai", "kein Link",
    ]) {
      expect(istBekannteAnwendung(fremd), fremd).toBe(false);
    }
  });
});
