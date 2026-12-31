// @vitest-environment node
import { beforeAll, describe, expect, it } from "vitest";
import type { PGlite } from "@electric-sql/pglite";
import { abfragenAls, installation, kontoAnlegen } from "./hilfe/buehne";

/**
 * Freigabelinks der Wissensbibliothek: Ein Gast liest genau das, wofür der
 * Link gilt, und nichts über die Tabellen selbst.
 */

const PFLEGE = "f4e16abe-0000-4000-8000-000000000001";
const MITGLIED = "f4e16abe-0000-4000-8000-000000000002";

let db: PGlite;
const links = { ganz: "", band: "", abgelaufen: "" };

const als = <T>(wer: string | null, sql: string, werte?: unknown[]) => abfragenAls<T>(db, wer, sql, werte);

const lies = async <T = Record<string, unknown>[]>(token: string, teil: string, filter: string | null = null) =>
  (await als<{ d: T }>(null, "select public.library_share_read($1, $2, $3) as d", [token, teil, filter]))[0].d;

const kennungen = async (token: string, teil: string) => (await lies<{ id: string }[]>(token, teil)).map((z) => z.id);

const anlegen = async (band: string | null, ablauf: string | null) =>
  (await als<{ token: string }>(PFLEGE,
    "insert into public.library_shares (presentation_id, expires_at) values ($1, $2) returning token", [band, ablauf]))[0].token;

beforeAll(async () => {
  db = await installation();
  await kontoAnlegen(db, PFLEGE, "officiatus_1");
  await kontoAnlegen(db, MITGLIED, "mitglied");
  await db.exec(`
    insert into public.role_permissions (role, permission, granted) values
      ('officiatus_1', 'library.manage', true), ('mitglied', 'library.read', true), ('mitglied', 'library.manage', false)
    on conflict (role, permission) do update set granted = excluded.granted;
    update public.app_modules set enabled = true where key = 'library';

    insert into public.library_presentations (id, title, image, as_of, body) values
      ('AAA', 'Erster Band', 'AAA/T1.jpg', '2026-12-01', E'Beschreibung\\n\\n## Kapitel 1\\n\\nText.\\n\\n**Arbeitsliste:** Band nachbestellen'),
      ('BBB', 'Zweiter Band', null, '2026-12-01', null);
    insert into public.library_sources (id, title, rights_status, rights, original) values
      ('buch-a', 'Kochgeschirr im Felde', 'internal', 'nur intern', 'Ablage/geheim.pdf'),
      ('buch-b', 'Kochgeschirr im Kloster', 'free', null, null),
      ('buch-frei', 'Kochgeschirr ohne Karte', 'free', null, null);
    insert into public.library_plates (id, presentation_id, title, file, rights_status, rights, as_of) values
      ('AAA-T1', 'AAA', 'Titelbild', 'T1.jpg', 'free', null, '2026-12-01'),
      ('AAA-T2', 'AAA', 'Fremdes Foto', 'T2.jpg', 'internal', 'nicht für Gäste', '2026-12-01'),
      ('AAA-T3', 'AAA', 'Foto mit Rückfrage', 'T3.jpg', 'internal', 'vor jeder Veröffentlichung beim Verlag nachfragen', '2026-12-01'),
      ('BBB-T1', 'BBB', 'Tafel im zweiten Band', 'T1.jpg', 'internal', 'nur intern', '2026-12-01');
    insert into public.library_topics (id, presentation_id, title, chapter, as_of, body) values
      ('AAA-kochen', 'AAA', 'Kochen im Lager', 8, '2026-12-01',
       E'## Kurzantwort\\n\\nMit Kochgeschirr.\\n\\n## Arbeitsliste\\n\\n- Seite 12 beschaffen\\n\\n### Später\\n\\n- anrufen\\n\\n## Offen\\n\\n- Aus Kupfer?'),
      ('BBB-kochen', 'BBB', 'Kochen im Kloster', 8, '2026-12-01', 'Auch mit Kochgeschirr.');
    insert into public.library_cards (id, presentation_id, area, statement, grade, status, as_of, body) values
      ('AAA-0001', 'AAA', 1, 'Das Kochgeschirr war aus Aluminium.', 'Q', 'checked', '2026-12-01', 'Kartentext'),
      ('BBB-0001', 'BBB', 1, 'Das Kochgeschirr war aus Bronze.', 'Q', 'checked', '2026-12-01', null);
    insert into public.library_findings (card_id, position, source_id, plate_id, pointer_image, page_image) values
      ('AAA-0001', 1, 'buch-a', null, 'buch-a/s1_a1.jpg', 'buch-a/s1.jpg'),
      ('AAA-0001', 2, null, 'AAA-T2', 'AAA/T2_a1.jpg', null),
      ('BBB-0001', 1, 'buch-b', null, 'buch-b/s9_a1.jpg', null);
    insert into public.library_images (path, item_id) values
      ('AAA/T1.jpg', 'i1'), ('AAA/T2.jpg', 'i2'), ('AAA/T2_a1.jpg', 'i3'), ('BBB/T1.jpg', 'i4'),
      ('buch-a/s1.jpg', 'i5'), ('buch-a/s1_a1.jpg', 'i6'), ('buch-b/s9_a1.jpg', 'i7'), ('buch-frei/s1.jpg', 'i8'),
      ('AAA/T3.jpg', 'i9');
  `);
  links.ganz = await anlegen(null, null);
  links.band = await anlegen("AAA", new Date(Date.now() + 3_600_000).toISOString());
  links.abgelaufen = await anlegen(null, new Date(Date.now() - 1000).toISOString());
}, 240_000);

