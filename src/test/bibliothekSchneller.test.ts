// @vitest-environment node
import { beforeAll, describe, expect, it } from "vitest";
import type { PGlite } from "@electric-sql/pglite";
import { abfragenAls, installation, kontoAnlegen } from "./hilfe/buehne";

/**
 * Was die Bibliothek schnell macht, darf nichts Veraltetes zeigen: der
 * vorbereitete Suchtext und das Kennzeichen, an dem der Browser erkennt, ob
 * seine gemerkten Listen noch gelten.
 */

const MITGLIED = "5c4e11e0-0000-4000-8000-000000000001";
const OHNE_RECHT = "5c4e11e0-0000-4000-8000-000000000002";

let db: PGlite;
const zeilen = async <T>(sql: string, werte: unknown[] = []) => (await db.query<T>(sql, werte)).rows;
const suche = async (q: string) =>
  (await zeilen<{ id: string }>("select id from public.library_search($1)", [q])).map((z) => z.id);
const suchtexte = () => zeilen("select kind, id, doc::text, title_fold, keywords_fold, text_fold from public.library_search_docs order by 1, 2");

/** Baut den Suchtext neu auf und erwartet dasselbe, was die Auslöser hinterlassen haben. */
const istAktuell = async () => {
  const gepflegt = await suchtexte();
  await db.exec("delete from public.library_search_docs; select public.library_index(k) from unnest(array['topic', 'card', 'source', 'plate']) k;");
  expect(gepflegt).toEqual(await suchtexte());
};

beforeAll(async () => {
  db = await installation();
  await kontoAnlegen(db, MITGLIED, "mitglied");
  await kontoAnlegen(db, OHNE_RECHT, "officiatus_1");
  await db.exec(`
    insert into public.role_permissions (role, permission, granted) values
      ('mitglied', 'library.read', true), ('officiatus_1', 'library.read', false), ('officiatus_1', 'library.manage', false)
    on conflict (role, permission) do update set granted = excluded.granted;
    insert into public.library_presentations (id, title, as_of) values ('TST', 'Probe', '2026-12-01');
    insert into public.library_sources (id, title, rights_status) values ('buch', 'Handbuch der Sattlerei', 'free');
    insert into public.library_plates (id, presentation_id, title, rights_status, as_of) values ('TST-T1', 'TST', 'Mann mit Tornister', 'free', '2026-12-01');
    insert into public.library_topics (id, presentation_id, title, chapter, keywords, as_of, body) values
      ('TST-schuhe', 'TST', 'Schuhe', 8, '{Knobelbecher}', '2026-12-01', 'Aus Rindsleder genäht.');
    insert into public.library_cards (id, presentation_id, area, statement, grade, status, as_of) values
      ('TST-0001', 'TST', 1, 'Die Sohle war genagelt.', 'Q', 'checked', '2026-12-01'),
      ('TST-0002', 'TST', 1, 'Der Riemen war schwarz.', 'Q', 'checked', '2026-12-01');
    insert into public.library_findings (card_id, position, source_id, plate_id, quote) values
      ('TST-0001', 1, 'buch', null, 'mit fünfunddreissig Nägeln'),
      ('TST-0002', 1, null, 'TST-T1', null);
  `);
}, 240_000);

