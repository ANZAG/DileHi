// @vitest-environment node
import { generateKeyPairSync, verify } from "node:crypto";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { fahrscheinAdresse, fahrscheinPruefen } from "../../supabase/functions/_shared/fahrschein";
import {
  abholAdresse, abholAuftrag, CHUNK, hochladeAdresse, hochladeAuftrag, ohneTempauth, quellenZiel, stueckHochladen, wirdDurchgereicht,
} from "../../supabase/functions/_shared/sharepoint";
import { freigabeLesen } from "../../supabase/functions/_shared/sharepointProbe";
import { ladeInStuecken } from "@/lib/sharePointFiles";

const ablage = vi.hoisted(() => ({ antrag: null as Record<string, unknown> | null, register: [] as string[] }));
vi.mock("../../supabase/functions/_shared/datenbank.ts", () => ({
  dienstzugang: () => ({
    from: (tabelle: string) => {
      let gesucht = "";
      const frage = {
        select: () => frage,
        eq: (_: string, wert: string) => { gesucht = wert; return frage; },
        in: () => frage,
        maybeSingle: async () => ({
          data: tabelle === "library_requests" ? ablage.antrag : ablage.register.includes(gesucht) ? { id: gesucht } : null, error: null,
        }),
      };
      return frage;
    },
  }),
}));

/**
 * Dateien aus SharePoint ohne Microsofts offene Adressen: Der Browser bekommt
 * eine unterschriebene Adresse der Funktion `datei`, die Schlüssel bleiben auf
 * dem Server.
 */