describe("wer Links vergibt", () => {
  it("nur wer die Bibliothek pflegt, sieht, erstellt und beendet sie", async () => {
    expect(await als(MITGLIED, "select * from public.library_shares")).toHaveLength(0);
    await expect(als(MITGLIED, "insert into public.library_shares (label) values ('x')")).rejects.toThrow("row-level security");
    await als(MITGLIED, "delete from public.library_shares");
    expect(await als(PFLEGE, "select * from public.library_shares")).toHaveLength(3);
    await expect(als(null, "select * from public.library_shares")).rejects.toThrow("permission denied");
  });

  it("den Schlüssel würfelt die Datenbank", async () => {
    expect(links.ganz).toMatch(/^[0-9a-f]{32}$/);
    await expect(als(PFLEGE, "insert into public.library_shares (token) values ('leicht')")).rejects.toThrow("permission denied");
  });
});

describe("einen Link öffnen", () => {
  const oeffne = (token: string) =>
    als<{ presentation_id: string | null; expires_at: string | null }>(null, "select * from public.library_share_open($1)", [token]);

  it("sagt, wofür und bis wann er gilt, und vermerkt den Besuch", async () => {
    expect(await oeffne(links.ganz)).toEqual([{ presentation_id: null, expires_at: null }]);
    const [band] = await oeffne(links.band);
    expect(band.presentation_id).toBe("AAA");
    expect(band.expires_at).not.toBeNull();
    const besucht = await als<{ token: string }>(PFLEGE, "select token from public.library_shares where last_opened_at is not null");
    expect(besucht.map((z) => z.token).sort()).toEqual([links.ganz, links.band].sort());
  });

  it("abgelaufen, erfunden oder leer: nichts", async () => {
    for (const token of [links.abgelaufen, "0".repeat(32), ""]) {
      expect(await oeffne(token)).toHaveLength(0);
      await expect(lies(token, "topics")).rejects.toThrow("gilt nicht mehr");
    }
  });

  it("beendet: sofort zu", async () => {
    const token = await anlegen(null, null);
    expect(await kennungen(token, "presentations")).toHaveLength(2);
    await als(PFLEGE, "delete from public.library_shares where token = $1", [token]);
    await expect(lies(token, "presentations")).rejects.toThrow("gilt nicht mehr");
  });

  it("ist die Bibliothek abgeschaltet, gilt kein Link", async () => {
    await db.exec("update public.app_modules set enabled = false where key = 'library'");
    try {
      expect(await oeffne(links.ganz)).toHaveLength(0);
    } finally {
      await db.exec("update public.app_modules set enabled = true where key = 'library'");
    }
  });
});