describe("Der vorbereitete Suchtext", () => {
  it("folgt neuen Einträgen und Fundstellen", async () => {
    expect(await suche("Knobelbecher")).toEqual(["TST-schuhe"]);
    expect(await suche("fünfunddreissig")).toEqual(["TST-0001"]);
    expect(await suche("Tornister")).toEqual(["TST-T1", "TST-0002"]);
    await istAktuell();
  });

  it("folgt geänderten Titeln bis in die Karten, die sie zitieren", async () => {
    await db.exec(`
      update public.library_sources set title = 'Handbuch der Schusterei' where id = 'buch';
      update public.library_plates set title = 'Mann mit Brotbeutel' where id = 'TST-T1';
      update public.library_topics set body = 'Aus Ziegenleder genäht.' where id = 'TST-schuhe';
    `);
    expect(await suche("Sattlerei")).toEqual([]);
    expect((await suche("Schusterei")).sort()).toEqual(["TST-0001", "buch"]);
    expect(await suche("Brotbeutel")).toContain("TST-0002");
    expect(await suche("Rindsleder")).toEqual([]);
    expect(await suche("Ziegenleder")).toEqual(["TST-schuhe"]);
    await istAktuell();
  });

  it("vergisst, was gelöscht ist", async () => {
    await db.exec(`
      delete from public.library_findings where card_id = 'TST-0001';
      delete from public.library_cards where id = 'TST-0002';
      delete from public.library_topics where id = 'TST-schuhe';
    `);
    expect(await suche("fünfunddreissig")).toEqual([]);
    expect(await suche("Riemen")).toEqual([]);
    expect(await suche("Ziegenleder")).toEqual([]);
    await istAktuell();
  });

  it("ist nur zu lesen, und nur mit dem Recht für die Bibliothek", async () => {
    const lies = (wer: string | null) => abfragenAls<{ id: string }>(db, wer, "select id from public.library_search_docs");
    expect((await lies(MITGLIED)).length).toBeGreaterThan(0);
    expect(await lies(OHNE_RECHT)).toEqual([]);
    await expect(lies(null)).rejects.toThrow(/permission denied/);
    await expect(abfragenAls(db, MITGLIED, "delete from public.library_search_docs")).rejects.toThrow(/permission denied/);
    await expect(abfragenAls(db, MITGLIED, "select public.library_index('card')")).rejects.toThrow(/permission denied/);
  });
});

describe("Der Stand der Bibliothek", () => {
  const stand = async (wer: string | null = MITGLIED) =>
    (await abfragenAls<{ v: Record<string, string> }>(db, wer, "select public.library_version() as v"))[0].v;
  const geaendert = (a: Record<string, string>, b: Record<string, string>) => Object.keys(a).filter((k) => a[k] !== b[k]);

  it("bleibt gleich, solange sich nichts ändert", async () => {
    expect(await stand()).toEqual(await stand());
  });

  it.each([
    ["eine neue Karte", "cards", "insert into public.library_cards (id, presentation_id, area, statement, grade, status, as_of) values ('TST-0009', 'TST', 1, 'Neu.', 'Q', 'checked', '2026-12-01')"],
    ["eine neue Fundstelle", "references", "insert into public.library_findings (card_id, position, source_id) values ('TST-0009', 1, 'buch')"],
    ["eine geänderte Fundstelle", "references", "update public.library_findings set page = '7' where card_id = 'TST-0009'"],
    ["ein neues Bild", "images", "insert into public.library_images (path, item_id) values ('buch/s1.jpg', 'i1')"],
    ["ein gelöschtes Bild", "images", "delete from public.library_images where path = 'buch/s1.jpg'"],
    ["ein geänderter Band", "presentations", "update public.library_presentations set body = 'x' where id = 'TST'"],
    ["eine neue Spalte", "topics", "alter table public.library_topics add column probe text"],
  ])("ändert sich durch %s, und zwar nur bei „%s“", async (_was, liste, sql) => {
    const vorher = await stand();
    await db.exec(sql);
    expect(geaendert(vorher, await stand())).toEqual([liste]);
  });

  it("ändert sich auch durch mehrere Änderungen in einem Vorgang nur bei deren Listen", async () => {
    const vorher = await stand();
    await db.exec(`begin;
      update public.library_cards set body = 'a';
      update public.library_sources set body = 'a';
      update public.library_cards set body = 'b';
      commit;`);
    expect(geaendert(vorher, await stand()).sort()).toEqual(["cards", "sources"]);
  });

  it("bleibt gleich, wenn eine Änderung verworfen wird", async () => {
    const vorher = await stand();
    await db.exec("begin; update public.library_cards set body = 'c'; rollback;");
    expect(await stand()).toEqual(vorher);
  });

  it("lässt sich von Mitgliedern nicht ändern", async () => {
    await expect(abfragenAls(db, MITGLIED, "update public.library_list_versions set version = 'x'")).rejects.toThrow(/permission denied/);
  });

  it("verrät ohne Leserecht nichts und ist für Fremde gesperrt", async () => {
    const vorher = await stand(OHNE_RECHT);
    await db.exec("update public.library_presentations set body = 'y' where id = 'TST'");
    expect(vorher).toEqual({});
    expect(await stand(OHNE_RECHT)).toEqual({});
    await expect(stand(null)).rejects.toThrow(/permission denied/);
  });
});
