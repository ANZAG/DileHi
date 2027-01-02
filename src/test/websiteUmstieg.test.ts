// @vitest-environment node
import { beforeAll, describe, expect, it } from "vitest";
import type { PGlite } from "@electric-sql/pglite";
import { installation } from "./hilfe/buehne";
import { istAbgelegt, ohneVorsilbe, vorbereitet } from "@/lib/websiteUmstieg";

/**
 * Das Umschalten der öffentlichen Website (20270102020000_neue_website.sql):
 * Bis dahin sieht kein Besucher etwas von der neuen, und zurück führt der
 * Schalter genau dorthin, wo es vorher stand.
 */

let db: PGlite;
const AUFBAU = "a7a7a7a7-0000-4000-8000-000000000001";
const REDAKTION = "a7a7a7a7-0000-4000-8000-000000000002";
const SCHATZMEISTER = "a7a7a7a7-0000-4000-8000-000000000003";
const MITGLIED = "a7a7a7a7-0000-4000-8000-000000000004";

async function als<T>(rolle: "anon" | "authenticated", wer: string, sql: string): Promise<T[]> {
  await db.query("select set_config('request.jwt.claim.sub', $1, false)", [wer]);
  await db.exec(`set role ${rolle}`);
  try {
    return (await db.query<T>(sql)).rows;
  } finally {
    await db.exec("reset role");
    await db.query("select set_config('request.jwt.claim.sub', '', false)");
  }
}
const gast = <T>(sql: string) => als<T>("anon", "", sql);
const aufbau = <T>(sql: string) => als<T>("authenticated", AUFBAU, sql);
const schalte = (design: string) => aufbau<{ n: number }>(`select public.switch_website_design('${design}') as n`);
const online = async () => Object.fromEntries(
  (await gast<{ slug: string; title: string }>("select slug, title from public.site_pages where slug like any (array['startseite', 'umstieg%', 'neu/%', 'bisher/%']) order by slug"))
    .map((s) => [s.slug, s.title]),
);

beforeAll(async () => {
  db = await installation();
  for (const [id, rolle, recht] of [[AUFBAU, "aufbau_umstieg", "site.layout_edit"], [REDAKTION, "redaktion_umstieg", "site.content_edit"]]) {
    await db.query("insert into public.role_catalog (key, label, sort_order) values ($1, $1, 97)", [rolle]);
    await db.query("insert into public.role_permissions (role, permission, granted) values ($1, $2, true)", [rolle, recht]);
    await db.query("insert into auth.users (id, email) values ($1, $2)", [id, `${rolle}@example.org`]);
    await db.query("insert into public.profiles (id, display_name, is_active) values ($1, $2, true) on conflict (id) do update set is_active = true", [id, rolle]);
    await db.query("insert into public.user_roles (user_id, role) values ($1, $2)", [id, rolle]);
  }
  for (const [id, rolle] of [[SCHATZMEISTER, "schatzmeister"], [MITGLIED, "mitglied"]]) {
    await db.query("insert into auth.users (id, email) values ($1, $2)", [id, `${rolle}@example.org`]);
    await db.query("insert into public.profiles (id, display_name, is_active) values ($1, $2, true) on conflict (id) do update set is_active = true", [id, rolle]);
    await db.query("insert into public.user_roles (user_id, role) values ($1, $2)", [id, rolle]);
  }
  await db.query("update public.site_pages set title = 'Alter Start', is_published = true where slug = 'startseite'");
  const inhalt = JSON.stringify({ content: [{ type: "Kapitel", props: { id: "k" } }], root: {} });
  for (const [slug, titel, veroeffentlicht] of [
    ["umstieg", "Alte Seite", true], ["umstieg-entwurf", "Alter Entwurf", false], ["umstieg-recht", "Bleibt", true],
    ["neu/startseite", "Neuer Start", false], ["neu/umstieg", "Neue Seite", false],
    ["neu/umstieg-entwurf", "Neu statt Entwurf", false], ["neu/umstieg-dazu", "Kommt dazu", false],
  ] as const) {
    await db.query(
      "insert into public.site_pages (slug, title, content, is_published, published_at) values ($1, $2, $3::jsonb, $4, case when $4 then now() end)",
      [slug, titel, inhalt, veroeffentlicht],
    );
  }
  await db.query("insert into public.site_pages (slug, title) values ('neu/umstieg-leer', 'Noch leer')");
  await db.query("insert into public.site_menu (label, page_id) select 'Umstieg', id from public.site_pages where slug = 'umstieg'");
  await db.query("insert into public.site_images (slot, label, page, design) values ('neu-umstieg', 'Bild', 'Neue Website', 'neu')");
}, 240_000);

