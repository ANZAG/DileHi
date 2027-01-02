// @vitest-environment node
import { beforeAll, describe, expect, it } from "vitest";
import type { PGlite } from "@electric-sql/pglite";
import { installation } from "./hilfe/buehne";

/**
 * Wer welche Datenbankfunktion wirklich ausführen darf – geprüft an der
 * Datenbank, nicht am Wortlaut der Migrationen.
 *
 * Die Prüfung in funktionsrechte.test.ts liest den Ausgangsstand: Jede
 * Funktion entzieht PUBLIC ihre Rechte. Supabase vergibt das Recht aber über
 * eine Voreinstellung direkt an anon, nicht über PUBLIC – anon dürfte dann
 * trotzdem etwa das Mitgliederverzeichnis abfragen. Die Bühne bildet diese
 * Voreinstellung nach; hier wird gefragt, was dabei herauskommt.
 */

const OHNE_ANMELDUNG = [
  "contribution_category_offered", "contribution_category_status",
  "forum_mentioned_users", "get_contribution_rate", "get_current_contribution_rate",
  "get_current_statutes_path", "get_form_by_token", "get_public_personas",
  "get_public_settings", "get_response_by_edit_token", "has_leadership_role",
  "has_permission", "is_member", "library_share_open", "library_share_read", "module_enabled", "module_status",
  "public_branding", "public_contribution_settings", "public_site_figures",
  "seo_organization_pages", "setup_needed", "site_languages",
  "submit_form_response", "update_response_by_edit_token", "website_design",
].sort();

let db: PGlite;
beforeAll(async () => { db = await installation(); }, 240_000);

const ausfuehrbar = async (rolle: string) => (await db.query<{ name: string }>(`
  select distinct p.proname as name from pg_proc p
   where p.pronamespace = 'public'::regnamespace
     and not exists (select 1 from pg_depend d where d.objid = p.oid and d.deptype = 'e')
     and has_function_privilege($1, p.oid, 'EXECUTE')
   order by 1`, [rolle])).rows.map((r) => r.name);

describe("Rechte an Datenbankfunktionen, so wie sie in der Datenbank stehen", () => {
  it("ohne Anmeldung nur die Funktionen der öffentlichen Seite", async () => {
    expect(await ausfuehrbar("anon")).toEqual(OHNE_ANMELDUNG);
  });

  it("das Mitgliederverzeichnis und die Sicherung nie ohne Anmeldung", async () => {
    const anon = await ausfuehrbar("anon");
    for (const f of [
      "get_member_directory", "get_member_ids", "pending_digests", "backup_schema_ddl", "backup_manifest",
      // Mitgliederzahl und Stand der Einrichtung (Bankkonto hinterlegt?) gehen Gäste nichts an.
      "count_members", "onboarding_completed_tasks",
    ]) {
      expect(anon, f).not.toContain(f);
    }
  });

  it("Angemeldete sehen Mitgliederzahl und ihre erledigten Schritte weiter", async () => {
    const angemeldet = await ausfuehrbar("authenticated");
    expect(angemeldet).toContain("count_members");
    expect(angemeldet).toContain("onboarding_completed_tasks");
  });

  it("die Server-Funktionen auch nicht für Angemeldete", async () => {
    const angemeldet = await ausfuehrbar("authenticated");
    for (const f of ["pending_digests", "push_targets_for_thread", "push_mark_failure", "backup_manifest", "backup_schema_ddl", "mcp_schluessel",
      "has_voted", "can_vote", "get_user_vote_count", "forum_thread_audience", "ensure_event_thread", "get_pending_application_count"]) {
      expect(angemeldet, f).not.toContain(f);
    }
  });

  it("eine künftige Funktion steht nicht von selbst offen", async () => {
    await db.exec(`create function public.probe_neu() returns int language sql as 'select 1';`);
    try {
      expect(await ausfuehrbar("anon")).not.toContain("probe_neu");
      expect(await ausfuehrbar("authenticated")).not.toContain("probe_neu");
    } finally {
      await db.exec(`drop function public.probe_neu();`);
    }
  });
});

describe("Rechte an Tabellen", () => {
  const tabellen = async (bedingung: string) => (await db.query<{ name: string }>(`
    select c.relname as name from pg_class c
     where c.relnamespace = 'public'::regnamespace and c.relkind = 'r' and (${bedingung})
     order by 1`)).rows.map((r) => r.name);

  it("die Dienstrolle liest und schreibt jede Tabelle, sonst scheitern Server-Funktionen und Sicherung", async () => {
    expect(await tabellen(`
      not has_table_privilege('service_role', c.oid, 'select')
      or not has_table_privilege('service_role', c.oid, 'insert')
      or not has_table_privilege('service_role', c.oid, 'update')
      or not has_table_privilege('service_role', c.oid, 'delete')`)).toEqual(["anfragen_bremse"]);
  });

  it("Gäste schreiben nur das Kontaktformular direkt", async () => {
    expect(await tabellen("has_table_privilege('anon', c.oid, 'insert, update, delete, truncate')")).toEqual(["contact_messages"]);
  });

  it("niemand mit Zugang zur Website leert ganze Tabellen", async () => {
    expect(await tabellen("has_table_privilege('authenticated', c.oid, 'truncate')")).toEqual([]);
  });
});

/**
 * Über die Schnittstelle weist die Datenbank jedes UPDATE und DELETE ohne WHERE
 * ab (safeupdate), auch tief in einem Auslöser. Die Bühne lässt es durchgehen.
 */
it("keine Funktion ändert oder löscht ohne WHERE", async () => {
  const funktionen = (await db.query<{ name: string; text: string }>(
    "select proname as name, prosrc as text from pg_proc where pronamespace in (select oid from pg_namespace where nspname in ('public', 'intern'))")).rows;
  const ohneWhere = funktionen.flatMap(({ name, text }) =>
    text.replace(/--[^\n]*/g, "").split(";")
      .filter((satz) => /\bupdate\s+[a-z_.]+\s+(?:as\s+)?(?:[a-z_]+\s+)?set\s|\bdelete\s+from\s/i.test(satz) && !/\bwhere\b/i.test(satz))
      .map(() => name));
  expect(ohneWhere).toEqual([]);
});
