// @vitest-environment node
import { beforeAll, describe, expect, it } from "vitest";
import type { PGlite } from "@electric-sql/pglite";
import { abfragenAls, installation, kontoAnlegen } from "./hilfe/buehne";

/** Der Weg eines Antrags durch die Bücherwerkstatt, und wer dabei was sehen und tun darf. */

const konto = (n: number) => `b0c4e000-0000-4000-8000-00000000000${n}`;
const [FREIGABE, WINKLER, ALBERS, FREMD] = [1, 2, 3, 4].map(konto);

let db: PGlite;
let link = "";
const als = <T>(wer: string | null, sql: string, werte?: unknown[]) => abfragenAls<T>(db, wer, sql, werte);

/** Wie `als`, aber mit dem Schlüssel einer verbundenen Anwendung. */
async function ueberClaude<T>(wer: string, sql: string, werte?: unknown[]) {
  await db.query("select set_config('request.jwt.claims', $1, false)", [JSON.stringify({ client_id: "claude" })]);
  try { return await als<T>(wer, sql, werte); } finally { await db.query("select set_config('request.jwt.claims', '', false)"); }
}

const beantrage = async (wer: string, titel: string, art = "book") => {
  const [{ id }] = await als<{ id: string }>(wer, "insert into public.library_requests (kind) values ($1) returning id", [art]);
  await als(wer, "update public.library_requests set title = $2 where id = $1", [id, titel]);
  await geh(wer, id, "requested");
  return id;
};
const geh = (wer: string, id: string, stand: string, notiz: string | null = null, leser: string | null = null) =>
  als(wer, "select public.library_request_move($1, $2, $3, $4)", [id, stand, notiz, leser]);
const claude = (sql: string, werte: unknown[]) => ueberClaude(FREIGABE, sql, werte);
const stand = async (id: string) => (await db.query<{ status: string }>("select status from public.library_requests where id = $1", [id])).rows[0]?.status;
const baende = async (wer: string) => (await als<{ id: string }>(wer, "select id from public.library_presentations order by id")).map((b) => b.id);
const glocke = async (wer: string) => (await als<{ title: string }>(wer, "select title from public.notifications where entity_type = 'library_request' order by created_at, title")).map((n) => n.title);
const gast = async (teil: string, filter: string | null = null) =>
  (await als<{ d: { id?: string }[] }>(null, "select public.library_share_read($1, $2, $3) as d", [link, teil, filter]))[0].d;
const passt = (wer: string, id: string, kapitel: number) => als(wer, "select public.library_request_pass($1, $2::smallint, true)", [id, kapitel]);
const merke = async (wer: string, id: string, kapitel: number, text: string) =>
  (await als<{ id: string }>(wer, "insert into public.library_request_notes (request_id, chapter, body) values ($1, $2, $3) returning id", [id, kapitel, text]))[0].id;

beforeAll(async () => {
  db = await installation();
  await kontoAnlegen(db, FREIGABE, "websiteadmin", "Freigabe");
  for (const [k, name] of [[WINKLER, "Winkler"], [ALBERS, "Albers"], [FREMD, "Fremd"]]) await kontoAnlegen(db, k, "mitglied", name);
  await db.exec(`
    insert into public.role_permissions (role, permission, granted) values
      ('websiteadmin', 'library.read', true), ('websiteadmin', 'library.manage', false), ('mitglied', 'library.read', true), ('mitglied', 'library.manage', false)
    on conflict (role, permission) do update set granted = excluded.granted;
    update public.app_modules set enabled = true where key = 'library';
    insert into public.library_presentations (id, title, as_of) values ('AAA', 'Lederband fertig', '2026-12-01');
  `);
  link = (await db.query<{ token: string }>("insert into public.library_shares (presentation_id) values (null) returning token")).rows[0].token;
}, 240_000);

