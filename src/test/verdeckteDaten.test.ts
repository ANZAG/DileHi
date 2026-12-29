// @vitest-environment node
import { beforeAll, describe, expect, it } from "vitest";
import type { PGlite } from "@electric-sql/pglite";
import { installation } from "./hilfe/buehne";

/**
 * Was die Oberfläche nicht zeigt, darf auch eine direkte Abfrage der
 * Datenbank nicht hergeben.
 */

const VORSTAND = "de7a1100-0000-4000-8000-000000000001";
const MITGLIED = "de7a1100-0000-4000-8000-000000000002";
const FREMD = "de7a1100-0000-4000-8000-000000000003";

let db: PGlite;

/** Eine Abfrage mit der Rolle und dem Konto, mit denen die Schnittstelle sie stellte. */
async function als<T>(wer: string | null, sql: string, werte: unknown[] = []): Promise<T[]> {
  await db.query("select set_config('request.jwt.claim.sub', $1, false)", [wer ?? ""]);
  await db.exec(`set role ${wer ? "authenticated" : "anon"}`);
  try {
    return (await db.query<T>(sql, werte)).rows;
  } finally {
    await db.exec("reset role");
    await db.query("select set_config('request.jwt.claim.sub', '', false)");
  }
}

const eine = async (sql: string, werte: unknown[] = []) => (await db.query<{ id: string }>(sql, werte)).rows[0].id;

beforeAll(async () => {
  db = await installation();
  await db.exec("grant usage on schema auth to anon, authenticated");
  for (const [id, rolle] of [[VORSTAND, "officiatus_1"], [MITGLIED, "mitglied"], [FREMD, null]] as const) {
    await db.query("insert into auth.users (id, email) values ($1, $2) on conflict (id) do nothing", [id, `${id}@example.org`]);
    await db.query("insert into public.profiles (id, display_name) values ($1, 'Probe') on conflict (id) do nothing", [id]);
    if (rolle) await db.query("insert into public.user_roles (user_id, role) values ($1, $2) on conflict do nothing", [id, rolle]);
  }
  await db.exec(`
    insert into public.role_permissions (role, permission, granted) values
      ('officiatus_1', 'elections.manage', true), ('officiatus_1', 'site.layout_edit', true),
      ('officiatus_1', 'announcements.moderate', true), ('officiatus_1', 'forum.moderate', true)
    on conflict (role, permission) do update set granted = true`);
}, 240_000);

describe("Seitenentwürfe", () => {
  const FERTIG = '{"content":[],"root":{"props":{"stand":"online"}}}';
  const ENTWURF = '{"content":[],"root":{"props":{"stand":"geheim"}}}';
  let seite: string;

  beforeAll(async () => {
    seite = await eine(
      "insert into public.site_pages (slug, title, content, is_published) values ('verdeckt', 'Verdeckt', $1::jsonb, true) returning id", [FERTIG]);
    await als(VORSTAND, "insert into public.site_page_drafts (page_id, content) values ($1, $2::jsonb)", [seite, ENTWURF]);
  });

  it("die Seite sieht jeder, den Entwurf nicht", async () => {
    const zeilen = await als<object>(null, "select * from public.site_pages where id = $1", [seite]);
    expect(zeilen).toHaveLength(1);
    expect(JSON.stringify(zeilen)).not.toContain("geheim");
    await expect(als(null, "select * from public.site_page_drafts")).rejects.toThrow("permission denied");
  });

  it("ein Mitglied ohne Redaktionsrecht liest und schreibt keinen", async () => {
    expect(await als(MITGLIED, "select * from public.site_page_drafts")).toHaveLength(0);
    await expect(als(MITGLIED,
      "insert into public.site_page_drafts (page_id, content) values ($1, '{}') on conflict (page_id) do update set content = excluded.content", [seite]))
      .rejects.toThrow("row-level security");
  });

  it("die Redaktion findet ihn wieder, auch nach Löschen und Zurückholen der Seite", async () => {
    expect(await als(VORSTAND, "select * from public.site_page_drafts where page_id = $1", [seite])).toHaveLength(1);
    await als(VORSTAND, "delete from public.site_pages where id = $1", [seite]);
    const fassung = await eine("select id from public.site_page_versions where page_id = $1 and kind = 'deleted'", [seite]);
    await als(VORSTAND, "select public.restore_deleted_page($1)", [fassung]);
    const [entwurf] = await als<{ content: unknown }>(VORSTAND, "select content from public.site_page_drafts where page_id = $1", [seite]);
    expect(entwurf.content).toEqual(JSON.parse(ENTWURF));
  });
});

