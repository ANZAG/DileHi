// @vitest-environment node
import { beforeAll, describe, expect, it } from "vitest";
import type { PGlite } from "@electric-sql/pglite";
import { abfragenAls, installation, kontoAnlegen } from "./hilfe/buehne";

/**
 * Was die Rechteverwaltung zeigt, gilt auch bei einer direkten Abfrage der
 * Datenbank – nach oben wie nach unten.
 */

const VORSTAND = "de7a1200-0000-4000-8000-000000000001";
const MITGLIED = "de7a1200-0000-4000-8000-000000000002";
const HELFER = "de7a1200-0000-4000-8000-000000000003";
const NEULING = "de7a1200-0000-4000-8000-000000000004";

let db: PGlite;
const als = <T>(wer: string | null, sql: string, werte?: unknown[]) => abfragenAls<T>(db, wer, sql, werte);
const eine = async (sql: string, werte: unknown[] = []) => (await db.query<{ id: string }>(sql, werte)).rows[0].id;

beforeAll(async () => {
  db = await installation();
  await db.exec(`
    insert into public.role_catalog (key, label, sort_order) values ('helfer_test', 'Helfer', 90) on conflict (key) do nothing;
    insert into public.role_permissions (role, permission, granted) values
      ('officiatus_1', 'roles.manage', true), ('officiatus_1', 'members.manage', true), ('officiatus_1', 'personas.publish', true),
      ('helfer_test', 'members.manage', true), ('helfer_test', 'events.moderate', true), ('helfer_test', 'documents.manage', true),
      ('helfer_test', 'epoch_sources.manage', true), ('helfer_test', 'forum.use', true), ('helfer_test', 'library.read', true)
    on conflict (role, permission) do update set granted = true`);
  await kontoAnlegen(db, VORSTAND, "officiatus_1");
  await kontoAnlegen(db, MITGLIED, "mitglied");
  await kontoAnlegen(db, HELFER, "helfer_test");
  await kontoAnlegen(db, NEULING, null);
}, 240_000);

describe("Rollen", () => {
  const vergeben = "insert into public.user_roles (user_id, role) values ($1, $2)";

  it("wer nur Mitglieder verwaltet, macht sich nicht selbst zum Vorstand", async () => {
    await expect(als(HELFER, vergeben, [HELFER, "officiatus_1"])).rejects.toThrow("row-level security");
    await als(HELFER, "delete from public.user_roles where user_id = $1", [VORSTAND]);
    expect((await db.query("select 1 from public.user_roles where user_id = $1", [VORSTAND])).rows).toHaveLength(1);
  });

  it("eine einfache Mitgliedsrolle vergibt und entzieht er", async () => {
    await als(HELFER, vergeben, [NEULING, "mitglied"]);
    expect(await als(HELFER, "delete from public.user_roles where user_id = $1 returning role", [NEULING])).toEqual([{ role: "mitglied" }]);
  });

  it("ein einfaches Mitglied vergibt keine", async () => {
    await expect(als(MITGLIED, vergeben, [NEULING, "mitglied"])).rejects.toThrow("row-level security");
  });

  it("auch das Konto eines Vorstands fasst er nicht an", async () => {
    const darf = async (wer: string, wen: string) =>
      (await db.query<{ ok: boolean }>("select public.may_manage_member($1, $2) as ok", [wer, wen])).rows[0].ok;
    expect(await darf(HELFER, VORSTAND)).toBe(false);
    expect(await darf(HELFER, MITGLIED)).toBe(true);
    expect(await darf(VORSTAND, HELFER)).toBe(true);
    expect(await darf(MITGLIED, NEULING)).toBe(false);
  });

  it("Rechte ändert nur, wer das Recht dazu hat", async () => {
    const recht = "insert into public.role_permissions (role, permission, granted) values ('mitglied', $1, true)";
    await expect(als(HELFER, recht, ["audit.view"])).rejects.toThrow("row-level security");
    await als(VORSTAND, recht, ["audit.view"]);
    expect(await als(VORSTAND, "delete from public.role_permissions where role = 'mitglied' and permission = 'audit.view' returning role")).toHaveLength(1);
  });

  it("die Rechte anderer sieht nur die Verwaltung", async () => {
    const rechte = async (wer: string, wen: string) =>
      (await als<{ r: string[] }>(wer, "select public.get_user_permissions($1) as r", [wen]))[0].r;
    expect(await rechte(MITGLIED, VORSTAND)).toEqual([]);
    expect(await rechte(VORSTAND, VORSTAND)).toContain("roles.manage");
    expect(await rechte(MITGLIED, MITGLIED)).toContain("forum.use");
    expect(await rechte(VORSTAND, HELFER)).toContain("events.moderate");
  });
});

