// @vitest-environment node
import { beforeAll, describe, expect, it } from "vitest";
import type { PGlite } from "@electric-sql/pglite";
import { abfragenAls, installation, kontoAnlegen } from "./hilfe/buehne";

const LEITUNG = "de7a1300-0000-4000-8000-000000000001";
const MITGLIED = "de7a1300-0000-4000-8000-000000000002";
const OHNE_ROLLE = "de7a1300-0000-4000-8000-000000000003";

let db: PGlite;
const als = <T>(wer: string | null, sql: string, werte?: unknown[]) => abfragenAls<T>(db, wer, sql, werte);
const plaetze = async () =>
  Object.fromEntries((await db.query<{ id: string; place: unknown }>("select id, place from public.club_tents")).rows.map((z) => [z.id, z.place]));

beforeAll(async () => {
  db = await installation();
  await db.exec(`
    insert into public.role_catalog (key, label, sort_order) values ('leitung_test', 'Leitung', 90) on conflict (key) do nothing;
    insert into public.role_permissions (role, permission, granted) values ('leitung_test', 'events.moderate', true)
    on conflict (role, permission) do update set granted = true`);
  await kontoAnlegen(db, LEITUNG, "leitung_test");
  await kontoAnlegen(db, MITGLIED, "mitglied");
  await kontoAnlegen(db, OHNE_ROLLE, null);
}, 240_000);

describe("Zelte des Vereins", () => {
  const eintragen = "insert into public.club_tents (id, name, shape, length, width) values ($1, $1, 'rect', 4, 3)";
  const aufstellen = "select public.save_club_tent_places($1::jsonb)";

  it("pflegt nur, wer Veranstaltungen betreut", async () => {
    await als(LEITUNG, eintragen, ["kueche"]);
    await als(LEITUNG, eintragen, ["alt"]);
    await expect(als(MITGLIED, eintragen, ["fremd"])).rejects.toThrow("row-level security");
    await expect(als(LEITUNG, "delete from public.club_tents")).rejects.toThrow("permission denied");
  });

  it("sieht jedes Mitglied, sonst niemand", async () => {
    const lesen = "select id from public.club_tents";
    expect(await als(MITGLIED, lesen)).toHaveLength(2);
    expect(await als(OHNE_ROLLE, lesen)).toHaveLength(0);
    await expect(als(null, lesen)).rejects.toThrow("permission denied");
  });

  it("stellt nur die Leitung auf, und Ausgemustertes behält seinen Stand", async () => {
    const platz = { cx: 1, cy: 2, angle: 0 };
    await als(MITGLIED, aufstellen, [JSON.stringify({ kueche: platz })]);
    expect(await plaetze()).toEqual({ kueche: null, alt: null });

    await als(LEITUNG, aufstellen, [JSON.stringify({ kueche: platz, alt: platz })]);
    await als(LEITUNG, "update public.club_tents set retired = true where id = 'alt'");
    await als(LEITUNG, aufstellen, ["{}"]);
    expect(await plaetze()).toEqual({ kueche: null, alt: platz });
  });

  it("weist Zelte ohne Maße ab", async () => {
    await expect(als(LEITUNG, "insert into public.club_tents (name, shape, length) values ('Halb', 'rect', 4)")).rejects.toThrow("club_tents_masse");
  });
});
