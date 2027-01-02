import type { SupabaseClient } from "./datenbank.ts";
import { uebersetzen, type Uebersetzbar } from "./deepl.ts";
import { Abweisung } from "./http.ts";
// @deno-types="./rahmentexte.d.mts"
import { RAHMENFELDER, rahmentexteSammeln } from "./rahmentexte.mjs";
// @deno-types="./seitentexte.d.mts"
import { bekannteUebersetzungen, seiteZerlegen, seiteZusammensetzen } from "./seitentexte.mjs";

/** Je Sprache: wie viele Texte übersetzt wurden, bei Seiten auch wie viele Zeichen. */
export type Bericht = Record<string, { texte: number; zeichen?: number }>;

/**
 * Übersetzt eine Seite und legt das Ergebnis als Fassung der Maschine ab.
 * Wer das darf, prüft der Aufrufer.
 *
 * @param optionen.nurGeaendertes Texte, deren Deutsch gleich geblieben ist, behalten ihre Übersetzung.
 */
export async function seiteUebersetzen(
  admin: SupabaseClient, pageId: string, sprachen: string[], schluessel: string,
  { wer, nurGeaendertes = false }: { wer: string; nurGeaendertes?: boolean },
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
    let bekannt = new Map<string, string>();
    if (nurGeaendertes) {
      const { data: bisher, error: fehler } = await admin.from("site_page_translations")
        .select("title, content, seo_title, seo_description, source").eq("page_id", pageId).eq("lang", sprache).maybeSingle();
      if (fehler) throw fehler;
      if (bisher?.source) bekannt = bekannteUebersetzungen(bisher, bisher.source as Record<string, string>);
    }
    const offen = texte.filter((t) => !bekannt.has(t.text));
    const uebersetzt = {
      ...Object.fromEntries(texte.filter((t) => bekannt.has(t.text)).map((t) => [t.schluessel, bekannt.get(t.text)!])),
      ...await uebersetzen(offen, sprache, schluessel),
    };
    const { zeile } = seiteZusammensetzen(deutsch, uebersetzt, original);
    const { error: fehler } = await admin.from("site_page_translations").upsert({
      page_id: seite.id,
      lang: sprache,
      ...zeile,
      source: original,
      is_machine: true,
      // Frisch aus dem aktuellen Deutschen: weder veraltet noch geprüft.
      is_stale: false,
      reviewed_at: null,
      reviewed_by: null,
      updated_by: wer,
    });
    if (fehler) throw new Error(`Übersetzung (${sprache}) nicht gespeichert: ${fehler.message}`);
    bericht[sprache] = { texte: offen.length, zeichen: offen.reduce((n, t) => n + t.text.length, 0) };
  }
  return bericht;
}

/**
 * Übersetzt von den kurzen Texten ausserhalb der Seiten, was fehlt oder veraltet ist.
 *
 * @param gemeint Nur Texte, deren Schlüssel („image:<platz>“) passt; ohne Angabe alle.
 */
export async function rahmenUebersetzen(
  admin: SupabaseClient, arten: string[], sprachen: string[], schluessel: string,
  gemeint: (schluessel: string) => boolean = () => true,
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
    .filter((z) => z.maschinell && gemeint(z.schluessel))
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
