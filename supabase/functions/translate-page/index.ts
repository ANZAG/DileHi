import { SCHLUESSEL_FEHLT, uebersetzen, type Uebersetzbar } from "../_shared/deepl.ts";
// @deno-types="../_shared/seitentexte.d.mts"
import { seiteZerlegen, seiteZusammensetzen } from "../_shared/seitentexte.mjs";
// @deno-types="../_shared/rahmentexte.d.mts"
import { RAHMENARTEN, RAHMENFELDER, rahmentexteSammeln } from "../_shared/rahmentexte.mjs";
import { Abweisung, bediene, json } from "../_shared/http.ts";
import { angemeldet, hatEinesDerRechte } from "../_shared/authz.ts";
import type { SupabaseClient } from "../_shared/datenbank.ts";

/**
 * Übersetzt eine Seite – oder Menü und Rahmentexte – aus dem Deutschen ins
 * Englische und Französische und legt das Ergebnis als Entwurf der Maschine ab
 * (is_machine). Durchsehen und für gut befinden muss es ein Mensch, in der
 * Seitenverwaltung.
 *
 * Aufruf (angemeldet, mit dem Recht, Seiten zu bearbeiten):
 *   { art: "seite",  pageId: "<uuid>", sprachen?: ["en", "fr"] }
 *   { art: "rahmen", arten?: ["menu", "source", …], sprachen?: ["en", "fr"] }
 *
 * „rahmen" meint die kurzen Texte ausserhalb der Seiten: Menüpunkte,
 * Untertitel und Fuss, Bildbeschreibungen, Besucherhinweise, Quellen
 * (_shared/rahmentexte.mjs). Literaturangaben unter den Quellen lässt die
 * Maschine stehen.
 *
 * Als Funktion und nicht im Browser, weil der DeepL-Schlüssel sonst in jedem
 * Browser stünde. Er liegt als Geheimnis DEEPL_API_KEY bei Supabase; fehlt
 * er, sagt die Funktion das – übersetzen lässt sich dann weiter von Hand.
 */

const SPRACHEN = ["en", "fr"];

bediene("translate-page", async (req) => {
  const { user, admin } = await angemeldet(req);

  const body = (await req.json().catch(() => null)) as { art?: unknown; pageId?: unknown; sprachen?: unknown; arten?: unknown } | null;
  const art = body?.art === "rahmen" ? "rahmen" : "seite";
  const gewuenscht = Array.isArray(body?.sprachen) ? body.sprachen.filter((s): s is string => typeof s === "string") : SPRACHEN;
  const sprachen = SPRACHEN.filter((s) => gewuenscht.includes(s));
  if (sprachen.length === 0) throw new Abweisung("Keine gültige Zielsprache angegeben (en, fr).", 400);

  // Dieselben Rechte wie beim Schreiben von Hand (Policies der Tabellen).
  // Bei den kurzen Texten je Art: Wer nur die Quellen pflegt, übersetzt nur
  // die Quellen (site_text_translation_editable in der Datenbank).
  const gewuenschteArten = Array.isArray(body?.arten) ? body.arten.filter((a): a is string => typeof a === "string") : null;
  const arten: string[] = [];
  if (art === "rahmen") {
    const alles = await hatEinesDerRechte(admin, user.id, ["site.layout_edit"]);
    for (const a of RAHMENARTEN) {
      if (gewuenschteArten && !gewuenschteArten.includes(a.art)) continue;
      if (alles || (a.recht && await hatEinesDerRechte(admin, user.id, [a.recht]))) arten.push(a.art);
    }
    if (arten.length === 0) throw new Abweisung("Keine Berechtigung, diese Texte zu ändern");
  } else if (!(await hatEinesDerRechte(admin, user.id, ["site.content_edit", "site.layout_edit"]))) {
    throw new Abweisung("Keine Berechtigung, Seiten zu bearbeiten");
  }

  // Erst nach der Anmeldung: Ob ein Schlüssel hinterlegt ist, geht
  // Unbefugte nichts an.
  const schluessel = Deno.env.get("DEEPL_API_KEY") ?? "";
  if (!schluessel.trim()) throw new Abweisung(SCHLUESSEL_FEHLT, 409);

  if (art === "rahmen") return json({ ok: true, sprachen: await rahmenUebersetzen(admin, arten, sprachen, schluessel) });
  if (typeof body?.pageId !== "string" || !body.pageId) throw new Abweisung("pageId erforderlich", 400);
  return json({ ok: true, sprachen: await seiteUebersetzen(admin, body.pageId, sprachen, schluessel, user.id) });
});

/** Je Sprache: wie viele Texte übersetzt wurden, bei Seiten auch wie viele Zeichen. */
type Bericht = Record<string, { texte: number; zeichen?: number }>;

