import type { SupabaseClient } from "../_shared/datenbank.ts";
import { dienstzugang } from "../_shared/datenbank.ts";
import { SCHLUESSEL_FEHLT } from "../_shared/deepl.ts";
import type { Websitefahrschein } from "../_shared/fahrschein.ts";
import { Abweisung } from "../_shared/http.ts";
import { rahmenUebersetzen, seiteUebersetzen } from "../_shared/uebersetzung.ts";
// @deno-types="../_shared/seitentexte.d.mts"
import { seiteZerlegen, texteEinsetzen } from "../_shared/seitentexte.mjs";
import { pruefeSeitendaten } from "../mcp/eingaben.ts";

/*
 * Die neue Website füllen, solange Besucher sie noch nicht sehen: Bilder,
 * ganze Seiten und ihre Übersetzungen. Der Fahrschein kommt aus
 * `seitenentwurf_speichern` und gilt allein für Seiten unter `neu/…`.
 *
 *   PUT  ?bild=<platz>&titel=…&alt=…&breite=…&hoehe=…   die Datei
 *   PUT  ?seite=<adresse>                               { title, content, seo_title?, seo_description?, seo_type? }
 *   PUT  ?fassung=<adresse>&sprache=en                  { "<schlüssel>": "<Text>" }, nur die geänderten Texte
 *   PUT  ?rahmen&sprache=en                             { "image:<platz>": "<Text>" }
 *   GET  ?fassung=<adresse>&sprache=en                  [{ schluessel, deutsch, text }]
 *   POST ?uebersetzen=<adresse>[&alles]                 mit DeepL, sonst nur Geändertes
 *   POST ?uebersetzen                                   Bildbeschreibungen und Claim
 */

const ENDUNG: Record<string, string> = { "image/webp": "webp", "image/png": "png", "image/jpeg": "jpg" };
const MAX_BILD = 5 * 1024 * 1024;
const SPRACHEN = ["en", "fr"];
const ADRESSE = /^[a-z0-9-]+(\/[a-z0-9-]+)*$/;
const SEITENANGABEN = ["title", "content", "seo_title", "seo_description", "seo_type"];

function wirf(error: { message: string } | null): void {
  if (error) throw new Error(error.message);
}

async function seiteZu(db: SupabaseClient, adresse: string) {
  const { data, error } = await db.from("site_pages").select("id, title, content, seo_title, seo_description").eq("slug", `neu/${adresse}`).maybeSingle();
  wirf(error);
  if (!data) throw new Abweisung(`Eine vorbereitete Seite „${adresse}“ gibt es nicht.`, 404);
  return data;
}

async function fassungZu(db: SupabaseClient, seite: string, sprache: string) {
  const { data, error } = await db.from("site_page_translations").select("title, content, seo_title, seo_description").eq("page_id", seite).eq("lang", sprache).maybeSingle();
  wirf(error);
  if (!data) throw new Abweisung("Diese Seite ist noch nicht übersetzt.", 404);
  return data;
}

function spracheAus(angaben: URLSearchParams): string {
  const sprache = angaben.get("sprache") ?? "";
  if (!SPRACHEN.includes(sprache)) throw new Abweisung("Die Sprache fehlt (en oder fr).", 400);
  return sprache;
}

async function texteAus(req: Request): Promise<Record<string, string>> {
  const texte = await req.json().catch(() => null);
  if (!texte || typeof texte !== "object" || Array.isArray(texte) || !Object.values(texte).every((t) => typeof t === "string" && t.trim())) {
    throw new Abweisung("Erwartet werden Texte nach Schlüssel.", 400);
  }
  return texte as Record<string, string>;
}

async function legeBildAb(db: SupabaseClient, schein: Websitefahrschein, angaben: URLSearchParams, req: Request) {
  const platz = angaben.get("bild") ?? "";
  if (!/^neu-[a-z0-9-]+$/.test(platz)) throw new Abweisung("Ein Bildplatz der neuen Website beginnt mit „neu-“.", 400);
  const art = req.headers.get("Content-Type") ?? "";
  if (!ENDUNG[art]) throw new Abweisung("Erlaubt sind WebP, PNG und JPEG.", 415);
  if (Number(req.headers.get("Content-Length") ?? 0) > MAX_BILD) throw new Abweisung("Das Bild ist grösser als 5 MB.", 413);
  const bytes = new Uint8Array(await req.arrayBuffer());
  if (!bytes.byteLength || bytes.byteLength > MAX_BILD) throw new Abweisung("Das Bild ist leer oder grösser als 5 MB.", 413);
  const zahl = (name: string) => Math.round(Number(angaben.get(name))) || null;
  const pfad = `${schein.ordner}/${platz}.${ENDUNG[art]}`;
  const { error } = await db.storage.from("gallery").upload(pfad, bytes, { contentType: art, upsert: true, cacheControl: "604800" });
  wirf(error);
  wirf((await db.from("site_images").upsert({
    slot: platz, page: "Neue Website", design: "neu", storage_path: pfad,
    label: angaben.get("titel") || platz, alt_text: angaben.get("alt") ?? "",
    breite: zahl("breite"), hoehe: zahl("hoehe"), fassungen: [],
  }, { onConflict: "slot" })).error);
  return { abgelegt: pfad };
}