describe("Antrag", () => {
  let id = "";
  it("ein Entwurf gehört nur dem, der ihn schreibt", async () => {
    [{ id }] = await als<{ id: string }>(WINKLER, "insert into public.library_requests (kind) values ('book') returning id");
    for (const wer of [FREIGABE, FREMD]) {
      expect(await als(wer, "select id from public.library_requests where id = $1", [id])).toEqual([]);
      expect(await als(wer, "select id from public.library_request_list() where id = $1", [id])).toEqual([]);
    }
    await expect(geh(WINKLER, id, "requested")).rejects.toThrow("worum es gehen soll");
  });

  it("den Stand setzt niemand von Hand, auch nicht beim Anlegen", async () => {
    await expect(als(WINKLER, "update public.library_requests set status = 'published' where id = $1", [id])).rejects.toThrow("permission denied");
    await expect(als(WINKLER, "insert into public.library_requests (kind, status) values ('book', 'waiting')")).rejects.toThrow("permission denied");
    await expect(als(WINKLER, "insert into public.library_requests (kind, requested_by) values ('book', $1)", [ALBERS])).rejects.toThrow("permission denied");
  });

  it("nach dem Abschicken sehen ihn alle in der Liste, den Inhalt nur die Beteiligten", async () => {
    await als(WINKLER, "update public.library_requests set title = 'Leder', question = 'Privates' where id = $1", [id]);
    await geh(WINKLER, id, "requested");
    expect(await als(FREMD, "select title, requester_name, involved from public.library_request_list() where id = $1", [id]))
      .toEqual([{ title: "Leder", requester_name: "Winkler", involved: false }]);
    expect(await als(FREMD, "select question from public.library_requests where id = $1", [id])).toEqual([]);
    expect(await als(FREIGABE, "select question from public.library_requests where id = $1", [id])).toEqual([{ question: "Privates" }]);
    expect(await glocke(FREIGABE)).toEqual(["Winkler beantragt ein Buch"]);
    await als(FREMD, "update public.library_requests set title = 'Meins' where id = $1", [id]);
    await als(FREMD, "delete from public.library_requests where id = $1", [id]);
    expect(await als(WINKLER, "select title from public.library_requests where id = $1", [id])).toEqual([{ title: "Leder" }]);
  });

  it("entscheiden kann nur, wer das Recht hat, und nie Claude", async () => {
    await expect(geh(WINKLER, id, "waiting")).rejects.toThrow("darfst du");
    await expect(geh(FREMD, id, "waiting")).rejects.toThrow("gibt es nicht");
    await expect(claude("select public.library_request_move($1, 'waiting')", [id])).rejects.toThrow("entscheidet ein Mensch");
    await expect(geh(FREIGABE, id, "declined")).rejects.toThrow("warum");
    await geh(FREIGABE, id, "declined", "Gibt es schon.");
    expect(await glocke(WINKLER)).toEqual(["Dein Antrag ist nicht angenommen"]);
    expect(await als(FREMD, "select id from public.library_request_list() where id = $1", [id])).toEqual([]);
  });

  it("zurückziehen geht, bis er freigegeben ist", async () => {
    const weg = await beantrage(WINKLER, "Kurz");
    expect(await als(WINKLER, "delete from public.library_requests where id = $1 returning title", [weg])).toHaveLength(1);
    expect(await als(WINKLER, "delete from public.library_requests where id = $1 returning title", [id])).toEqual([]);
  });
});

describe("Dateien", () => {
  it("sieht nur, wer den Antrag stellt oder freigibt", async () => {
    const id = await beantrage(WINKLER, "Mit Bild");
    const pfad = `${WINKLER}/${id}/1_bild.jpg`;
    await als(WINKLER, "insert into storage.objects (bucket_id, name) values ('library-requests', $1)", [pfad]);
    await als(WINKLER, "insert into public.library_request_files (request_id, path, name, size) values ($1, $2, 'bild.jpg', 10)", [id, pfad]);
    const sieht = async (wer: string) => (await als(wer, "select name from storage.objects where bucket_id = 'library-requests' and name = $1", [pfad])).length;
    expect(await Promise.resolve(sieht(WINKLER))).toBe(1);
    expect(await sieht(FREIGABE)).toBe(1);
    expect(await sieht(FREMD)).toBe(0);
    await expect(als(FREMD, "insert into storage.objects (bucket_id, name) values ('library-requests', $1)", [`${WINKLER}/x/y`])).rejects.toThrow("row-level security");
    await expect(als(FREMD, "insert into public.library_request_files (request_id, path, name, size) values ($1, $2, 'x', 1)", [id, `${FREMD}/${id}/x`])).rejects.toThrow("row-level security");
    // Sonst ließe sich über einen erfundenen Eintrag jede fremde Datei freischalten.
    await expect(als(WINKLER, "insert into public.library_request_files (request_id, path, name, size) values ($1, $2, 'x', 1)", [id, `${FREMD}/${id}/x`])).rejects.toThrow("row-level security");
    await als(WINKLER, "delete from public.library_requests where id = $1", [id]);
  });
});

