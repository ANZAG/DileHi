// @vitest-environment node
import { beforeAll, describe, expect, it } from "vitest";
import type { PGlite } from "@electric-sql/pglite";
import { abfragenAls, installation, kontoAnlegen } from "./hilfe/buehne";

/** Ausgearbeitete Kapitel in der Datenbank: Einlesen, Entwürfe und was Gäste davon sehen. */

const PFLEGE = "f4e16abe-0000-4000-8000-000000000001";
const MITGLIED = "f4e16abe-0000-4000-8000-000000000002";

let db: PGlite;
let link = "";

const als = <T>(wer: string | null, sql: string, werte?: unknown[]) => abfragenAls<T>(db, wer, sql, werte);
const lies = async <T>(teil: string) => (await als<{ d: T }>(null, "select public.library_share_read($1, $2) as d", [link, teil]))[0].d;
const bilder = async () => (await lies<{ path: string }[]>("images")).map((b) => b.path);

type Kopf = Record<string, unknown>;
const kopf = (nr: number, mehr: Kopf = {}): Kopf =>
  ({ id: `AAA-kapitel-${nr}`, darstellung: "AAA", kapitel: nr, status: "bereit", rechte_status: "intern", stand: "2027-01-01", ...mehr });
const einlesen = async (daten: Kopf, text = "Text.", wer = PFLEGE) =>
  (await als<{ d: { datei: string; meldung: string }[] }>(wer, "select public.library_import_batch($1) as d",
    [JSON.stringify([{ art: "kapitel", datei: "k.md", daten, text }])]))[0].d;

const NEUE_ANGABEN = {
  titelbild: { bild: "AAA/titel.jpg" },
  linien: [{ bild: "AAA/karte.webp", ohne: "AAA/karte-ohne.webp", feld: [0, 0, 10, 10], wege: [{ d: "M0 0L9 9", breite: 1 }] }],
  handybilder: { "AAA/karte.webp": "AAA/karte-handy.webp" },
  blaetter: { gruppen: [{ id: "a", name: "A", blaetter: [{ nr: 1, titel: "Eins", schritte: [{ bild: "AAA/blatt.webp", text: "x" }] }] }] },
  spiele: [{ id: "muehle", name: "Mühle", schritte: [{ titel: "Setzen", text: "Abwechselnd", zuege: ["a1"] }] }],
  uebungen: { gruppen: [{ id: "griffe", name: "Griffe", uebungen: [{ id: "halt", name: "Halt", modell: "AAA/griffe.glb", schritte: [{ kommando: "Halt!", von: 0, bis: 1 }] }] }] },
  modelle: { gruppen: [{ id: "g", name: "G", stuecke: [{ id: "s", name: "S", ansichten: [{ name: "a", modell: "BBB/T1_m1.glb" }, { name: "b", modell: "BBB/T2_m1.glb" }] }] }] },
};

beforeAll(async () => {
  db = await installation();
  await kontoAnlegen(db, PFLEGE, "officiatus_1");
  await kontoAnlegen(db, MITGLIED, "mitglied");
  await db.exec(`
    insert into public.role_permissions (role, permission, granted) values
      ('officiatus_1', 'library.manage', true), ('mitglied', 'library.read', true), ('mitglied', 'library.manage', false)
    on conflict (role, permission) do update set granted = excluded.granted;
    update public.app_modules set enabled = true where key = 'library';
    insert into public.library_presentations (id, title, as_of) values ('AAA', 'Erster Band', '2026-12-01'), ('BBB', 'Zweiter Band', '2026-12-01');
    insert into public.library_plates (id, presentation_id, title, file, rights_status, rights, as_of) values
      ('AAA-T2', 'AAA', 'Fremdes Foto', 'T2.jpg', 'internal', 'nicht für Gäste', '2026-12-01');
    insert into public.library_plates (id, presentation_id, title, models, rights_status, rights, as_of) values
      ('BBB-T1', 'BBB', 'Gerät der Nachbarn', '[{"datei": "T1_m1.glb"}]', 'internal', 'nicht für Gäste', '2026-12-01'),
      ('BBB-T2', 'BBB', 'Freies Gerät', '[{"datei": "T2_m1.glb"}]', 'free', null, '2026-12-01');
    insert into public.library_images (path, item_id) select p, p from unnest(
      '{AAA/helm.jpg,AAA/T2.jpg,AAA/figur.glb,AAA/figur.webp,AAA/privat.jpg,AAA/entwurf.jpg,AAA/gesperrt.jpg,AAA/gesperrt.glb,AAA/nirgends.jpg,AAA/titel.jpg,AAA/karte.webp,AAA/karte-handy.webp,AAA/karte-ohne.webp,AAA/blatt.webp,AAA/griffe.glb,BBB/T1_m1.glb,BBB/T2_m1.glb}'::text[]) p;
  `);
  link = (await als<{ token: string }>(PFLEGE, "insert into public.library_shares (presentation_id) values ('AAA') returning token"))[0].token;
  expect(await einlesen(kopf(0), "```bilder\nAAA/helm.jpg | Helm\nAAA/T2.jpg | Fremd\nAAA/privat.jpg | Privat\n```")).toEqual([]);
  expect(await einlesen(kopf(8, { nur_intern: ["AAA/privat.jpg"], figur: { modell: "AAA/figur.glb", standbild: "AAA/figur.webp" }, auslage: null }), "AAA/privat.jpg")).toEqual([]);
  expect(await einlesen(kopf(7, NEUE_ANGABEN), "AAA/karte.webp")).toEqual([]);
  expect(await einlesen(kopf(9, { status: "entwurf" }), "AAA/entwurf.jpg")).toEqual([]);
  expect(await einlesen(kopf(10, { rechte: "nicht für Gäste", figur: { modell: "AAA/gesperrt.glb" } }), "AAA/gesperrt.jpg")).toEqual([]);
}, 240_000);