describe("Abstimmungen im Entwurf", () => {
  it("sieht samt Kandidaten nur, wer Abstimmungen verwaltet", async () => {
    const thema = await eine("insert into public.election_groups (title, created_by) values ('Probe', $1) returning id", [VORSTAND]);
    const wahl = await eine(
      "insert into public.elections (group_id, title, status, created_by) values ($1, 'Vorstandswahl', 'draft', $2) returning id", [thema, VORSTAND]);
    await db.query("insert into public.candidates (election_id, name) values ($1, 'Kandidatin')", [wahl]);
    const lesen = async (wer: string) => [
      (await als(wer, "select id from public.elections where id = $1", [wahl])).length,
      (await als(wer, "select id from public.candidates where election_id = $1", [wahl])).length,
    ];
    expect(await lesen(MITGLIED)).toEqual([0, 0]);
    expect(await lesen(VORSTAND)).toEqual([1, 1]);
    await db.query("update public.elections set status = 'active' where id = $1", [wahl]);
    expect(await lesen(MITGLIED)).toEqual([1, 1]);
  });
});

describe("Umfragen im Forum", () => {
  it("geben fremde Stimmen nicht her", async () => {
    const rubrik = await eine("insert into public.forum_categories (name, slug, status) values ('Probe', 'probe-verdeckt', 'aktiv') returning id");
    await db.query("insert into public.forum_category_roles (category_id, role, can_view) values ($1, 'mitglied', true)", [rubrik]);
    const thema = await eine("insert into public.forum_threads (category_id, title, slug, created_by) values ($1, 'Umfrage', 'umfrage', $2) returning id", [rubrik, VORSTAND]);
    const beitrag = await eine(
      "insert into public.forum_posts (thread_id, body, created_by, payload) values ($1, 'Wer?', $2, '{\"anonym\":true}') returning id", [thema, VORSTAND]);
    const stimme = "insert into public.forum_poll_votes (post_id, user_id, option_key) values ($1, $2, 'a')";
    await als(VORSTAND, stimme, [beitrag, VORSTAND]);
    await als(MITGLIED, stimme, [beitrag, MITGLIED]);

    expect(await als(MITGLIED, "select user_id from public.forum_poll_votes where post_id = $1", [beitrag])).toEqual([{ user_id: MITGLIED }]);
    const [stand] = await als<{ stimmen: number; namen: string[] }>(MITGLIED, "select * from public.forum_poll_results($1)", [beitrag]);
    expect(stand.stimmen).toBe(2);
    expect(stand.namen).toEqual([]);

    await db.query("delete from public.forum_category_roles where category_id = $1", [rubrik]);
    await db.query("delete from public.forum_poll_votes where user_id = $1", [MITGLIED]);
    await expect(als(MITGLIED, stimme, [beitrag, MITGLIED])).rejects.toThrow("row-level security");
  });
});

describe("Ankündigungen", () => {
  it("Anhänge fügt nur hinzu, wer Ankündigungen schreiben darf", async () => {
    const ankuendigung = await eine("insert into public.announcements (title, content, created_by) values ('Probe', 'Text', $1) returning id", [VORSTAND]);
    const anhang = "insert into public.announcement_files (announcement_id, name, storage_path) values ($1, 'a.pdf', 'announcements/a.pdf')";
    await expect(als(MITGLIED, anhang, [ankuendigung])).rejects.toThrow("row-level security");
    await expect(als(VORSTAND, anhang, [ankuendigung])).resolves.toBeDefined();
  });
});

describe("Mitgliederverzeichnis", () => {
  it("ein Konto ohne Rolle bekommt keine Namen", async () => {
    expect(await als(FREMD, "select * from public.get_member_directory()")).toHaveLength(0);
    expect((await als(MITGLIED, "select * from public.get_member_directory()")).length).toBeGreaterThan(1);
  });
});

describe("Anmeldungen zu Veranstaltungen", () => {
  it("wer nur die E-Mail-Adresse eines Mitglieds kennt, meldet es nicht an", async () => {
    const termin = await eine("insert into public.events (title, start_date, created_by) values ('Burgfest', now(), $1) returning id", [VORSTAND]);
    await db.query(
      "insert into public.event_forms (event_id, title, created_by, is_open, public_token) values ($1, 'Anmeldung', $2, true, 'probe-verdeckt')", [termin, VORSTAND]);
    const absenden = "select public.submit_form_response('probe-verdeckt', 'Wer auch immer', $1, '[]'::jsonb) as schluessel";
    const besitzer = async (schluessel: string) =>
      (await db.query<{ user_id: string | null }>("select user_id from public.event_form_responses where edit_token = $1", [schluessel])).rows[0].user_id;

    const [gast] = await als<{ schluessel: string }>(null, absenden, [`${MITGLIED}@example.org`]);
    expect(await besitzer(gast.schluessel)).toBeNull();
    const [selbst] = await als<{ schluessel: string }>(MITGLIED, absenden, ["egal@example.org"]);
    expect(await besitzer(selbst.schluessel)).toBe(MITGLIED);
  });
});