describe("was Gäste lesen", () => {
  it("mit dem Link zur ganzen Bibliothek alles darin", async () => {
    expect(await kennungen(links.ganz, "presentations")).toEqual(["AAA", "BBB"]);
    expect(await kennungen(links.ganz, "topics")).toEqual(["BBB-kochen", "AAA-kochen"]);
    expect(await kennungen(links.ganz, "cards")).toEqual(["AAA-0001", "BBB-0001"]);
    expect(await kennungen(links.ganz, "plates")).toEqual(["AAA-T1", "AAA-T2", "AAA-T3", "BBB-T1"]);
    expect(await kennungen(links.ganz, "sources")).toHaveLength(3);
  });

  it("mit dem Link zu einem Band nur diesen und seine Quellen", async () => {
    expect(await kennungen(links.band, "presentations")).toEqual(["AAA"]);
    expect(await kennungen(links.band, "topics")).toEqual(["AAA-kochen"]);
    expect(await kennungen(links.band, "cards")).toEqual(["AAA-0001"]);
    expect(await kennungen(links.band, "plates")).toEqual(["AAA-T1", "AAA-T2", "AAA-T3"]);
    expect(await kennungen(links.band, "sources")).toEqual(["buch-a"]);
    expect((await lies<{ card_id: string }[]>(links.band, "references")).map((v) => v.card_id)).toEqual(["AAA-0001", "AAA-0001"]);
    expect(await lies(links.band, "card", "BBB-0001")).toEqual({ karte: null, fundstellen: [] });
    const eigene = await lies<{ karte: { body: string }; fundstellen: unknown[] }>(links.band, "card", "AAA-0001");
    expect(eigene.karte.body).toBe("Kartentext");
    expect(eigene.fundstellen).toHaveLength(2);
  });

  it("die Suche bleibt im Band", async () => {
    const treffer = async (token: string) =>
      (await lies<{ id: string }[]>(token, "search", "Kochgeschirr")).map((t) => t.id).sort();
    expect(await treffer(links.band)).toEqual(["AAA-0001", "AAA-kochen", "buch-a"]);
    expect(await treffer(links.ganz)).toHaveLength(7);
  });

  it("weder Arbeitsliste noch Ablageort", async () => {
    const [thema] = await lies<{ body: string }[]>(links.band, "topics");
    expect(thema.body).toContain("Mit Kochgeschirr.");
    expect(thema.body).toContain("Aus Kupfer?");
    expect(thema.body).not.toMatch(/Arbeitsliste|beschaffen|anrufen/);
    const [band] = await lies<{ body: string }[]>(links.band, "presentations");
    expect(band.body).toBe("Beschreibung\n\n## Kapitel 1\n\nText.");
    expect(JSON.stringify(await lies(links.ganz, "sources"))).not.toContain("geheim");
  });

  it("die Bilder des freigegebenen Teils, auch interne und solche mit offener Rückfrage, aber keine „nicht für Gäste“", async () => {
    const pfade = async (token: string) => (await lies<{ path: string }[]>(token, "images")).map((b) => b.path);
    expect(await pfade(links.band)).toEqual(["AAA/T1.jpg", "AAA/T3.jpg", "buch-a/s1.jpg", "buch-a/s1_a1.jpg"]);
    expect(await pfade(links.ganz)).toEqual(
      ["AAA/T1.jpg", "AAA/T3.jpg", "BBB/T1.jpg", "buch-a/s1.jpg", "buch-a/s1_a1.jpg", "buch-b/s9_a1.jpg"]);
  });

  it("auf Wunsch nur Bilder mit freiem Rechtsstatus, als Liste und als Datei", async () => {
    const [{ token }] = await als<{ token: string }>(PFLEGE,
      "insert into public.library_shares (free_images_only) values (true) returning token");
    try {
      const pfade = (await lies<{ path: string }[]>(token, "images")).map((b) => b.path);
      expect(pfade).toEqual(["AAA/T1.jpg", "buch-b/s9_a1.jpg"]);
      const { rows } = await db.query(
        "select path from public.library_share_files($1, '{AAA/T1.jpg,AAA/T2.jpg,AAA/T3.jpg,BBB/T1.jpg,buch-a/s1.jpg}')", [token]);
      expect(rows).toEqual([{ path: "AAA/T1.jpg" }]);
      expect(await kennungen(token, "plates")).toHaveLength(4);
    } finally {
      await als(PFLEGE, "delete from public.library_shares where token = $1", [token]);
    }
  });

  it("3D-Modelle genau dann, wenn die Tafel offensteht, als Liste und als Datei", async () => {
    // T1 frei, T2 „nicht für Gäste“, T3 intern, BBB-T1 intern im anderen Band.
    const alle = ["AAA/T1_m1.glb", "AAA/T1_m2.glb", "AAA/T2_m1.glb", "AAA/T3_m1.glb", "BBB/T1_m1.glb"];
    await db.exec(`
      update public.library_plates p set models = m.models::jsonb from (values
        ('AAA-T1', '[{"datei": "T1_m1.glb", "titel": "Offen"}, {"datei": "T1_m2.glb", "titel": "Zu"}]'),
        ('AAA-T2', '[{"datei": "T2_m1.glb", "titel": "Fremd"}]'),
        ('AAA-T3', '[{"datei": "T3_m1.glb", "titel": "Rückfrage"}]'),
        ('BBB-T1', '[{"datei": "T1_m1.glb", "titel": "Zweiter Band"}]')) as m(id, models)
      where p.id = m.id;
      insert into public.library_images (path, item_id) select pfad, pfad from unnest('{${alle.join(",")},AAA/T9_m1.glb}'::text[]) pfad;
    `);
    const [{ token: nurFreie }] = await als<{ token: string }>(PFLEGE,
      "insert into public.library_shares (free_images_only) values (true) returning token");
    try {
      for (const [token, erwartet] of [
        [links.ganz, ["AAA/T1_m1.glb", "AAA/T1_m2.glb", "AAA/T3_m1.glb", "BBB/T1_m1.glb"]],
        [links.band, ["AAA/T1_m1.glb", "AAA/T1_m2.glb", "AAA/T3_m1.glb"]],
        [nurFreie, ["AAA/T1_m1.glb", "AAA/T1_m2.glb"]],
      ] as const) {
        const gelistet = (await lies<{ path: string }[]>(token, "images")).map((b) => b.path).filter((p) => p.endsWith(".glb"));
        expect(gelistet).toEqual(erwartet);
        const { rows } = await db.query<{ path: string }>(
          "select path from public.library_share_files($1, $2) order by path", [token, [...alle, "AAA/T9_m1.glb"]]);
        expect(rows.map((z) => z.path)).toEqual(erwartet);
      }
      const [tafel] = await lies<{ models: unknown }[]>(links.band, "plates");
      expect(tafel.models).toEqual([{ datei: "T1_m1.glb", titel: "Offen" }, { datei: "T1_m2.glb", titel: "Zu" }]);
    } finally {
      await als(PFLEGE, "delete from public.library_shares where token = $1", [nurFreie]);
      await db.exec("delete from public.library_images where path like '%.glb'; update public.library_plates set models = '[]'");
    }
  });

  it("ohne Angabe zeigt ein Link alle Bilder", async () => {
    const gewaehlt = await als<{ free_images_only: boolean }>(PFLEGE, "select free_images_only from public.library_shares");
    expect(gewaehlt.map((z) => z.free_images_only)).toEqual([false, false, false]);
  });

  it("die Datei zu einem Bild erfährt nur der Server, und nur im freigegebenen Teil", async () => {
    await expect(als(null, "select * from public.library_share_files($1, '{AAA/T1.jpg}')", [links.band])).rejects.toThrow("permission denied");
    const { rows } = await db.query<{ item_id: string }>(
      "select item_id from public.library_share_files($1, '{AAA/T1.jpg,AAA/T2.jpg,BBB/T1.jpg}')", [links.band]);
    expect(rows).toEqual([{ item_id: "i1" }]);
    expect((await db.query("select * from public.library_share_files($1, '{AAA/T1.jpg}')", [links.abgelaufen])).rows).toHaveLength(0);
  });

  it("an die Tabellen selbst kommen Gäste nicht, auch nicht an die Quellensammlung", async () => {
    for (const tabelle of ["library_topics", "library_sources", "library_images", "library_history", "library_settings", "sources"]) {
      const zeilen = await als(null, `select * from public.${tabelle}`).catch((e: Error) => e.message);
      if (Array.isArray(zeilen)) expect(zeilen, tabelle).toHaveLength(0);
      else expect(zeilen, tabelle).toContain("permission denied");
    }
  });
});

describe("die Suche der Mitglieder", () => {
  it("findet weiter in allen Bänden", async () => {
    const treffer = await als<{ id: string }>(MITGLIED, "select id from public.library_search('Kochgeschirr')");
    expect(treffer).toHaveLength(7);
    expect(treffer.slice(0, 2).map((t) => t.id).sort()).toEqual(["AAA-kochen", "BBB-kochen"]);
  });
});
