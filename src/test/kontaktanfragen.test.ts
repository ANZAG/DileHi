// @vitest-environment node
import { beforeAll, describe, expect, it } from "vitest";
import type { PGlite } from "@electric-sql/pglite";
import { wartendeAnfragen } from "@/daten/website";
import { abfragenAls, installation, kontoAnlegen } from "./hilfe/buehne";

describe("Welche Anfragen noch warten", () => {
  it("zählt weder Beantwortetes noch Abgehaktes", () => {
    const anfragen = [{ id: "neu", done_at: null }, { id: "beantwortet", done_at: null }, { id: "abgehakt", done_at: "2027-01-01T10:00:00Z" }];
    expect(wartendeAnfragen(anfragen, [{ contact_message_id: "beantwortet" }]).map((a) => a.id)).toEqual(["neu"]);
  });
});

describe("Eine Anfrage abhaken", () => {
  let db: PGlite;
  let anfrage: string;
  const VORSTAND = "e6e6e6e6-0000-4000-8000-000000000001";
  const MITGLIED = "e6e6e6e6-0000-4000-8000-000000000002";

  const abhaken = (wer: string, von: string | null = wer) =>
    abfragenAls(db, wer, "update public.contact_messages set done_at = case when $2::uuid is null then null else now() end, done_by = $2 where id = $1 returning id", [anfrage, von]);

  beforeAll(async () => {
    db = await installation();
    const [{ role }] = (await db.query<{ role: string }>("select role from public.role_permissions where permission = 'contacts.reply' and granted limit 1")).rows;
    await kontoAnlegen(db, VORSTAND, role);
    await kontoAnlegen(db, MITGLIED, null);
    anfrage = (await db.query<{ id: string }>("insert into public.contact_messages (name, email, message) values ('Otto', 'otto@example.org', 'Guten Tag') returning id")).rows[0].id;
  }, 60_000);

  it("geht mit dem Recht zu antworten und lässt sich zurücknehmen", async () => {
    expect(await abhaken(VORSTAND)).toHaveLength(1);
    expect(await abhaken(VORSTAND, null)).toHaveLength(1);
  });

  it("geht nicht ohne dieses Recht und nicht im Namen anderer", async () => {
    expect(await abhaken(MITGLIED)).toHaveLength(0);
    await expect(abhaken(VORSTAND, MITGLIED)).rejects.toThrow(/policy/);
  });

  it("ändert nie den Text der Anfrage", async () => {
    await expect(abfragenAls(db, VORSTAND, "update public.contact_messages set message = 'anders'")).rejects.toThrow(/permission denied/);
  });

  it("kommt von außen nie schon abgehakt an", async () => {
    await expect(abfragenAls(db, null, "insert into public.contact_messages (name, email, message, done_at) values ('A', 'a@example.org', 'x', now())")).rejects.toThrow(/policy/);
    await abfragenAls(db, null, "insert into public.contact_messages (name, email, message) values ('A', 'a@example.org', 'x')");
  });
});

describe("Nach zwölf Monaten löschen", () => {
  let db: PGlite;
  const MITGLIED = "e6e6e6e6-0000-4000-8000-000000000003";

  /** Legt eine alte Anfrage an; die Angaben sagen, vor wie vielen Monaten sie abgehakt und beantwortet wurde. */
  async function anfrage(name: string, { abgehakt, beantwortet = [] }: { abgehakt?: number; beantwortet?: number[] }) {
    const { rows } = await db.query<{ id: string }>(
      `insert into public.contact_messages (name, email, message, created_at, done_at)
       values ($1, 'otto@example.org', 'Guten Tag', now() - interval '5 years', now() - make_interval(months => $2::int)) returning id`, [name, abgehakt ?? null]);
    for (const monate of beantwortet) {
      await db.query("insert into public.contact_replies (contact_message_id, replied_by, message, created_at) values ($1, $2, 'Gern', now() - make_interval(months => $3::int))", [rows[0].id, MITGLIED, monate]);
    }
  }

  beforeAll(async () => {
    db = await installation();
    await kontoAnlegen(db, MITGLIED, null);
    await db.query("delete from public.contact_messages");
  }, 60_000);

  it("trifft nur, was seit einem Jahr erledigt ist", async () => {
    await anfrage("lange abgehakt", { abgehakt: 13 });
    await anfrage("lange beantwortet", { beantwortet: [20, 13] });
    await anfrage("wartet seit Jahren", {});
    await anfrage("vor elf Monaten abgehakt", { abgehakt: 11 });
    await anfrage("neulich noch einmal beantwortet", { beantwortet: [20, 2] });
    await anfrage("nach der Antwort abgehakt", { abgehakt: 3, beantwortet: [14] });

    expect((await db.query("select public.delete_expired_contact_messages() as anzahl")).rows).toEqual([{ anzahl: 2 }]);
    const { rows } = await db.query<{ name: string }>("select name from public.contact_messages order by name");
    expect(rows.map((r) => r.name)).toEqual(["nach der Antwort abgehakt", "neulich noch einmal beantwortet", "vor elf Monaten abgehakt", "wartet seit Jahren"]);
    expect((await db.query("select count(*)::int as anzahl from public.contact_replies")).rows).toEqual([{ anzahl: 3 }]);
  });

  it("lässt sich nicht von Mitgliedern auslösen", async () => {
    await expect(abfragenAls(db, MITGLIED, "select public.delete_expired_contact_messages()")).rejects.toThrow(/permission denied/);
  });

  it("steht in der Datenschutzerklärung", async () => {
    const { rows } = await db.query<{ content: string }>("select content::text from public.site_pages where slug = 'datenschutz'");
    expect(rows[0].content.match(/zwölf Monate nach unserer letzten Antwort/g)).toHaveLength(1);
  });
});