async function seiteUebersetzen(
  admin: SupabaseClient, pageId: string, sprachen: string[], schluessel: string, userId: string,
): Promise<Bericht> {
  const { data: seite, error } = await admin
    .from("site_pages")
    .select("id, title, content, seo_title, seo_description, site_page_drafts(content)")
    .eq("id", pageId)
    .maybeSingle();
  if (error) throw error;
  if (!seite) throw new Abweisung("Diese Seite gibt es nicht.", 404);

  // Übersetzt wird, was online steht. Eine Seite, die noch nie
  // veröffentlicht wurde, hat nur ihren Entwurf.
  const entwurf = seite.site_page_drafts as unknown as { content: unknown } | null;
  const deutsch = { ...seite, content: seite.content ?? entwurf?.content };
  const texte = seiteZerlegen(deutsch) as Uebersetzbar[];
  const original = Object.fromEntries(texte.map((t) => [t.schluessel, t.text]));
  const bericht: Bericht = {};

  for (const sprache of sprachen) {
    const uebersetzt = await uebersetzen(texte, sprache, schluessel);
    const { zeile } = seiteZusammensetzen(deutsch, uebersetzt, original);
    const { error: fehler } = await admin.from("site_page_translations").upsert({
      page_id: seite.id,
      lang: sprache,
      ...zeile,
      is_machine: true,
      // Frisch aus dem aktuellen Deutschen: weder veraltet noch geprüft.
      is_stale: false,
      reviewed_at: null,
      reviewed_by: null,
      updated_by: userId,
    });
    if (fehler) throw new Error(`Übersetzung (${sprache}) nicht gespeichert: ${fehler.message}`);
    bericht[sprache] = { texte: texte.length, zeichen: texte.reduce((n, t) => n + t.text.length, 0) };
  }
  return bericht;
}

/** Übersetzt die kurzen Texte ausserhalb der Seiten. */
async function rahmenUebersetzen(
  admin: SupabaseClient, arten: string[], sprachen: string[], schluessel: string,
): Promise<Bericht> {
  const will = (a: string) => arten.includes(a);
  const nichts = { data: [], error: null };
  const [menue, angaben, bilder, galerie, besucher, quellen] = await Promise.all([
    will("menu") ? admin.from("site_menu").select("id, label") : nichts,
    will("settings") ? admin.from("app_settings").select(RAHMENFELDER.join(", ")).eq("id", true).maybeSingle() : { data: null, error: null },
    will("image") ? admin.from("site_images").select("slot, label, alt_text") : nichts,
    will("gallery") ? admin.from("gallery_images").select("id, alt_text, epoch") : nichts,
    will("visitor") ? admin.from("epoch_visitor_items").select("id, text, epoch") : nichts,
    will("source") ? admin.from("epoch_sources").select("id, text, epoch") : nichts,
  ]);
  for (const { error } of [menue, angaben, bilder, galerie, besucher, quellen]) if (error) throw error;

  // Literaturangaben bleiben stehen (`maschinell` in rahmentexte.mjs).
  const texte: Uebersetzbar[] = rahmentexteSammeln({
    menue: menue.data,
    marke: angaben.data as Record<string, unknown> | null,
    bilder: bilder.data,
    galerie: galerie.data,
    besucher: besucher.data,
    quellen: quellen.data,
  })
    .filter((z) => z.maschinell)
    .map((z) => ({ schluessel: z.schluessel, art: "text" as const, text: z.text }));

  const bericht: Bericht = {};
  for (const sprache of sprachen) {
    // Nur, was fehlt oder veraltet ist: Korrekturen von Hand bleiben, und
    // nicht jeder Klick kostet erneut das Zeichenkontingent bei DeepL.
    const { data: vorhanden, error: fehler } = await admin
      .from("site_text_translations").select("kind, ref, is_stale").eq("lang", sprache);
    if (fehler) throw fehler;
    const bleibt = new Set(
      (vorhanden ?? [])
        .filter((z: { is_stale: boolean }) => !z.is_stale)
        .map((z: { kind: string; ref: string }) => `${z.kind}:${z.ref}`),
    );
    const offen = texte.filter((t) => !bleibt.has(t.schluessel));
    const uebersetzt = await uebersetzen(offen, sprache, schluessel);
    const zeilen = Object.entries(uebersetzt).map(([schluesselwort, value]) => {
      const trenner = schluesselwort.indexOf(":");
      return {
        kind: schluesselwort.slice(0, trenner),
        ref: schluesselwort.slice(trenner + 1),
        lang: sprache,
        value,
        is_machine: true,
        is_stale: false,
        reviewed_at: null,
      };
    });
    if (zeilen.length > 0) {
      const { error: schreibfehler } = await admin.from("site_text_translations").upsert(zeilen);
      if (schreibfehler) throw new Error(`Texte (${sprache}) nicht gespeichert: ${schreibfehler.message}`);
    }
    bericht[sprache] = { texte: zeilen.length };
  }
  return bericht;
}