describe("vom Ja bis ins Regal", () => {
  let id = "";

  it("Claude arbeitet nur an freigegebenen Anträgen, an einem Buch auf einmal", async () => {
    id = await beantrage(WINKLER, "Lederhandwerk");
    const zweites = await beantrage(FREMD, "Feldküche");
    await claude("select public.library_request_assess($1, 'Gut machbar.')", [id]);
    await expect(claude("select public.library_request_link($1, 'LED')", [id])).rejects.toThrow("geht im Stand");
    await expect(claude("select public.library_request_work($1, true)", [id])).rejects.toThrow("geht im Stand");
    await geh(FREIGABE, id, "waiting");
    await geh(FREIGABE, zweites, "waiting");
    await claude("select public.library_request_move($1, 'building')", [id]);
    await expect(claude("select public.library_request_move($1, 'building')", [zweites])).rejects.toThrow("schon ein Buch in Arbeit");
    await expect(als(WINKLER, "select public.library_request_assess($1, 'x')", [id])).rejects.toThrow("Recht");
  });

  it("ein Band, den es schon gibt, lässt sich nicht verstecken", async () => {
    await expect(claude("select public.library_request_link($1, 'AAA')", [id])).rejects.toThrow("steht schon");
  });

  it("vor dem Veröffentlichen sehen ihn nur die Beteiligten, auch Gäste nicht", async () => {
    await claude("select public.library_request_link($1, 'LED')", [id]);
    await claude("select public.library_request_work($1, true)", [id]);
    expect((await db.query<{ da: boolean }>("select worked_at is not null as da from public.library_requests where id = $1", [id])).rows[0].da).toBe(true);
    await expect(claude("select public.library_request_move($1, 'review')", [id])).rejects.toThrow("noch nichts zum Prüfen");
    await db.exec(`
      insert into public.library_presentations (id, title, as_of) values ('LED', 'Lederhandwerk', '2027-01-01');
      insert into public.library_chapters (id, presentation_id, chapter, status, rights_status, body, as_of) values
        ('LED-kapitel-1', 'LED', 1, 'ready', 'internal', 'Gerben.', '2027-01-01'), ('LED-kapitel-2', 'LED', 2, 'ready', 'internal', 'Nähen.', '2027-01-01');
      insert into public.library_cards (id, presentation_id, area, statement, grade, as_of) values ('LED-0001', 'LED', 1, 'Lederband aus Rind', 'Q', '2027-01-01');
      insert into public.library_plates (id, presentation_id, title, file, rights_status, as_of) values ('LED-T1', 'LED', 'Lederband Bild', 'T1.jpg', 'free', '2027-01-01');
      insert into public.library_findings (card_id, plate_id, position) values ('LED-0001', 'LED-T1', 1);
      insert into public.library_topics (id, presentation_id, title, chapter, as_of) values ('LED-gerben', 'LED', 'Lederband gerben', 1, '2027-01-01');
      insert into public.library_images (path, item_id) values ('LED/T1.jpg', 'x');
    `);
    expect(await baende(FREMD)).toEqual(["AAA"]);
    expect(await baende(WINKLER)).toEqual(["AAA", "LED"]);
    for (const tabelle of ["library_cards", "library_plates", "library_findings", "library_topics", "library_chapters", "library_images", "library_search_docs"]) {
      expect(await als(FREMD, `select 1 as da from public.${tabelle}`), tabelle).toEqual([]);
      expect((await als(WINKLER, `select 1 as da from public.${tabelle}`)).length, tabelle).toBeGreaterThan(0);
    }
    const suche = (wer: string) => als<{ id: string }>(wer, "select id from public.library_search('Lederband')");
    expect(await suche(FREMD)).toEqual([]);
    expect((await suche(WINKLER)).length).toBeGreaterThan(0);
    for (const teil of ["cards", "plates", "references", "topics", "chapters", "images"]) expect(await gast(teil), teil).toEqual([]);
    expect((await gast("presentations")).map((b) => b.id)).toEqual(["AAA"]);
    expect(await gast("search", "Lederband")).toEqual([]);
    expect(await gast("card", "LED-0001")).toMatchObject({ karte: null });
    expect(await als(FREMD, "select presentation_id from public.library_request_list() where id = $1", [id])).toEqual([{ presentation_id: null }]);
  });

  it("Rückfragen beantwortet nur, wer den Antrag gestellt hat", async () => {
    await claude("select public.library_request_ask($1, 'Mit Schnittmustern?')", [id]);
    const [{ id: frage }] = await als<{ id: string }>(WINKLER, "select id from public.library_request_questions where request_id = $1", [id]);
    await expect(als(ALBERS, "select public.library_request_answer($1, 'Ja')", [frage])).rejects.toThrow("nicht an dich");
    await als(WINKLER, "select public.library_request_answer($1, 'Ja')", [frage]);
    expect(await als(FREIGABE, "select answer from public.library_request_questions where id = $1", [frage])).toEqual([{ answer: "Ja" }]);
  });

  it("Anmerkungen gehen zurück, und ein angemerktes Kapitel passt erst nach der Antwort", async () => {
    await claude("select public.library_request_move($1, 'review')", [id]);
    await passt(WINKLER, id, 1);
    await passt(WINKLER, id, 2);
    await expect(merke(ALBERS, id, 1, "x")).rejects.toThrow("row-level security");
    const notiz = await merke(WINKLER, id, 2, "Faden war aus Leinen.");
    await expect(passt(WINKLER, id, 2)).rejects.toThrow("offene Anmerkung");
    await expect(geh(WINKLER, id, "second_reading", null, ALBERS)).rejects.toThrow("offenen Anmerkungen");
    await geh(WINKLER, id, "revising");
    await expect(claude("select public.library_request_move($1, 'review')", [id])).rejects.toThrow("ohne Antwort");
    await claude("select public.library_request_reply($1, 'Ist geändert.')", [notiz]);
    await claude("select public.library_request_move($1, 'review')", [id]);
    expect(await als(WINKLER, "select passed from public.library_requests where id = $1", [id])).toEqual([{ passed: [1] }]);
  });

  it("gegenlesen lässt man jemand anderen, und erst wenn alles gelesen ist", async () => {
    await expect(geh(WINKLER, id, "second_reading", null, ALBERS)).rejects.toThrow("nicht alle Kapitel");
    await passt(WINKLER, id, 2);
    for (const leser of [null, WINKLER]) await expect(geh(WINKLER, id, "second_reading", null, leser)).rejects.toThrow("anderes Mitglied");
    await expect(ueberClaude(WINKLER, "select public.library_request_move($1, 'second_reading', null, $2)", [id, ALBERS])).rejects.toThrow("entscheidet ein Mensch");
    expect(await baende(ALBERS)).toEqual(["AAA"]);
    await geh(WINKLER, id, "second_reading", null, ALBERS);
    expect(await baende(ALBERS)).toEqual(["AAA", "LED"]);
    expect(await glocke(ALBERS)).toEqual(["Winkler bittet dich ums Gegenlesen"]);
    await expect(geh(WINKLER, id, "approved")).rejects.toThrow("darfst du");
    await expect(geh(ALBERS, id, "approved")).rejects.toThrow("nicht alle Kapitel");
  });

  it("veröffentlicht der Antragsteller, steht er für alle im Regal, und die Geräte laden neu", async () => {
    await passt(ALBERS, id, 1);
    await passt(ALBERS, id, 2);
    await geh(ALBERS, id, "approved");
    await expect(geh(ALBERS, id, "published")).rejects.toThrow("darfst du");
    await expect(geh(FREIGABE, id, "published")).rejects.toThrow("darfst du");
    const fassung = async () => (await als<{ v: Record<string, string> }>(FREMD, "select public.library_version() as v"))[0].v.presentations;
    const vorher = await fassung();
    await geh(WINKLER, id, "published");
    expect(await fassung()).not.toBe(vorher);
    expect(await stand(id)).toBe("published");
    expect(await baende(FREMD)).toEqual(["AAA", "LED"]);
    expect((await gast("chapters")).length).toBe(2);
    expect((await glocke(WINKLER)).slice(1)).toEqual([
      "Dein Buch ist freigegeben", "Wir haben eine Frage zu deinem Antrag", "Dein Buch ist zum Prüfen da", "Dein Buch ist überarbeitet", "Albers gibt dein Buch frei"]);
  });
});