async function speichereSeite(db: SupabaseClient, adresse: string, req: Request) {
  if (!ADRESSE.test(adresse)) throw new Abweisung("Diese Adresse geht nicht.", 400);
  const angaben = await req.json().catch(() => null) as Record<string, unknown> | null;
  const problem = pruefeSeitendaten(angaben?.content);
  if (!angaben || typeof angaben.title !== "string" || problem) throw new Abweisung(problem ?? "Der Titel fehlt.", 400);
  const { data, error } = await db.from("site_pages").upsert({
    ...Object.fromEntries(SEITENANGABEN.filter((f) => f in angaben).map((f) => [f, angaben[f]])),
    slug: `neu/${adresse}`, design: "neu",
  }, { onConflict: "slug" }).select("id").single();
  wirf(error);
  // Ein älterer Entwurf läge im Editor sonst über diesem Stand.
  wirf((await db.from("site_page_drafts").delete().eq("page_id", data!.id)).error);
  return { gespeichert: adresse, id: data!.id };
}

async function korrigiereFassung(db: SupabaseClient, adresse: string, sprache: string, texte: Record<string, string>) {
  const seite = await seiteZu(db, adresse);
  const fassung = await fassungZu(db, seite.id, sprache);
  const { daten, eingesetzt, ausgelassen } = texteEinsetzen(fassung.content, texte);
  const kopf = Object.fromEntries(["title", "seo_title", "seo_description"].filter((f) => texte[`@${f}`]).map((f) => [f, texte[`@${f}`]]));
  wirf((await db.from("site_page_translations").update({ content: daten, ...kopf }).eq("page_id", seite.id).eq("lang", sprache)).error);
  return { eingesetzt: eingesetzt.length + Object.keys(kopf).length, ausgelassen: ausgelassen.filter((k) => !k.startsWith("@")) };
}

async function korrigiereRahmen(db: SupabaseClient, sprache: string, texte: Record<string, string>) {
  const zeilen = Object.entries(texte).map(([schluessel, value]) => {
    const [, kind, ref] = /^(image|settings):(.+)$/.exec(schluessel) ?? [];
    if (!kind || (kind === "image" ? !ref.startsWith("neu-") : ref !== "org_claim")) throw new Abweisung(`„${schluessel}“ gehört nicht zur neuen Website.`, 400);
    return { kind, ref, lang: sprache, value, is_machine: true, is_stale: false, reviewed_at: null };
  });
  wirf((await db.from("site_text_translations").upsert(zeilen)).error);
  return { eingesetzt: zeilen.length };
}

/** Führt einen Auftrag an die vorbereitete Website aus. */
export async function websiteFuellen(schein: Websitefahrschein, req: Request): Promise<unknown> {
  const angaben = new URL(req.url).searchParams;
  const db = dienstzugang();
  const { data, error } = await db.from("app_settings").select("website_design").eq("id", true).single();
  wirf(error);
  if (data!.website_design !== "bisher") throw new Abweisung("Die neue Website ist schon online. Änderungen gehen jetzt nur im Editor.", 409);

  const fassung = angaben.get("fassung");
  if (req.method === "GET" && fassung) {
    const seite = await seiteZu(db, fassung);
    const texte = new Map(seiteZerlegen(await fassungZu(db, seite.id, spracheAus(angaben))).map((t) => [t.schluessel, t.text]));
    return seiteZerlegen(seite).map((t) => ({ schluessel: t.schluessel, deutsch: t.text, text: texte.get(t.schluessel) ?? null }));
  }
  if (req.method === "PUT") {
    if (angaben.has("bild")) return await legeBildAb(db, schein, angaben, req);
    if (angaben.has("seite")) return await speichereSeite(db, angaben.get("seite")!, req);
    if (fassung) return await korrigiereFassung(db, fassung, spracheAus(angaben), await texteAus(req));
    if (angaben.has("rahmen")) return await korrigiereRahmen(db, spracheAus(angaben), await texteAus(req));
  }
  if (req.method === "POST" && angaben.has("uebersetzen")) {
    const schluessel = Deno.env.get("DEEPL_API_KEY") ?? "";
    if (!schluessel.trim()) throw new Abweisung(SCHLUESSEL_FEHLT, 409);
    const adresse = angaben.get("uebersetzen");
    if (!adresse) {
      return await rahmenUebersetzen(db, ["image", "settings"], SPRACHEN, schluessel, (k) => k.startsWith("image:neu-") || k === "settings:org_claim");
    }
    return await seiteUebersetzen(db, (await seiteZu(db, adresse)).id, SPRACHEN, schluessel, { wer: schein.wer, nurGeaendertes: !angaben.has("alles") });
  }
  throw new Abweisung("Diesen Auftrag gibt es nicht.", 400);
}