const VORHER = { startseite: "Alter Start", umstieg: "Alte Seite", "umstieg-recht": "Bleibt" };
const bild = () => gast("select 1 from public.site_images where slot = 'neu-umstieg'");
const menueziel = async () =>
  (await gast<{ title: string }>("select p.title from public.site_menu m join public.site_pages p on p.id = m.page_id where m.label = 'Umstieg'"))[0]?.title;

describe("Umstieg auf die neue Website", () => {
  it("zeigt Besuchern vorher weder Seiten noch Bilder der neuen", async () => {
    expect(await online()).toEqual(VORHER);
    expect(await bild()).toHaveLength(0);
    expect(await aufbau("select 1 from public.site_images where slot = 'neu-umstieg'")).toHaveLength(1);
  });

  it("zeigt sie dem ganzen Vorstand vorab, ohne dass er sie ändern kann", async () => {
    await db.exec("insert into public.site_page_translations (page_id, lang, title, content) select id, 'en', title, content from public.site_pages where slug in ('neu/umstieg', 'umstieg-entwurf')");
    const sieht = (wer: string) => als<{ slug: string }>("authenticated", wer, "select slug from public.site_pages where not is_published and slug like any (array['%umstieg', '%umstieg-entwurf']) order by slug");
    const uebersetzt = (wer: string) => als("authenticated", wer, "select 1 from public.site_page_translations t join public.site_pages p on p.id = t.page_id where p.slug like '%umstieg%'");
    expect((await sieht(SCHATZMEISTER)).map((s) => s.slug)).toEqual(["neu/umstieg", "neu/umstieg-entwurf"]);
    expect(await uebersetzt(SCHATZMEISTER)).toHaveLength(1);
    expect(await als("authenticated", SCHATZMEISTER, "select 1 from public.site_images where slot = 'neu-umstieg'")).toHaveLength(1);
    expect(await als("authenticated", SCHATZMEISTER, "update public.site_pages set title = 'x' where slug = 'neu/umstieg' returning 1")).toHaveLength(0);
    await expect(als("authenticated", SCHATZMEISTER, "select public.switch_website_design('neu')")).rejects.toThrow(/Keine Berechtigung/);

    expect(await sieht(MITGLIED)).toHaveLength(0);
    expect(await uebersetzt(MITGLIED)).toHaveLength(0);
    expect(await als("authenticated", MITGLIED, "select 1 from public.site_images where slot = 'neu-umstieg'")).toHaveLength(0);

    const { rows } = await db.query<{ role: string }>("select role from public.role_permissions where permission = 'site.preview' and granted order by role");
    expect(rows.map((r) => r.role)).toEqual(["herold", "officiatus_1", "officiatus_2", "schatzmeister"]);
  });

  it("lässt eine vorbereitete Seite nicht einzeln online gehen", async () => {
    await expect(aufbau("update public.site_pages set is_published = true where slug = 'neu/umstieg'")).rejects.toThrow(/shelved_hidden/);
  });

  it("verlangt das Recht, Seiten aufzubauen", async () => {
    await expect(als("authenticated", REDAKTION, "select public.switch_website_design('neu')")).rejects.toThrow(/Keine Berechtigung/);
    await expect(gast("select public.switch_website_design('neu')")).rejects.toThrow(/permission denied/);
  });

  it("tauscht alles auf einmal und lässt Seiten ohne Gegenstück stehen", async () => {
    expect((await schalte("neu"))[0].n).toBe(4);
    expect(await online()).toEqual({
      startseite: "Neuer Start", umstieg: "Neue Seite", "umstieg-dazu": "Kommt dazu",
      "umstieg-entwurf": "Neu statt Entwurf", "umstieg-recht": "Bleibt",
    });
    expect(await bild()).toHaveLength(1);
    expect(await menueziel()).toBe("Neue Seite");
    expect((await gast<{ d: string }>("select website_design as d from public.public_branding()"))[0].d).toBe("neu");
  });

  it("tut beim zweiten Klick nichts", async () => {
    expect((await schalte("neu"))[0].n).toBe(0);
  });

  it("stellt beim Zurückschalten genau den alten Stand her", async () => {
    await schalte("bisher");
    expect(await online()).toEqual(VORHER);
    expect(await bild()).toHaveLength(0);
    expect(await menueziel()).toBe("Alte Seite");
    await schalte("neu");
    expect((await online())["umstieg-dazu"]).toBe("Kommt dazu");
    await schalte("bisher");
    expect(await online()).toEqual(VORHER);
  });
});

describe("Adressen der beiden Fassungen", () => {
  it("führen von der öffentlichen Adresse zur vorbereiteten und zurück", () => {
    expect(vorbereitet("epochen/1815")).toBe("neu/epochen/1815");
    expect(ohneVorsilbe("neu/epochen/1815")).toBe("epochen/1815");
    expect(ohneVorsilbe("bisher/verein")).toBe("verein");
    expect(istAbgelegt("neuigkeiten")).toBe(false);
    expect(istAbgelegt("bisher/verein")).toBe(true);
  });
});
