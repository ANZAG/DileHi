// @vitest-environment node
import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { PGlite } from "@electric-sql/pglite";
import { abfragenAls, installation, kontoAnlegen } from "./hilfe/buehne";

/**
 * Versammlungen in der Datenbank: wer eröffnet, wer das Protokoll schreibt, was
 * andere davon sehen – und wann ein Mitglied die eigene Stimme weitergeben darf.
 */

const konto = (n: number) => `e1e1e1e1-0000-4000-8000-00000000000${n}`;
const LEITUNG = konto(1);
const ANNA = konto(2);
const BERT = konto(3);
const MITGLIEDER = [LEITUNG, ANNA, BERT, konto(4), konto(5), konto(6)];

let db: PGlite;
let termin: string;
let thema: string;

const zeilen = async <T>(sql: string, werte: unknown[] = []) => (await db.query<T>(sql, werte)).rows;
const als = (wer: string, sql: string, werte: unknown[] = []) => abfragenAls<Record<string, unknown>>(db, wer, sql, werte);
const stimmrecht = async (wer: string) =>
  (await zeilen<{ vote_count: number; represented_by: string | null }>(
    "select vote_count, represented_by from public.group_members where group_id = $1 and user_id = $2", [thema, wer]))[0];

beforeAll(async () => {
  db = await installation();
  await db.query("insert into public.role_catalog (key, label, sort_order) values ('schlicht_test', 'Mitglied', 98) on conflict (key) do nothing");
  const [{ key }] = await zeilen<{ key: string }>("select key from public.role_catalog where is_leadership order by sort_order limit 1");
  for (const id of MITGLIEDER) await kontoAnlegen(db, id, id === LEITUNG ? key : "schlicht_test", `Probe ${id.slice(-1)}`);
}, 240_000);

beforeEach(async () => {
  [{ id: termin }] = await zeilen<{ id: string }>(
    "insert into public.events (title, start_date, created_by) values ('Mitgliederversammlung', now(), $1) returning id", [LEITUNG]);
  [{ id: thema }] = await zeilen<{ id: string }>(
    "insert into public.election_groups (title, created_by, event_id) values ('Mitgliederversammlung', $1, $2) returning id", [LEITUNG, termin]);
  for (const id of MITGLIEDER) await db.query("insert into public.group_members (group_id, user_id) values ($1, $2)", [thema, id]);
});

const eroeffne = () => als(LEITUNG, "select public.assembly_open($1)", [termin]);

describe("Verlauf einer Versammlung", () => {
  it("eröffnet und schließt nur der Vorstand", async () => {
    await expect(als(ANNA, "select public.assembly_open($1)", [termin])).rejects.toThrow("Vorstand");
    await eroeffne();
    await expect(als(ANNA, "select public.assembly_set_closed($1, true)", [termin])).rejects.toThrow("Vorstand");
    await als(LEITUNG, "select public.assembly_set_closed($1, true)", [termin]);
    const [{ zu }] = await zeilen<{ zu: boolean }>("select closed_at is not null as zu from public.assemblies where event_id = $1", [termin]);
    expect(zu).toBe(true);
  });

  it("schließt nicht, solange eine Abstimmung läuft", async () => {
    await eroeffne();
    await db.query("insert into public.elections (title, status, group_id, created_by) values ('Wahl', 'active', $1, $2)", [thema, LEITUNG]);
    await expect(als(LEITUNG, "select public.assembly_set_closed($1, true)", [termin])).rejects.toThrow("läuft noch");
  });

  it("zeigt das Protokoll anderen erst mit der Unterschrift", async () => {
    await eroeffne();
    await als(LEITUNG, "select public.assembly_set_minute_taker($1, $2)", [termin, ANNA]);
    expect(await zeilen("select 1 from public.notifications where user_id = $1 and entity_id = $2", [ANNA, termin])).toHaveLength(1);

    await als(ANNA, "insert into public.assembly_notes (event_id, item, body) values ($1, 'Begrüßung', '<p>Hallo</p>')", [termin]);
    expect(await als(ANNA, "select * from public.assembly_notes where event_id = $1", [termin])).toHaveLength(1);
    expect(await als(BERT, "select * from public.assembly_notes where event_id = $1", [termin])).toHaveLength(0);
    await expect(als(BERT, "insert into public.assembly_notes (event_id, item, body) values ($1, 'x', 'x')", [termin])).rejects.toThrow();

    const unterschrift = ["select public.assembly_sign($1, $2)", [termin, JSON.stringify({ items: [] })]] as const;
    await expect(als(ANNA, unterschrift[0], [...unterschrift[1]])).rejects.toThrow("nach dem Ende");
    await als(LEITUNG, "select public.assembly_set_closed($1, true)", [termin]);
    await expect(als(BERT, unterschrift[0], [...unterschrift[1]])).rejects.toThrow("wer das Protokoll schreibt");
    await als(ANNA, unterschrift[0], [...unterschrift[1]]);
    const [gelesen] = await als(BERT, "select signed_name, record from public.assemblies where event_id = $1", [termin]);
    expect(gelesen).toEqual({ signed_name: "Probe 2", record: { items: [] } });

    await expect(als(LEITUNG, "select public.assembly_set_closed($1, false)", [termin])).rejects.toThrow("unterschrieben");
    await expect(db.query("delete from public.events where id = $1", [termin])).rejects.toThrow("Protokoll");
  });

  it("lässt sich an den Funktionen vorbei nicht ändern", async () => {
    await eroeffne();
    await expect(als(LEITUNG, "update public.assemblies set minute_taker = $2 where event_id = $1", [termin, LEITUNG])).rejects.toThrow();
  });

  it("geht mit dem Termin, solange nichts aufgeschrieben ist", async () => {
    await eroeffne();
    await db.query("delete from public.events where id = $1", [termin]);
    expect(await zeilen("select 1 from public.assemblies where event_id = $1", [termin])).toHaveLength(0);
  });
});

