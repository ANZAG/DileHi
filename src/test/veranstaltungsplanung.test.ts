// @vitest-environment node
import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { PGlite } from "@electric-sql/pglite";
import { abfragenAls, installation, kontoAnlegen } from "./hilfe/buehne";

/**
 * Planung einer Veranstaltung in der Datenbank: wer was ändert, wer nur mithilft
 * und wer Anmeldungen, Einzahlungen und Auslagen anderer sieht.
 */

const konto = (n: number) => `e2e2e2e2-0000-4000-8000-00000000000${n}`;
const VORSTAND = konto(1);
const ERSTELLER = konto(2);
const LEITUNG = konto(3);
const KUECHE = konto(4);
const ANNA = konto(5);
const BERT = konto(6);

let db: PGlite;
let termin: string;
let formular: string;
const feld: Record<string, string> = {};
let anmeldungAnna: string;

const eine = async (sql: string, werte: unknown[] = []) => (await db.query<{ id: string }>(sql, werte)).rows[0].id;
const als = (wer: string, sql: string, werte: unknown[] = []) => abfragenAls<Record<string, unknown>>(db, wer, sql, werte);
const trageEin = (wer: string, kind: string, id: string, data: object = {}, zustaendig: string | null = null) =>
  als(wer, "insert into public.event_plan_items (event_id, kind, item_id, data, assigned_to) values ($1, $2, $3, $4, $5)", [termin, kind, id, JSON.stringify(data), zustaendig]);
const eintrag = async (kind: string, id: string) =>
  (await db.query<{ assigned_to: string | null; data: Record<string, unknown> }>("select assigned_to, data from public.event_plan_items where event_id = $1 and kind = $2 and item_id = $3", [termin, kind, id])).rows[0];
const hake = (wer: string, kind: string, id: string, was: string, wert: unknown = true) =>
  als(wer, "select public.tick_event_plan_item($1, $2, $3, $4, $5)", [termin, kind, id, was, JSON.stringify(wert)]);
const uebernimm = (wer: string, kind: string, id: string, ja = true) =>
  als(wer, "select public.claim_event_plan_item($1, $2, $3, $4)", [termin, kind, id, ja]);

beforeAll(async () => {
  db = await installation();
  await db.query("insert into public.role_catalog (key, label, sort_order) values ('schlicht_plan', 'Mitglied', 97) on conflict (key) do nothing");
  const { rows } = await db.query<{ key: string }>("select key from public.role_catalog where is_leadership order by sort_order limit 1");
  for (const id of [VORSTAND, ERSTELLER, LEITUNG, KUECHE, ANNA, BERT]) await kontoAnlegen(db, id, id === VORSTAND ? rows[0].key : "schlicht_plan", `Plan ${id.slice(-1)}`);
}, 240_000);

beforeEach(async () => {
  termin = await eine("insert into public.events (title, start_date, created_by) values ('Lager', now() + interval '60 days', $1) returning id", [ERSTELLER]);
  formular = await eine("insert into public.event_forms (event_id, title, created_by, settings) values ($1, 'Anmeldung', $2, $3) returning id", [termin, ERSTELLER, JSON.stringify({ event_lead_id: LEITUNG })]);
  for (const [name, typ, rolle] of [["tage", "attendance_days", "attendance.days"], ["allergie", "textarea", "catering.allergies"], ["auto", "checkbox", "transport.own_car"]]) {
    feld[name] = await eine("insert into public.event_form_fields (form_id, type, label, settings) values ($1, $2, $3, $4) returning id", [formular, typ, name, JSON.stringify({ role: rolle })]);
  }
  anmeldungAnna = await eine("insert into public.event_form_responses (form_id, respondent_name, respondent_email, user_id) values ($1, 'Anna', 'anna@example.org', $2) returning id", [formular, ANNA]);
  for (const [name, wert] of [["tage", { days: ["2027-06-05"] }], ["allergie", "Nüsse"], ["auto", true]] as const) {
    await db.query("insert into public.event_form_answers (response_id, field_id, value) values ($1, $2, $3)", [anmeldungAnna, feld[name], JSON.stringify(wert)]);
  }
  await db.query("insert into public.event_plan_items (event_id, kind, item_id, assigned_to) values ($1, 'owner', 'kueche', $2)", [termin, KUECHE]);
});