// Als Variable: Die Funktion lädt ihre Pakete über Adressen, die nur Deno kennt; tsc soll ihr nicht folgen.
const DATEI = "../../supabase/functions/datei/index.ts";
const ZIEL = { siteId: "s", siteName: "Ablage", driveId: "b!abc", driveName: "Dokumente" };
const { privateKey, publicKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
const ZERTIFIKAT = `abdruck.${privateKey.export({ type: "pkcs8", format: "der" }).toString("base64")}`;
const SITZUNG = "https://verein.sharepoint.com/_api/v2.0/drives/b/items/x/uploadSession?guid='1'&tempauth=v1.geheim&dc=0";

let umgebung: Record<string, string>;
let bearbeite: (req: Request) => Promise<Response>;
type Anfrage = { url: string; init: RequestInit & { headers?: Record<string, string> } };
let anfragen: Anfrage[];
let antworten: (a: Anfrage) => Response | undefined;

beforeAll(async () => {
  vi.stubGlobal("Deno", {
    env: { get: (name: string) => umgebung[name] },
    serve: (f: typeof bearbeite) => { bearbeite = f; },
  });
  await import(/* @vite-ignore */ DATEI);
});
afterAll(() => vi.unstubAllGlobals());

beforeEach(() => {
  umgebung = {
    SUPABASE_URL: "https://probe.supabase.co", SUPABASE_SERVICE_ROLE_KEY: "dienst", MS_TENANT_ID: "mandant",
    SHAREPOINT_CLIENT_ID: "app", SHAREPOINT_CLIENT_SECRET: "geheim", SHAREPOINT_DURCHREICHEN: "ja",
  };
  anfragen = [];
  antworten = () => undefined;
  vi.stubGlobal("fetch", vi.fn(async (url: string, init: Anfrage["init"] = {}) => {
    const a = { url: String(url), init };
    anfragen.push(a);
    if (a.url.includes("login.microsoftonline.com")) {
      const wofuer = new URLSearchParams(String(init.body)).get("scope")!.includes("graph") ? "graph" : "sharepoint";
      return Response.json({ access_token: `zugang-${wofuer}`, expires_in: 3600 });
    }
    return antworten(a) ?? new Response("{}", { status: 404 });
  }));
});
afterEach(() => vi.useRealTimers());

const beiMicrosoft = () => anfragen.filter((a) => !a.url.includes("login."));
const aufruf = (adresse: string, init: RequestInit = {}) => bearbeite(new Request(adresse, init));

describe("Umstellung", () => {
  it("geschieht Ende März 2027 von selbst", () => {
    delete umgebung.SHAREPOINT_DURCHREICHEN;
    vi.useFakeTimers({ now: new Date("2027-03-29T12:00:00Z") });
    expect(wirdDurchgereicht()).toBe(false);
    vi.setSystemTime(new Date("2027-03-31T12:00:00Z"));
    expect(wirdDurchgereicht()).toBe(true);
  });

  it("lässt vorher alles direkt bei Microsoft", async () => {
    umgebung.SHAREPOINT_DURCHREICHEN = "nein";
    vi.useFakeTimers({ now: new Date("2027-01-05T12:00:00Z") });
    antworten = () => Response.json({ uploadUrl: SITZUNG });
    const item = { id: "1", name: "a.pdf", "@microsoft.graph.downloadUrl": "https://verein.sharepoint.com/abholen?tempauth=x" };
    expect(await abholAdresse(ZIEL, item)).toBe(item["@microsoft.graph.downloadUrl"]);
    expect(await abholAuftrag(ZIEL, item)).toEqual({ url: item["@microsoft.graph.downloadUrl"] });
    expect(await hochladeAdresse(quellenZiel(ZIEL, "wk1", "a.pdf"))).toBe(SITZUNG);
    expect(await hochladeAuftrag(quellenZiel(ZIEL, "wk1", "a.pdf"))).toEqual({ uploadUrl: SITZUNG });
  });
});

describe("Fahrschein", () => {
  const schein = { art: "lesen", drive: "d", item: "i" } as const;
  const text = async (jetzt?: number) => new URL(await fahrscheinAdresse(schein, jetzt)).searchParams.get("schein")!;

  it("gilt mindestens eine und höchstens vier Stunden", async () => {
    const jetzt = Date.parse("2027-04-02T10:59:00Z");
    const t = await text(jetzt);
    expect(await fahrscheinPruefen(t, jetzt + 59 * 60_000)).toMatchObject(schein);
    expect(await fahrscheinPruefen(t, jetzt + 4 * 3_600_000)).toBeNull();
  });

  it("bleibt eine Weile derselbe, damit der Browser Bilder nicht neu lädt", async () => {
    const jetzt = Date.parse("2027-04-02T09:05:00Z");
    expect(await text(jetzt)).toBe(await text(jetzt + 8 * 60_000));
  });

  it("lässt sich weder ändern noch mit fremdem Schlüssel ausstellen", async () => {
    const [inhalt, unterschrift] = (await text()).split(".");
    const anderer = Buffer.from(Buffer.from(inhalt, "base64url").toString().replace('"i"', '"j"')).toString("base64url");
    expect(await fahrscheinPruefen(`${anderer}.${unterschrift}`)).toBeNull();
    umgebung.SUPABASE_SERVICE_ROLE_KEY = "fremd";
    expect(await fahrscheinPruefen(`${inhalt}.${unterschrift}`)).toBeNull();
    for (const t of [null, "", "x", "x.y", inhalt]) expect(await fahrscheinPruefen(t)).toBeNull();
  });
});

describe("Abholen", () => {
  it("reicht einen Ausschnitt durch, ohne den Zugang zu zeigen", async () => {
    const adresse = (await abholAdresse(ZIEL, { id: "17", name: "Codex.pdf", eTag: "v3" }))!;
    antworten = () => new Response("abc", {
      status: 206, headers: { "Content-Type": "application/pdf", "Content-Range": "bytes 5-7/99", "Accept-Ranges": "bytes", "Content-Length": "3" },
    });
    const antwort = await aufruf(adresse, { headers: { Range: "bytes=5-7" } });
    expect(antwort.status).toBe(206);
    expect(await antwort.text()).toBe("abc");
    expect(antwort.headers.get("Content-Range")).toBe("bytes 5-7/99");
    expect(antwort.headers.get("Content-Disposition")).toBe("inline");
    const [frage] = beiMicrosoft();
    expect(frage.url).toBe("https://graph.microsoft.com/v1.0/drives/b!abc/items/17/content");
    expect(frage.init.headers).toMatchObject({ Authorization: "Bearer zugang-graph", Range: "bytes=5-7" });
    expect(adresse + JSON.stringify([...antwort.headers])).not.toContain("zugang");
  });

  it("nimmt das ganze Bild, wenn es keine Vorschau gibt", async () => {
    const adresse = await fahrscheinAdresse({ art: "lesen", drive: "d", item: "b", vorschau: true });
    antworten = ({ url }) => (url.endsWith("/items/b/content") ? new Response("bild", { headers: { "Content-Type": "image/jpeg" } }) : undefined);
    expect(await (await aufruf(adresse)).text()).toBe("bild");
    expect(beiMicrosoft()[0].url).toContain("/items/b/thumbnails/0/large/content");
  });

  it("gibt eine Webseite nur zum Speichern heraus", async () => {
    antworten = () => new Response("<script>", { headers: { "Content-Type": "text/html" } });
    const antwort = await aufruf((await abholAdresse(ZIEL, { id: "1", name: "x.html" }))!);
    expect(antwort.headers.get("Content-Type")).toBe("application/octet-stream");
    expect(antwort.headers.get("Content-Disposition")).toBe("attachment");
  });

  it("weist ohne gültigen Fahrschein ab und lässt Lesen nicht zum Schreiben werden", async () => {
    expect((await aufruf("https://probe.supabase.co/functions/v1/datei?schein=a.b")).status).toBe(403);
    const lesen = (await abholAdresse(ZIEL, { id: "1", name: "x" }))!;
    expect((await aufruf(lesen, { method: "PUT", body: "x" })).status).toBe(405);
    expect(beiMicrosoft()).toEqual([]);
  });
});

describe("Hochladen", () => {
  const stueck = (adresse: string, bytes: number, bereich: string) =>
    aufruf(adresse, { method: "PUT", body: new Uint8Array(bytes), headers: { "Content-Range": bereich } });

  it("geht bis 10 MB ohne Sitzung und ohne Zertifikat", async () => {
    const adresse = await hochladeAdresse(quellenZiel(ZIEL, "wk1", "Brief.pdf"), 5);
    antworten = () => Response.json({ id: "N", name: "Brief.pdf", size: 5, geheim: 1 }, { status: 201 });
    const antwort = await stueck(adresse, 5, "bytes 0-4/5");
    expect(antwort.status).toBe(201);
    expect(await antwort.json()).toEqual({ id: "N", name: "Brief.pdf", size: 5 });
    const [frage] = beiMicrosoft();
    expect(frage.url).toMatch(/root:\/Quellensammlung\/wk1\/\d+_Brief\.pdf:\/content\?@microsoft\.graph\.conflictBehavior=rename$/);
  });

  it("sagt ohne Zertifikat gleich, wohin mit einer grossen Datei", async () => {
    await expect(hochladeAdresse(quellenZiel(ZIEL, "wk1", "Codex.pdf"), CHUNK + 1)).rejects.toThrow(/Posteingang/);
  });

  it("nennt eine fehlende Berechtigung und versucht es nach der Zustimmung neu", async () => {
    umgebung.SHAREPOINT_ZERTIFIKAT = ZERTIFIKAT;
    const sitzung = "https://ohne-rechte.sharepoint.com/sitzung";
    const zugang = (inhalt: object) => `k.${Buffer.from(JSON.stringify(inhalt)).toString("base64url")}.u`;
    let rechte: object = {};
    vi.stubGlobal("fetch", vi.fn(async (url: string) =>
      url.includes("login.") ? Response.json({ access_token: zugang(rechte), expires_in: 3600 }) : new Response(null, { status: 202 })));
    await expect(stueckHochladen(sitzung, "bytes 0-0/1", new Uint8Array(1))).rejects.toThrow("Sites.Selected");
    rechte = { roles: ["Sites.Selected"] };
    expect((await stueckHochladen(sitzung, "bytes 0-0/1", new Uint8Array(1))).status).toBe(202);
  });

  it("reicht grosse Dateien stückweise weiter, ausgewiesen mit dem Zertifikat", async () => {
    umgebung.SHAREPOINT_ZERTIFIKAT = ZERTIFIKAT;
    antworten = ({ url }) => (url.endsWith("/createUploadSession") ? Response.json({ uploadUrl: SITZUNG }) : new Response("{}", { status: 202 }));
    const gesamt = CHUNK + 1;
    const adresse = await hochladeAdresse(quellenZiel(ZIEL, "wk1", "Codex.pdf"), gesamt);
    expect((await stueck(adresse, CHUNK, `bytes 0-${CHUNK - 1}/${gesamt}`)).status).toBe(202);

    const weiter = beiMicrosoft().find((a) => a.init.method === "PUT")!;
    expect(weiter.url).toBe("https://verein.sharepoint.com/_api/v2.0/drives/b/items/x/uploadSession?guid='1'&dc=0");
    expect(weiter.init.headers).toMatchObject({ Authorization: "Bearer zugang-sharepoint" });

    const anmeldung = anfragen.map((a) => new URLSearchParams(String(a.init.body))).find((p) => p.has("client_assertion"))!;
    expect(anmeldung.get("scope")).toBe("https://verein.sharepoint.com/.default");
    const [kopf, inhalt, unterschrift] = anmeldung.get("client_assertion")!.split(".");
    expect(JSON.parse(Buffer.from(kopf, "base64url").toString())).toMatchObject({ alg: "PS256", "x5t#S256": "abdruck" });
    expect(verify("sha256", Buffer.from(`${kopf}.${inhalt}`), { key: publicKey, padding: 6, saltLength: 32 }, Buffer.from(unterschrift, "base64url"))).toBe(true);
  });

  it("nimmt nur an, was angekündigt war", async () => {
    const adresse = await hochladeAdresse(quellenZiel(ZIEL, "wk1", "a.pdf"), 5);
    expect((await stueck(adresse, 4, "bytes 0-4/5")).status).toBe(400);
    expect((await stueck(adresse, 5, "bytes 0-9/5")).status).toBe(400);
    expect((await stueck(adresse, 5, "bytes 0-4/50")).status).toBe(409);
    expect(beiMicrosoft()).toEqual([]);
  });

  it("nimmt der Adresse nur die eingebaute Anmeldung", () => {
    expect(ohneTempauth("https://x/y?tempauth=a")).toBe("https://x/y");
    expect(ohneTempauth("https://x/y?a=1&tempauth=b")).toBe("https://x/y?a=1");
    expect(ohneTempauth("https://x/y?a='1'")).toBe("https://x/y?a='1'");
  });
});

describe("Grosse Datei im Browser", () => {
  it("setzt die Ausschnitte zusammen und wiederholt einen abgerissenen", async () => {
    vi.useFakeTimers();
    const gesamt = CHUNK + 3;
    let gestoert = false;
    const holen = vi.fn(async (_: unknown, init?: RequestInit) => {
      const [von, bis] = /(\d+)-(\d+)/.exec((init!.headers as Record<string, string>).Range)!.slice(1).map(Number);
      if (von > 0 && !gestoert) { gestoert = true; return new Response("a", { status: 206 }); }
      return new Response(new Uint8Array(bis - von + 1), { status: 206 });
    });
    const anteile: number[] = [];
    const laeuft = ladeInStuecken("https://x", gesamt, "application/pdf", (a) => anteile.push(a), holen as unknown as typeof fetch);
    await vi.runAllTimersAsync();
    const blob = await laeuft;
    expect([blob.size, blob.type, holen.mock.calls.length, anteile.at(-1)]).toEqual([gesamt, "application/pdf", 3, 1]);
  });
});

describe("Freigabe der Website", () => {
  const eintrag = (id: string, app: string) => ({ id, grantedToIdentitiesV2: [{ application: { id: app } }] });

  it("nennt nur die Rollen der eigenen App", async () => {
    antworten = ({ url }) => Response.json(
      url.endsWith("/permissions") ? { value: [eintrag("1", "fremd"), eintrag("2", "APP")] } : { id: "2", roles: ["write"] });
    expect(await freigabeLesen(ZIEL)).toEqual({ website: "Ablage", rollen: ["write"] });
  });

  it("unterscheidet „keine Freigabe“ von „nicht lesbar“", async () => {
    antworten = () => Response.json({ value: [eintrag("1", "fremd")] });
    expect(await freigabeLesen(ZIEL)).toEqual({ website: "Ablage", rollen: [] });
    antworten = () => Response.json({ error: { message: "Access denied" } }, { status: 403 });
    expect((await freigabeLesen(ZIEL)).fehler).toContain("Access denied");
  });
});

describe("Ablegen für die Bücherwerkstatt", () => {
  const adresse = () => fahrscheinAdresse({ art: "band", drive: "b!abc", ordner: "Bibliothek", antrag: "a1" });
  const lege = async (pfad: string, inhalt: BodyInit = "x") => aufruf(`${await adresse()}&pfad=${encodeURIComponent(pfad)}`, { method: "PUT", body: inhalt });

  beforeEach(() => {
    ablage.antrag = { presentation_id: "TISCH", plate_id: null };
    ablage.register = ["alt"];
    antworten = () => Response.json({ id: "neu" });
  });

  it("legt die Datei an ihren Platz und ersetzt eine vorhandene", async () => {
    expect((await lege("karten/TISCH/TISCH-0001.md")).status).toBe(200);
    expect(beiMicrosoft()).toHaveLength(1);
    expect(beiMicrosoft()[0].url).toContain("/drives/b!abc/root:/Bibliothek/karten/TISCH/TISCH-0001.md:/content");
    expect(beiMicrosoft()[0].url).toContain("replace");
  });

  it("rührt fremde Bände und bekannte Quellen nicht an", async () => {
    expect((await lege("karten/ZEB/ZEB-0001.md")).status).toBe(400);
    expect((await lege("quellen/alt.md")).status).toBe(409);
    expect((await lege("quellen/neu.md")).status).toBe(200);
    expect(beiMicrosoft()).toHaveLength(1);
  });

  it("endet, sobald der Antrag nicht mehr in Arbeit ist", async () => {
    ablage.antrag = null;
    expect((await lege("darstellungen/TISCH.md")).status).toBe(409);
    expect(beiMicrosoft()).toEqual([]);
  });

  it("nimmt nichts Leeres und gibt nichts heraus", async () => {
    expect((await lege("darstellungen/TISCH.md", "")).status).toBe(413);
    expect((await aufruf(await adresse())).status).toBe(405);
    expect(beiMicrosoft()).toEqual([]);
  });
});
