// @vitest-environment node
import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { PGlite } from "@electric-sql/pglite";
import { abfragenAls, installation, kontoAnlegen } from "./hilfe/buehne";

/**
 * Einzelne Beitragszahlungen und der Jahresbeitrag daraus.
 *
 * Beide Ansichten der Kasse schreiben nebeneinander: die neue über die
 * Zahlungen, die bisherige direkt in den Jahresbeitrag. Am Ende müssen sie
 * dasselbe sagen.
 */

const KASSE = "e2e2e2e2-0000-4000-8000-000000000001";
const MITGLIED = "e2e2e2e2-0000-4000-8000-000000000002";
const JAHR = 2024;

let db: PGlite;
const zeilen = async <T>(sql: string, werte: unknown[] = []) => (await db.query<T>(sql, werte)).rows;
const als = (wer: string, sql: string, werte: unknown[] = []) => abfragenAls<Record<string, unknown>>(db, wer, sql, werte);
const zahle = (betrag: number, tag: string) =>
  als(KASSE, "select public.record_contribution_payment($1, $2, $3, $4)", [MITGLIED, JAHR, betrag, tag]);
const beitrag = async () => (await zeilen<{ status: string; amount: string | null; tag: string | null }>(
  "select status, amount::text, paid_at::text as tag from public.contributions where user_id = $1 and year = $2", [MITGLIED, JAHR]))[0];
const gueltig = async () => (await zeilen<{ id: string; amount: string; tag: string }>(
  "select id, amount::text, paid_at::text as tag from public.contribution_payments where user_id = $1 and voided_at is null order by created_at, paid_at", [MITGLIED]));

beforeAll(async () => {
  db = await installation();
  await db.query("insert into public.role_catalog (key, label, sort_order) values ('schlicht_test', 'Mitglied', 98) on conflict (key) do nothing");
  const [{ key }] = await zeilen<{ key: string }>("select key from public.role_catalog where is_leadership order by sort_order limit 1");
  await kontoAnlegen(db, KASSE, key, "Kasse");
  await kontoAnlegen(db, MITGLIED, "schlicht_test", "Mitglied");
  await db.query("insert into public.contribution_rates (year, category, amount) values ($1, 'aktiv', 36) on conflict (year, category) do update set amount = 36", [JAHR]);
}, 240_000);

beforeEach(async () => {
  await db.query("delete from public.contribution_payments");
  await db.query("delete from public.contributions");
});

describe("Zahlungen", () => {
  it("ergeben zusammen den Jahresbeitrag", async () => {
    await zahle(18, "2024-02-01");
    expect(await beitrag()).toEqual({ status: "teilzahlung", amount: "18.00", tag: "2024-02-01" });
    await zahle(18, "2024-08-01");
    expect(await beitrag()).toEqual({ status: "bezahlt", amount: "36.00", tag: "2024-08-01" });
    const [erste] = await gueltig();
    await als(KASSE, "select public.void_contribution_payment($1)", [erste.id]);
    expect(await beitrag()).toEqual({ status: "teilzahlung", amount: "18.00", tag: "2024-08-01" });
    await expect(als(KASSE, "select public.void_contribution_payment($1)", [erste.id])).rejects.toThrow("schon storniert");
  });

  it("trägt nur ein, wer die Kasse führt; lesen darf jeder die eigenen", async () => {
    await expect(als(MITGLIED, "select public.record_contribution_payment($1, $2, 36, '2024-01-01')", [MITGLIED, JAHR])).rejects.toThrow("Kasse");
    await expect(als(KASSE, "insert into public.contribution_payments (user_id, year, amount, paid_at) values ($1, 2024, 1, now())", [MITGLIED])).rejects.toThrow();
    await als(KASSE, "select public.record_contribution_payment($1, $2, 36, '2024-01-01')", [KASSE, JAHR]);
    await zahle(36, "2024-01-01");
    expect(await als(MITGLIED, "select * from public.contribution_payments")).toHaveLength(1);
  });
});

describe("Wird der Jahresbeitrag direkt geändert,", () => {
  const direkt = (status: string, betrag: number | null, tag: string | null) => db.query(
    `insert into public.contributions (user_id, year, status, amount, paid_at, updated_by) values ($1, $2, $3, $4, $5, $6)
     on conflict (user_id, year) do update set status = excluded.status, amount = excluded.amount, paid_at = excluded.paid_at`,
    [MITGLIED, JAHR, status, betrag, tag, KASSE]);

  it("ziehen die Zahlungen nach", async () => {
    await direkt("bezahlt", null, "2024-03-01");
    expect((await gueltig()).map((z) => [z.amount, z.tag])).toEqual([["36.00", "2024-03-01"]]);
    await direkt("bezahlt", 36, "2024-04-01");
    expect((await gueltig()).map((z) => z.tag)).toEqual(["2024-04-01"]);
    await direkt("teilzahlung", 10, "2024-04-01");
    expect((await gueltig()).map((z) => z.amount)).toEqual(["10.00"]);
    await direkt("offen", null, null);
    expect(await gueltig()).toEqual([]);
  });
});

it("Ohne Mitglied bleibt die Zahlung, aber nicht die Notiz", async () => {
  await als(KASSE, "select public.record_contribution_payment($1, $2, 36, '2024-01-01', 'bar von der Schwester')", [MITGLIED, JAHR]);
  await db.query("update public.contribution_payments set user_id = null");
  expect(await zeilen("select amount::text, note from public.contribution_payments")).toEqual([{ amount: "36.00", note: null }]);
});