describe("Wer die Planung ändert", () => {
  it("Vorstand, Ersteller und Leitung alles", async () => {
    for (const wer of [VORSTAND, ERSTELLER, LEITUNG]) await trageEin(wer, "task", `a-${wer}`, { bereich: "programm", text: "Etwas" });
    await als(LEITUNG, "select public.update_form_settings($1, $2)", [formular, JSON.stringify({ program_items: [] })]);
    await expect(als(ANNA, "select public.update_form_settings($1, '{}')", [formular])).rejects.toThrow("Berechtigung");
  });

  it("niemand macht sich über ein Formular zur Leitung eines fremden Termins", async () => {
    const eigener = await eine("insert into public.events (title, start_date, created_by) values ('Eigenes', now() + interval '60 days', $1) returning id", [ANNA]);
    const [{ id }] = await als(ANNA, "insert into public.event_forms (event_id, title, created_by) values ($1, 'Eigenes', $2) returning id", [eigener, ANNA]);
    await expect(als(ANNA, "update public.event_forms set event_id = $2 where id = $1", [id, termin])).rejects.toThrow("row-level security");
    await db.query("delete from public.events where id = $1", [eigener]);

    // Ein früher zum fremden Termin angelegtes Formular hilft auch nicht.
    const altes = await eine("insert into public.event_forms (event_id, title, created_by) values ($1, 'Altes', $2) returning id", [termin, BERT]);
    await expect(als(BERT, "select public.update_form_settings($1, $2)", [altes, JSON.stringify({ event_lead_id: BERT })])).rejects.toThrow("Berechtigung");
    expect(await als(BERT, "update public.event_forms set settings = $2 where id = $1 returning 1", [altes, JSON.stringify({ event_lead_id: BERT })])).toHaveLength(0);
  });

  it("die Küche nur ihren Bereich", async () => {
    await trageEin(KUECHE, "meal", "m", { tag: "2027-06-05", art: "Abend" });
    await trageEin(KUECHE, "task", "frist-kueche", { fertig: true });
    await trageEin(KUECHE, "owner", "kueche-einkauf", {}, ANNA);
    await trageEin(KUECHE, "figure", "geld", { dazu: 20 });
    for (const [kind, id, data] of [["task", "x", { bereich: "programm" }], ["packing", "p", {}], ["owner", "fahrzeuge", {}], ["figure", "haenger", {}]] as const) {
      await expect(trageEin(KUECHE, kind, id, data)).rejects.toThrow();
    }
    // Die eigene Zuständigkeit gibt die Leitung weiter, nicht die Küche.
    expect(await als(KUECHE, "update public.event_plan_items set assigned_to = $2 where event_id = $1 and item_id = 'kueche' returning 1", [termin, ANNA])).toHaveLength(0);
  });

  it("andere gar nichts, und niemand verschiebt eine fremde Aufgabe in den eigenen Bereich", async () => {
    await expect(trageEin(ANNA, "task", "x", { bereich: "programm" })).rejects.toThrow();
    await trageEin(LEITUNG, "task", "fremd", { bereich: "programm", text: "Etwas" });
    expect(await als(KUECHE, `update public.event_plan_items set data = '{"bereich":"kueche"}' where event_id = $1 and item_id = 'fremd' returning 1`, [termin])).toHaveLength(0);
  });
});

describe("Mithelfen", () => {
  it("übernimmt Freies, hakt es ab und gibt es wieder her", async () => {
    await trageEin(LEITUNG, "task", "a", { bereich: "programm", text: "Plakat" });
    await expect(hake(ANNA, "task", "a", "fertig")).rejects.toThrow("übernommen");
    await uebernimm(ANNA, "task", "a");
    await expect(uebernimm(BERT, "task", "a")).rejects.toThrow("schon jemand");
    await hake(ANNA, "task", "a", "fertig");
    expect(await eintrag("task", "a")).toEqual({ assigned_to: ANNA, data: { bereich: "programm", text: "Plakat", fertig: true } });
    await hake(ANNA, "task", "a", "fertig", false);
    await uebernimm(ANNA, "task", "a", false);
    expect(await eintrag("task", "a")).toEqual({ assigned_to: null, data: { bereich: "programm", text: "Plakat" } });
  });

  it("legt übliche Aufgaben beim Übernehmen an, erfundene nicht", async () => {
    await uebernimm(ANNA, "task", "fest-platz-0");
    expect((await eintrag("task", "fest-platz-0")).assigned_to).toBe(ANNA);
    await expect(uebernimm(ANNA, "task", "erfunden")).rejects.toThrow("nicht mehr");
  });

  it("beim Packen haken alle Angemeldeten ab, aber nur den Haken", async () => {
    await trageEin(LEITUNG, "packing", "p", { was: "Hammer" });
    await hake(ANNA, "packing", "p", "eingepackt");
    await expect(hake(BERT, "packing", "p", "zurueck")).rejects.toThrow("übernommen");
    await expect(hake(ANNA, "packing", "p", "was", true)).rejects.toThrow("abhaken");
  });
});

