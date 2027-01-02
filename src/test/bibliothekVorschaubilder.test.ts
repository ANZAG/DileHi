// @vitest-environment node
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { PGlite } from "@electric-sql/pglite";
// @ts-expect-error -- Skript ohne Typangaben
import { verarbeiten } from "../../scripts/bibliothek-vorschaubilder.mjs";
import { abfragenAls, installation, kontoAnlegen } from "./hilfe/buehne";

/** Die Vorschaubilder der Bibliothek: Sie passen zum Bild, und nur der Server kommt heran. */

// So geladen prüft TypeScript das Modul nicht mit: Es holt supabase-js aus dem Netz, und das löst nur Deno auf.
const [{ vorschauAdressen, vorschauAnstossen }] = Object.values(import.meta.glob<{
  vorschauAdressen: (admin: unknown, pfade: string[]) => Promise<Map<string, string>>;
  vorschauAnstossen: (admin: unknown) => Promise<{ angestossen: boolean; grund?: string }>;
}>("../../supabase/functions/_shared/vorschaubilder.ts", { eager: true }));

const MITGLIED = "5c4e11e0-0000-4000-8000-000000000011";

describe("In der Datenbank", () => {
  let db: PGlite;
  const zeilen = async <T>(sql: string, werte: unknown[] = []) => (await db.query<T>(sql, werte)).rows;
  const fehlen = () => zeilen<{ path: string; item_id: string; etag: string | null; file: string }>("select * from public.library_previews_missing()");
  const aktuell = async () => (await zeilen<{ path: string }>("select path from public.library_previews_current(array['buch/a.jpg', 'buch/b.png'])")).map((z) => z.path);
  const ueberzaehlig = async () => (await zeilen<{ n: string }>("select public.library_previews_surplus() n")).map((z) => z.n);

  beforeAll(async () => {
    db = await installation();
    await kontoAnlegen(db, MITGLIED, "mitglied");
    await db.exec(`
      insert into public.library_sources (id, title, rights_status) values ('buch', 'Handbuch', 'free');
      insert into public.library_images (path, item_id, etag) values
        ('buch/a.jpg', 'i1', 'v1'), ('buch/b.png', 'i2', null), ('buch/T1_m1.glb', 'i3', 'v1');
    `);
  }, 240_000);

  it("fehlen sie zu jedem Bild, aber nicht zu 3D-Modellen", async () => {
    expect((await fehlen()).map((z) => z.path)).toEqual(["buch/a.jpg", "buch/b.png"]);
  });

  it("gelten sie nur für die Fassung des Bildes, aus der sie entstanden", async () => {
    for (const { path, item_id, etag, file } of await fehlen()) {
      await zeilen("insert into public.library_image_previews (path, item_id, etag, file) values ($1, $2, $3, $4)", [path, item_id, etag, file]);
      await zeilen("insert into storage.objects (bucket_id, name, created_at) values ('library-previews', $1, now() - interval '2 hours')", [file]);
    }
    expect(await fehlen()).toEqual([]);
    expect(await aktuell()).toEqual(["buch/a.jpg", "buch/b.png"]);
    expect(await ueberzaehlig()).toEqual([]);

    const [{ file: alt }] = await zeilen<{ file: string }>("select file from public.library_image_previews where path = 'buch/a.jpg'");
    await db.exec("update public.library_images set etag = 'v2' where path = 'buch/a.jpg'");
    expect(await aktuell()).toEqual(["buch/b.png"]);
    const [neu] = await fehlen();
    expect(neu).toMatchObject({ path: "buch/a.jpg", etag: "v2" });
    expect(neu.file).not.toBe(alt);

    await zeilen("update public.library_image_previews set etag = 'v2', file = $1 where path = 'buch/a.jpg'", [neu.file]);
    expect(await ueberzaehlig()).toEqual([alt]);
  });

  it("kommt ein unlesbares Bild nach einem Tag wieder dran", async () => {
    await db.exec("update public.library_image_previews set file = null, error = 'kaputt', made_at = now() where path = 'buch/b.png'");
    expect(await fehlen()).toEqual([]);
    await db.exec("update public.library_image_previews set made_at = now() - interval '25 hours' where path = 'buch/b.png'");
    expect((await fehlen()).map((z) => z.path)).toEqual(["buch/b.png"]);
  });

  it("verschwinden sie mit dem Bild", async () => {
    await db.exec("delete from public.library_images where path = 'buch/a.jpg'");
    expect(await zeilen("select 1 from public.library_image_previews where path = 'buch/a.jpg'")).toEqual([]);
    expect(await ueberzaehlig()).toHaveLength(2);
  });

  it("kommen Mitglieder nicht an der Prüfung der Rechte vorbei an sie heran", async () => {
    for (const sql of ["select * from public.library_image_previews", "select * from public.library_previews_current(array['buch/b.png'])"]) {
      await expect(abfragenAls(db, MITGLIED, sql)).rejects.toThrow(/permission denied/);
    }
    expect(await abfragenAls(db, MITGLIED, "select * from storage.objects where bucket_id = 'library-previews'")).toEqual([]);
  });
});

