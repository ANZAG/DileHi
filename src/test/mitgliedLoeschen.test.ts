// @vitest-environment node
import type { PGlite } from "@electric-sql/pglite";
import { beforeAll, describe, expect, it } from "vitest";
import { installation } from "./hilfe/buehne";
import { LOESCHEN, UEBERTRAGEN } from "../../supabase/functions/manage-member/bestand";

/**
 * Beim Löschen eines Mitglieds bleibt nichts Persönliches liegen
 * (supabase/functions/manage-member).
 *
 * Was auf Konto oder Profil verweist, räumt die Datenbank selbst auf. Alles
 * andere muss in einer der beiden Listen stehen.
 */

/** Bleibt mit Absicht stehen: Nachweise des Vereins, bei denen es auf den Vorgang ankommt. */
const BLEIBT = new Set(["event_form_responses.user_id"]);

let db: PGlite;
beforeAll(async () => { db = await installation(); }, 60_000);

const spalten = async (sql: string) =>
  (await db.query<{ spalte: string }>(sql)).rows.map((z) => z.spalte);

describe("Mitglied löschen", () => {
  it("nennt nur Tabellen und Spalten, die es gibt", async () => {
    const alle = new Set(await spalten(
      "select table_name || '.' || column_name as spalte from information_schema.columns where table_schema = 'public'"));
    expect([...UEBERTRAGEN, ...LOESCHEN].map((z) => z.join(".")).filter((s) => !alle.has(s))).toEqual([]);
  });

  it("lässt keine persönliche Tabelle aus", async () => {
    const persoenlich = await spalten(`
      select c.table_name || '.' || c.column_name as spalte
        from information_schema.columns c
        join information_schema.tables t using (table_schema, table_name)
       where c.table_schema = 'public' and t.table_type = 'BASE TABLE'
         and c.column_name in ('user_id', 'voter_id')
         and not exists (
           select 1 from pg_constraint k
             join pg_attribute a on a.attrelid = k.conrelid and a.attnum = k.conkey[1]
            where k.contype = 'f' and k.confdeltype in ('c', 'n')
              and k.conrelid = format('public.%I', c.table_name)::regclass and a.attname = c.column_name)`);
    const geregelt = new Set(LOESCHEN.map((z) => z.join(".")));
    expect(persoenlich.filter((s) => !geregelt.has(s) && !BLEIBT.has(s))).toEqual([]);
  });
});