describe("einlesen", () => {
  it("lehnt ab, was nicht zusammenpasst, und sagt warum", async () => {
    for (const [daten, grund] of [
      [kopf(1, { id: "AAA-1" }), "lautet <Kürzel>-kapitel-<Nummer>"],
      [kopf(11), "lautet <Kürzel>-kapitel-<Nummer>"],
      [kopf(1, { kapitel: 2 }), "passen nicht zur id"],
      [kopf(1, { id: "XYZ-kapitel-1", darstellung: "XYZ" }), "gibt es nicht"],
      [kopf(1, { status: "fertig" }), "entwurf"],
      [kopf(1, { rechte_status: null }), "rechte_status"],
      [kopf(1, { stand: null }), "stand fehlt"],
    ] as const) {
      expect((await einlesen(daten))[0].meldung).toContain(grund);
    }
  });

  it("ändert beim zweiten Einlesen nur, was anders ist", async () => {
    const stand = async () => (await db.query<{ xmin: string }>("select xmin::text from public.library_chapters where id = 'AAA-kapitel-9'")).rows[0].xmin;
    const vorher = await stand();
    await einlesen(kopf(9, { status: "entwurf" }), "AAA/entwurf.jpg");
    expect(await stand()).toBe(vorher);
  });

  it("darf nur, wer die Bibliothek pflegt", async () => {
    expect((await einlesen(kopf(1), "x", MITGLIED))[0].meldung).toContain("row-level security");
    await expect(als(null, "select public.library_import_chapter('{}', '')")).rejects.toThrow("permission denied");
  });

  it("ändert den Stand der Liste", async () => {
    const stand = async () => (await als<{ v: Record<string, string> }>(MITGLIED, "select public.library_version() as v"))[0].v;
    const vorher = await stand();
    await einlesen(kopf(9, { status: "entwurf", stand: "2027-01-02" }), "AAA/entwurf.jpg");
    const nachher = await stand();
    expect(nachher.chapters).not.toBe(vorher.chapters);
    expect(nachher.cards).toBe(vorher.cards);
  });
});

describe("lesen", () => {
  const nummern = async (wer: string) => (await als<{ chapter: number }>(wer, "select chapter from public.library_chapters order by chapter")).map((k) => k.chapter);

  it("Entwürfe sehen nur Pflegende", async () => {
    expect(await nummern(PFLEGE)).toEqual([0, 7, 8, 9, 10]);
    expect(await nummern(MITGLIED)).toEqual([0, 7, 8, 10]);
    await expect(als(null, "select * from public.library_chapters")).rejects.toThrow("permission denied");
  });

  it("Gäste bekommen weder Entwürfe noch Gesperrtes, auch keinen Hinweis darauf", async () => {
    const kapitel = await lies<{ chapter: number; data: Kopf }[]>("chapters");
    expect(kapitel.map((k) => k.chapter)).toEqual([0, 7, 8]);
    expect(kapitel[1].data).toEqual(NEUE_ANGABEN);
    expect(kapitel[2].data).toEqual({ figur: { modell: "AAA/figur.glb", standbild: "AAA/figur.webp" } });
    expect(kapitel[0]).not.toHaveProperty("rights");
  });

  it("Bilder und Modelle für Gäste nur aus freigegebenen Kapiteln, gesperrte Modelle anderer Bände nie", async () => {
    expect(await bilder()).toEqual([
      "AAA/blatt.webp", "AAA/figur.glb", "AAA/figur.webp", "AAA/griffe.glb", "AAA/helm.jpg", "AAA/karte-handy.webp", "AAA/karte-ohne.webp", "AAA/karte.webp", "AAA/titel.jpg",
      "BBB/T2_m1.glb",
    ]);
  });
});