describe("Die Adresse", () => {
  const jetzt = new Date("2027-01-05T12:00:00Z");
  const inStunden = (n: number) => new Date(jetzt.getTime() + n * 3_600_000).toISOString();
  let vermerkt: unknown[];
  let ausgestellt: string[];

  const admin = (zeilen: { path: string; address?: string; address_until?: string }[], ohneDatei: string[] = []) => {
    const bedingung = (was: unknown) => {
      const kette = { eq: () => kette, then: (f: (a: unknown) => void) => { vermerkt.push(was); f({ error: null }); } };
      return kette;
    };
    return {
      rpc: async () => ({ data: zeilen.map((z) => ({ address: null, address_until: null, file: `${z.path}.webp`, ...z })), error: null }),
      from: () => ({ update: bedingung, delete: () => bedingung("gelöscht") }),
      storage: { from: () => ({ createSignedUrls: async (dateien: string[]) => {
        ausgestellt.push(...dateien);
        return { error: null, data: dateien.map((path) => (ohneDatei.includes(path)
          ? { path, error: "Object not found", signedUrl: "" } : { path, error: null, signedUrl: `https://neu/${path}` })) };
      } }) },
    };
  };

  beforeEach(() => {
    vermerkt = [];
    ausgestellt = [];
    vi.useFakeTimers({ now: jetzt, toFake: ["Date"] });
  });
  afterEach(() => vi.useRealTimers());

  it("bleibt dieselbe, solange sie noch eine Weile gilt", async () => {
    const adressen = await vorschauAdressen(admin([{ path: "a", address: "https://alt/a", address_until: inStunden(5) }]), ["a"]);
    expect([...adressen]).toEqual([["a", "https://alt/a"]]);
    expect(ausgestellt).toEqual([]);
  });

  it("wird rechtzeitig erneuert und gemerkt", async () => {
    const adressen = await vorschauAdressen(admin([{ path: "a", address: "https://alt/a", address_until: inStunden(2) }, { path: "b" }]), ["a", "b"]);
    expect([...adressen]).toEqual([["a", "https://neu/a.webp"], ["b", "https://neu/b.webp"]]);
    expect(vermerkt).toContainEqual({ address: "https://neu/a.webp", address_until: inStunden(24) });
  });

  it("fehlt, wenn die Datei fehlt, und das Bild wird neu angelegt", async () => {
    expect([...await vorschauAdressen(admin([{ path: "a" }], ["a.webp"]), ["a"])]).toEqual([]);
    expect(vermerkt).toEqual(["gelöscht"]);
  });
});

describe("Die Action", () => {
  const auftrag = {
    path: "buch/a.jpg", item_id: "i1", etag: "v1", file: "buch/x.webp",
    holen: { url: "https://quelle/a", anmeldung: "Bearer geheim" }, ablegen: { url: "https://ablage/x", kopf: { "x-upsert": "true" } },
  };
  const bild = { path: "buch/a.jpg", item_id: "i1", etag: "v1", file: "buch/x.webp" };
  const rechnen = async () => Buffer.from("klein");
  afterEach(() => vi.unstubAllGlobals());

  it("legt das umgerechnete Bild ab und gibt keine Zugänge zurück", async () => {
    const abruf = vi.fn(async (_ziel: string, _init?: RequestInit) => new Response("gross"));
    vi.stubGlobal("fetch", abruf);
    expect(await verarbeiten(auftrag, rechnen)).toEqual({ ...bild, size: 5 });
    expect(abruf.mock.calls[0]).toMatchObject(["https://quelle/a", { headers: { Authorization: "Bearer geheim" } }]);
    expect(abruf.mock.calls[1]).toMatchObject(["https://ablage/x", { method: "PUT", body: Buffer.from("klein") }]);
  });

  it("meldet, was sich nicht holen oder umrechnen liess", async () => {
    vi.stubGlobal("fetch", async () => new Response("", { status: 404 }));
    expect(await verarbeiten(auftrag, rechnen)).toEqual({ ...bild, fehler: "Holen: HTTP 404" });
    vi.stubGlobal("fetch", async () => new Response("kaputt"));
    expect(await verarbeiten(auftrag, async () => { throw new Error("kein Bild"); })).toEqual({ ...bild, fehler: "kein Bild" });
  });
});

describe("Nach dem Einlesen", () => {
  const github = vi.fn(async (adresse: string) => (adresse.includes("/runs?") ? Response.json({ total_count: 0 }) : new Response(null, { status: 204 })));
  const datenbank = (antwort: { data?: unknown[]; error?: Error }) => ({ rpc: async () => ({ data: null, error: null, ...antwort }) });
  beforeEach(() => {
    github.mockClear();
    vi.stubGlobal("fetch", github);
    vi.stubGlobal("Deno", { env: { get: (name: string) => ({ GITHUB_ACTIONS_TOKEN: "geheim", GITHUB_REPO: "verein/seite" })[name] } });
    vi.spyOn(console, "error").mockImplementation(() => undefined);
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("beginnt das Anlegen sofort, wenn ein Vorschaubild fehlt", async () => {
    expect(await vorschauAnstossen(datenbank({ data: [{ path: "buch/a.jpg" }] }))).toEqual({ angestossen: true });
    expect(github.mock.calls.at(-1)![0]).toContain("/workflows/vorschaubilder.yml/dispatches");
  });

  it("startet ohne fehlendes Bild keinen Lauf", async () => {
    expect(await vorschauAnstossen(datenbank({ data: [] }))).toMatchObject({ angestossen: false });
    expect(github).not.toHaveBeenCalled();
  });

  it("lässt das Einlesen gelten, wenn Datenbank oder GitHub nicht antworten", async () => {
    expect(await vorschauAnstossen(datenbank({ error: new Error("weg") }))).toMatchObject({ angestossen: false });
    github.mockRejectedValueOnce(new Error("Zeit abgelaufen"));
    expect(await vorschauAnstossen(datenbank({ data: [{ path: "buch/a.jpg" }] }))).toMatchObject({ angestossen: false });
  });
});