describe("3D-Objekt", () => {
  it("nimmt zu mehreren Stücken lange Maße an", async () => {
    const id = await beantrage(WINKLER, "Krüge und Löffel", "model");
    const setze = (laenge: number) => db.query("update public.library_requests set measures = repeat('x', $2) where id = $1", [id, laenge]);
    await setze(4000);
    await expect(setze(4001)).rejects.toThrow(/measures/);
  });

  it("prüft und veröffentlicht, wer es sich gewünscht hat; bis dahin fehlt nur diese Tafel", async () => {
    const id = await beantrage(WINKLER, "Trippe", "model");
    await geh(FREIGABE, id, "waiting");
    await claude("select public.library_request_link($1, 'AAA-T9')", [id]);
    await claude("select public.library_request_move($1, 'building')", [id]);
    await db.exec(`insert into public.library_plates (id, presentation_id, title, file, rights_status, as_of) values
      ('AAA-T8', 'AAA', 'Andere', 'T8.jpg', 'free', '2027-01-01'), ('AAA-T9', 'AAA', 'Trippe', 'T9.jpg', 'free', '2027-01-01')`);
    const tafeln = async (wer: string) => (await als<{ id: string }>(wer, "select id from public.library_plates where presentation_id = 'AAA' order by id")).map((t) => t.id);
    expect(await tafeln(FREMD)).toEqual(["AAA-T8"]);
    expect((await gast("plates")).map((t) => t.id)).not.toContain("AAA-T9");
    await db.exec("insert into public.library_images (path, item_id) values ('AAA/T8.jpg', 'a'), ('AAA/T9.jpg', 'b'), ('AAA/T9_m1.glb', 'c'), ('AAA/T90.jpg', 'd')");
    const dateien = async (wer: string) => (await als<{ path: string }>(wer, "select path from public.library_images where path like 'AAA/%' order by path")).map((b) => b.path);
    expect(await dateien(FREMD)).toEqual(["AAA/T8.jpg", "AAA/T90.jpg"]);
    expect(await dateien(WINKLER)).toHaveLength(4);
    const fuerGaeste = async () => (await gast("images") as { path?: string }[]).map((b) => b.path);
    expect(await fuerGaeste()).toContain("AAA/T8.jpg");
    expect(await fuerGaeste()).not.toContain("AAA/T9.jpg");
    await claude("select public.library_request_move($1, 'review')", [id]);
    await geh(WINKLER, id, "revising", "Die Sohle ist zu dick.");
    const [{ id: notiz }] = await als<{ id: string }>(FREIGABE, "select id from public.library_request_notes where request_id = $1", [id]);
    await claude("select public.library_request_reply($1, '')", [notiz]);
    await claude("select public.library_request_move($1, 'review')", [id]);
    await geh(WINKLER, id, "published");
    expect(await tafeln(FREMD)).toEqual(["AAA-T8", "AAA-T9"]);
    expect(await dateien(FREMD)).toHaveLength(4);
    expect(await fuerGaeste()).toContain("AAA/T9.jpg");
  });
});