describe("Was andere sehen", () => {
  const sieht = async (wer: string) => (await als(wer, "select public.event_plan_responses($1) as a", [termin]))[0].a as { respondent_name: string; user_id: string | null; answers: { field_id: string }[] }[];

  it("Mitglieder nur die Tage, die Küche auch das Essen, niemand die E-Mail", async () => {
    const [fremd] = await sieht(BERT);
    expect([fremd.respondent_name, fremd.user_id, fremd.answers.map((a) => a.field_id)]).toEqual(["", null, [feld.tage]]);
    const [kueche] = await sieht(KUECHE);
    expect(kueche.respondent_name).toBe("Anna");
    expect(new Set(kueche.answers.map((a) => a.field_id))).toEqual(new Set([feld.tage, feld.allergie]));
    expect((await sieht(ANNA))[0].answers).toHaveLength(3);
    expect(JSON.stringify(await sieht(KUECHE))).not.toContain("example.org");
    expect(await als(KUECHE, "select 1 from public.event_form_responses where id = $1", [anmeldungAnna])).toHaveLength(0);
    expect(await als(LEITUNG, "select 1 from public.event_form_responses where id = $1", [anmeldungAnna])).toHaveLength(1);
  });

  it("vom Essensgeld nur Summen, Ausgaben und den eigenen Anteil", async () => {
    await trageEin(KUECHE, "deposit", anmeldungAnna, { betrag: 40, name: "Anna" }, ANNA);
    await trageEin(KUECHE, "deposit", "11111111-1111-4111-8111-111111111111", { betrag: 25, name: "Gast" });
    await trageEin(KUECHE, "expense", "e", { was: "Brot", betrag: 12.5, am: "2027-06-05" }, KUECHE);
    expect(await als(ANNA, "select 1 from public.event_plan_items where event_id = $1 and kind in ('deposit','expense')", [termin])).toHaveLength(0);
    const [{ s }] = await als(ANNA, "select public.event_food_summary($1) as s", [termin]);
    expect(s).toEqual({
      eingezahlt: 65, zahler: 2, meine: [{ kind: "deposit", item_id: anmeldungAnna, betrag: 40 }],
      ausgaben: [{ id: "e", was: "Brot", betrag: 12.5, am: "2027-06-05", wer: null }],
    });
  });

  it("der Name neben der Einzahlung verschwindet mit dem Konto", async () => {
    await trageEin(KUECHE, "deposit", anmeldungAnna, { betrag: 40, name: "Anna" }, ANNA);
    await db.query("update public.event_plan_items set assigned_to = null where event_id = $1 and kind = 'deposit'", [termin]);
    expect((await eintrag("deposit", anmeldungAnna)).data).toEqual({ betrag: 40 });
  });
});

describe("Auslagen", () => {
  const sieht = (wer: string) => als(wer, "select id from public.expense_claims where event_id = $1", [termin]);

  it("sehen Leitung und Küche der Veranstaltung, sonst nur die eigenen", async () => {
    await als(ANNA, "insert into public.expense_claims (user_id, title, category, amount, spent_on, event_id) values ($1, 'Sprit', 'travel', 30, now(), $2)", [ANNA, termin]);
    for (const wer of [ANNA, KUECHE, LEITUNG, VORSTAND]) expect(await sieht(wer)).toHaveLength(1);
    // Mit einer eingetragenen Leitung ist der Ersteller nicht mehr verantwortlich.
    for (const wer of [BERT, ERSTELLER]) expect(await sieht(wer)).toHaveLength(0);
    expect(await als(KUECHE, "select * from public.my_responsible_events() as id where id = $1", [termin])).toHaveLength(1);
    expect(await als(ANNA, "select * from public.my_responsible_events()")).toHaveLength(0);
  });

  it("gibt Belege nur aus dem Ordner dessen frei, der sie eingereicht hat", async () => {
    await db.query("insert into storage.objects (bucket_id, name) values ('receipts', $1), ('receipts', $2)", [`${ANNA}/1_${termin}.jpg`, `${BERT}/1_${termin}.jpg`]);
    await als(ANNA, "insert into public.expense_claims (user_id, title, category, amount, spent_on, event_id, receipt_path) values ($1, 'Sprit', 'travel', 30, now(), $2, $3)", [ANNA, termin, `${ANNA}/1_${termin}.jpg`]);
    await trageEin(KUECHE, "expense", "e", { was: "x", betrag: 1, am: "2027-06-05", beleg: `${BERT}/1_${termin}.jpg` });
    const belege = await als(KUECHE, "select name from storage.objects where bucket_id = 'receipts' and name like $1", [`%${termin}%`]);
    expect(belege.map((b) => b.name)).toEqual([`${ANNA}/1_${termin}.jpg`]);
  });

  it("niemand macht sich über ein Formular zu einem fremden Termin selbst zur Leitung", async () => {
    const ohne = await eine("insert into public.events (title, start_date, created_by) values ('Ohne Formular', now(), $1) returning id", [ERSTELLER]);
    const lege = (wer: string) => als(wer, "insert into public.event_forms (event_id, title, created_by, settings) values ($1, 'x', $2, $3)", [ohne, wer, JSON.stringify({ event_lead_id: wer })]);
    await expect(lege(ANNA)).rejects.toThrow();
    await lege(ERSTELLER);
  });
});