describe("Die eigene Stimme weitergeben", () => {
  const gib = (wer: string, an: string | null) => als(wer, "select public.transfer_own_vote($1, $2)", [thema, an]);

  it("wandert zum Vertreter und kommt zurück", async () => {
    await gib(ANNA, BERT);
    expect(await stimmrecht(ANNA)).toEqual({ vote_count: 0, represented_by: BERT });
    expect((await stimmrecht(BERT)).vote_count).toBe(2);
    await gib(ANNA, konto(4));
    expect((await stimmrecht(BERT)).vote_count).toBe(1);
    expect((await stimmrecht(konto(4))).vote_count).toBe(2);
    await gib(ANNA, null);
    expect(await stimmrecht(ANNA)).toEqual({ vote_count: 1, represented_by: null });
    expect((await stimmrecht(konto(4))).vote_count).toBe(1);
  });

  it("höchstens drei fremde Stimmen, und keine Ketten", async () => {
    for (const n of [1, 2, 4]) await gib(konto(n), BERT);
    await expect(gib(konto(5), BERT)).rejects.toThrow("keine weitere Stimme");
    await expect(gib(BERT, konto(5))).rejects.toThrow("schon für andere");
    await expect(gib(konto(5), ANNA)).rejects.toThrow("nicht übernehmen");
    await expect(gib(konto(5), konto(5))).rejects.toThrow("nicht übernehmen");
  });

  it("nur vor dem Beginn", async () => {
    await eroeffne();
    await expect(gib(ANNA, BERT)).rejects.toThrow("hat begonnen");
  });

  it("nicht mehr, sobald eine Abstimmung läuft oder gelaufen ist, auch ohne eröffnete Versammlung", async () => {
    const [{ id }] = await zeilen<{ id: string }>("insert into public.elections (title, group_id, created_by) values ('Kasse', $1, $2) returning id", [thema, LEITUNG]);
    await gib(ANNA, BERT);
    for (const stand of ["active", "closed"]) {
      await db.query("update public.elections set status = $2 where id = $1", [id, stand]);
      await expect(gib(ANNA, null)).rejects.toThrow("schon begonnen");
      await expect(gib(konto(4), BERT)).rejects.toThrow("schon begonnen");
    }
    expect((await stimmrecht(BERT)).vote_count).toBe(2);
  });
});

describe("Mitgliedsantrag zur Debatte", () => {
  const antrag = async () => (await zeilen<{ id: string }>(
    "insert into public.membership_applications (first_name, last_name, email) values ('Probe', 'Person <b>', 'probe@example.org') returning id"))[0].id;

  it("legt Gespräch und Abstimmung an und endet nach sieben Tagen", async () => {
    const id = await antrag();
    await expect(als(ANNA, "select public.open_application_debate($1, 'x')", [id])).rejects.toThrow("Mitglieder und Abstimmungen");
    await als(LEITUNG, "select public.open_application_debate($1, $2)", [id, "Näht <gern>"]);
    await expect(als(LEITUNG, "select public.open_application_debate($1, '')", [id])).rejects.toThrow("schon zur Debatte");

    const [a] = await zeilen<{ election_id: string; thread_id: string }>("select election_id, thread_id from public.membership_applications where id = $1", [id]);
    const [{ body }] = await zeilen<{ body: string }>("select body from public.forum_posts where thread_id = $1", [a.thread_id]);
    expect(body).toContain("Näht &lt;gern&gt;");
    const kandidaten = await zeilen<{ id: string; name: string }>("select id, name from public.candidates where election_id = $1 order by created_at", [a.election_id]);
    expect(kandidaten.map((k) => k.name)).toEqual(["Ja", "Nein", "Enthaltung"]);
    expect(await zeilen("select 1 from public.notifications where entity_id = $1", [a.election_id])).toHaveLength(MITGLIEDER.length - 1);

    const stimme = (wer: string) => als(wer, "select public.cast_votes($1, $2, $3)",
      [a.election_id, wer, JSON.stringify([{ candidate_id: kandidaten[0].id, count: 1 }])]);
    await stimme(ANNA);
    await db.query("update public.elections set ends_at = now() - interval '1 minute' where id = $1", [a.election_id]);
    await expect(stimme(BERT)).rejects.toThrow("nicht möglich");

    await als(LEITUNG, "select public.close_application_debate($1)", [id]);
    const [stand] = await zeilen("select e.status, g.status as thema from public.elections e join public.election_groups g on g.id = e.group_id where e.id = $1", [a.election_id]);
    expect(stand).toEqual({ status: "closed", thema: "closed" });
  });
});