describe("Darstellungen", () => {
  const anlegen = "insert into public.member_personas (user_id, period, portrayal, is_public) values ($1, '1815', 'Probe', $2) returning id";

  it("stellt ein Mitglied nicht selbst auf die öffentliche Seite", async () => {
    await expect(als(MITGLIED, anlegen, [MITGLIED, true])).rejects.toThrow("Keine Berechtigung");
    const [{ id }] = await als<{ id: string }>(MITGLIED, anlegen, [MITGLIED, false]);
    await als(MITGLIED, "update public.member_personas set portrayal = 'Anders' where id = $1", [id]);
    await expect(als(MITGLIED, "update public.member_personas set is_public = true where id = $1", [id])).rejects.toThrow("Keine Berechtigung");
    await expect(als(MITGLIED, "update public.member_personas set public_images = '{a.jpg}' where id = $1", [id])).rejects.toThrow("Keine Berechtigung");

    await als(VORSTAND, "select public.set_persona_public($1, true, '{}')", [id]);
    expect(await als(null, "select portrayal from public.get_public_personas() where portrayal = 'Anders'")).toHaveLength(1);
  });
});

describe("Anmeldungen", () => {
  let formular: string;
  beforeAll(async () => {
    const termin = await eine("insert into public.events (title, start_date, created_by) values ('Lager', now(), $1) returning id", [VORSTAND]);
    formular = await eine(
      `insert into public.event_forms (event_id, title, created_by, is_open, public_token, settings) values
         ($1, 'Anmeldung', $2, true, 'probe-rechte',
          '{"group_link":"https://example.org/geheim","kitchen_lead":"x","closes_at":"2030-01-01T00:00:00Z"}') returning id`, [termin, VORSTAND]);
  });

  it("der öffentliche Link verrät nur den Anmeldezeitraum", async () => {
    const [{ f }] = await als<{ f: { form: { settings: object }; fields: unknown[] } }>(null, "select public.get_form_by_token('probe-rechte') as f");
    expect(f.form.settings).toEqual({ closes_at: "2030-01-01T00:00:00Z" });
    expect(f.fields).toEqual([]);
    expect(await als(null, "select public.get_form_by_token('gibt-es-nicht') as f")).toEqual([{ f: null }]);

    const [{ schluessel }] = await als<{ schluessel: string }>(null, "select public.submit_form_response('probe-rechte', 'Gast', 'gast@example.org', '[]') as schluessel");
    const [{ r }] = await als<{ r: { form: { settings: object }; response: { respondent_name: string }; answers: unknown[] } }>(
      null, "select public.get_response_by_edit_token($1) as r", [schluessel]);
    expect(r.form.settings).toEqual({ closes_at: "2030-01-01T00:00:00Z" });
    expect(r.response.respondent_name).toBe("Gast");
    expect(r.answers).toEqual([]);
  });

  it("wer Termine verwaltet, liest und ordnet sie zu, ein anderes Mitglied nicht", async () => {
    const lesen = (wer: string) => als<{ id: string }>(wer, "select id from public.event_form_responses where form_id = $1", [formular]);
    const [antwort] = await lesen(HELFER);
    expect(antwort).toBeDefined();
    expect(await lesen(MITGLIED)).toHaveLength(0);
    const zuordnen = "select public.assign_response_to_member($1, $2)";
    await expect(als(MITGLIED, zuordnen, [antwort.id, MITGLIED])).rejects.toThrow("Keine Berechtigung");
    await als(HELFER, zuordnen, [antwort.id, MITGLIED]);
    expect(await lesen(MITGLIED)).toHaveLength(1);
  });
});

describe("Dateien und Ordner", () => {
  it("Dokumente lädt hoch und löscht, wer sie verwaltet", async () => {
    const hochladen = "insert into storage.objects (bucket_id, name) values ('documents', $1)";
    await expect(als(MITGLIED, hochladen, ["a.pdf"])).rejects.toThrow("row-level security");
    await als(HELFER, hochladen, ["b.pdf"]);
    await als(MITGLIED, "delete from storage.objects where name = 'b.pdf'");
    expect((await db.query("select 1 from storage.objects where name = 'b.pdf'")).rows).toHaveLength(1);
  });

  it("fremde Quellenordner löscht, wer Quellen pflegt", async () => {
    const ordner = await eine("insert into public.source_folders (name, epoch, created_by) values ('Probe', '1815', $1) returning id", [VORSTAND]);
    const loeschen = "delete from public.source_folders where id = $1";
    await als(MITGLIED, loeschen, [ordner]);
    expect((await db.query("select 1 from public.source_folders where id = $1", [ordner])).rows).toHaveLength(1);
    await als(HELFER, loeschen, [ordner]);
    expect((await db.query("select 1 from public.source_folders where id = $1", [ordner])).rows).toHaveLength(0);
  });
});

describe("Eigene Felder", () => {
  it.each([
    ["application_fields", false], ["profile_fields", false], ["event_form_fields", true],
  ])("%s speichert der Vorstand in einem Zug, ein Mitglied gar nicht", async (tabelle, amFormular) => {
    const zusatz = amFormular
      ? { form_id: await eine("insert into public.event_forms (event_id, title, created_by) select id, 'Felder', $1 from public.events limit 1 returning id", [VORSTAND]) }
      : {};
    const zeile = (label: string) => ({ ...zusatz, id: "de7a1200-0000-4000-8000-0000000000f1", type: "text", label, sort_order: 10, required: false });
    const spalten = Object.keys(zeile(""));
    // So schreibt PostgREST ein Upsert: Beim Konflikt wird jede Spalte gesetzt, auch die Kennung.
    const speichern = `insert into public.${tabelle} (${spalten}) values (${spalten.map((_, i) => `$${i + 1}`)})
      on conflict (id) do update set ${spalten.map((s) => `${s} = excluded.${s}`)} returning label`;

    await als(VORSTAND, speichern, Object.values(zeile("Größe")));
    expect(await als(VORSTAND, speichern, Object.values(zeile("Schuhgröße")))).toEqual([{ label: "Schuhgröße" }]);
    await expect(als(MITGLIED, speichern, Object.values(zeile("Fremd")))).rejects.toThrow(/row-level security/);
  });
});

describe("Schnelle Regeln", () => {
  it("keine Regel fragt je Zeile neu, wer angemeldet ist", async () => {
    const { rows } = await db.query<{ regel: string }>(`
      select tablename || ': ' || policyname as regel from pg_policies
      where schemaname in ('public', 'storage')
        and regexp_replace(coalesce(qual, '') || coalesce(with_check, ''),
              'SELECT (auth\\.uid|[a-z_.]+)\\((auth\\.uid\\(\\)(, ''[a-z_.]+''::text)?)?\\)', '', 'g')
            -- Bleibt das Konto übrig oder das einzige Argument, liefe die Funktion je Zeile.
            ~ 'auth\\.uid\\(\\)|[a-z_]+\\(\\(\\s+AS uid\\)(, ''[a-z_.]+''::text)?\\)'`);
    expect(rows.map((r) => r.regel)).toEqual([]);
  });

  it("jede Tabelle hat einen Primärschlüssel", async () => {
    const { rows } = await db.query<{ t: string }>(`
      select c.relname as t from pg_class c
      where c.relnamespace = 'public'::regnamespace and c.relkind = 'r'
        and not exists (select 1 from pg_index i where i.indrelid = c.oid and i.indisprimary)`);
    expect(rows).toEqual([]);
  });
});
