import type { Data } from "@puckeditor/core";
import { supabase } from "@/integrations/supabase/client";
import { invokeFunction } from "@/lib/functionError";
import { alsJson, ausJson } from "@/lib/json";
import type { Tables } from "@/integrations/supabase/types";
import { kurzname } from "@/lib/kurzname";
import { istAbgelegt, VORSILBE_BISHER, VORSILBE_NEU } from "@/lib/websiteUmstieg";

/**
 * Datenzugriff für die Seiten des Baukastens.
 *
 * Die Schlüssel dazu stehen bei der Website (`websiteSchluessel.seiten()`,
 * `.seite(id)`); die Sprachfassungen in `daten/sprachen.ts`.
 *
 * Der Inhalt einer Seite ist eine JSON-Spalte, deren Form der Editor vorgibt
 * (`Data`). Die Zusicherungen dafür stehen gebündelt hier, damit sie nicht
 * durch alle Komponenten wandern.
 */

export interface SitePage {
  id: string;
  slug: string;
  title: string;
  content: Data | null;
  seo_description: string | null;
  seo_image_path: string | null;
  /** Titel in der Trefferliste. Leer = „Seitenname – Kurzname des Vereins“. */
  seo_title: string | null;
  /** Strukturierte Daten: keine | organisation | artikel. */
  seo_type: string;
  noindex: boolean;
  is_published: boolean;
  is_system: boolean;
  /** Zu welcher Fassung der Website die Seite gehört: „bisher“ oder „neu“; leer = zu beiden. */
  design?: string | null;
  published_at: string | null;
  updated_at: string;
}

/** Eine Seite, wie der Editor sie braucht. */
export interface SeiteMitEntwurf extends SitePage {
  /** Der noch nicht veröffentlichte Stand; `null`, wenn es keinen gibt oder das Recht dazu fehlt. */
  entwurf: Data | null;
}

/** Eine Zeile aus `site_pages`; der Inhalt ist JSON in der Form des Editors. */
const alsSeite = (z: Tables<"site_pages">): SitePage => ({
  ...z,
  content: ausJson<Data | null>(z.content),
});

/** Eine leere Seite – kein null, damit der Editor immer etwas zu zeigen hat. */
export const LEERE_SEITE: Data = { content: [], root: {} };

async function ladeAlleSeiten(): Promise<SitePage[]> {
  const { data, error } = await supabase.from("site_pages").select("*").order("title");
  if (error) throw error;
  return (data ?? []).map(alsSeite);
}

/** Die Seiten der geltenden Website, samt Entwürfen. */
export const ladeSeiten = async () => (await ladeAlleSeiten()).filter((s) => !istAbgelegt(s.slug));

/** Die Seiten der Website, die Besucher gerade nicht sehen: der vorbereiteten oder der bisherigen. */
export const ladeAbgelegteSeiten = async () => (await ladeAlleSeiten()).filter((s) => istAbgelegt(s.slug));

export async function ladeSeiteNachAdresse(slug: string): Promise<SitePage | null> {
  const { data, error } = await supabase.from("site_pages").select("*").eq("slug", slug).maybeSingle();
  if (error) throw error;
  if (data) return alsSeite(data);

  // Rueckfall auf die Adresse „…-neu“, solange die Migration 20260909220000
  // nicht ueberall eingespielt ist – sonst liefe die Seite ins Leere.
  const { data: alt, error: altFehler } = await supabase
    .from("site_pages")
    .select("*")
    .eq("slug", `${slug}-neu`)
    .maybeSingle();
  if (altFehler) throw altFehler;
  return alt ? alsSeite(alt) : null;
}

/** Eine Seite samt Entwurf, für den Editor. */
export async function ladeSeite(id: string): Promise<SeiteMitEntwurf | null> {
  const { data, error } = await supabase
    .from("site_pages")
    .select("*, site_page_drafts(content)")
    .eq("id", id)
    .maybeSingle();
  if (error) throw error;
  if (!data) return null;
  const { site_page_drafts: entwurf, ...zeile } = data;
  return { ...alsSeite(zeile), entwurf: entwurf ? ausJson<Data>(entwurf.content) : null };
}

/**
 * Zwischenstand sichern, ohne zu veröffentlichen.
 *
 * Wer eine Seite umbaut, soll sie in Ruhe umbauen können, ohne dass Besucher
 * dabei zusehen. Der Entwurf liegt in einer eigenen Tabelle: Eine
 * veröffentlichte Zeile in `site_pages` liest jeder Besucher ganz.
 */
export async function sichereEntwurf(id: string, content: Data) {
  const { error } = await supabase.from("site_page_drafts").upsert({ page_id: id, content: alsJson(content) });
  if (error) throw error;
}

/**
 * Macht einen Stand gültig und löscht den Entwurf.
 *
 * @param abgelegt Die Seite gehört zur Website, die Besucher gerade nicht
 *                 sehen: Der Stand gilt dort, online geht dabei nichts.
 */
export async function veroeffentlicheSeite(id: string, content: Data, abgelegt = false) {
  const { error } = await supabase
    .from("site_pages")
    .update({ content, ...(!abgelegt && { is_published: true, published_at: new Date().toISOString() }) })
    .eq("id", id);
  if (error) throw error;
  // Sonst zeigte der Editor beim nächsten Öffnen wieder den überholten Entwurf.
  const { error: entwurfFehler } = await supabase.from("site_page_drafts").delete().eq("page_id", id);
  if (entwurfFehler) throw entwurfFehler;
}

export async function nimmSeiteZurueck(id: string) {
  const { error } = await supabase.from("site_pages").update({ is_published: false }).eq("id", id);
  if (error) throw error;
}

/** Eine abgelöste Fassung oder eine gelöschte Seite aus `site_page_versions`. */
export interface Seitenfassung {
  id: string;
  page_id: string;
  slug: string;
  title: string;
  content: Data;
  /** „published“: ein früherer Stand; „deleted“: die Seite selbst ist gelöscht. */
  kind: "published" | "deleted";
  /** Seit wann diese Fassung online war. */
  valid_from: string;
  /** Wann sie abgelöst oder die Seite gelöscht wurde. */
  created_at: string;
}

const alsFassung = (z: Tables<"site_page_versions">): Seitenfassung => ({
  ...z,
  content: ausJson<Data>(z.content),
  kind: z.kind === "deleted" ? "deleted" : "published",
});

/** Die früheren Fassungen einer Seite, die neueste zuerst. */
export async function ladeFassungen(seitenId: string): Promise<Seitenfassung[]> {
  const { data, error } = await supabase
    .from("site_page_versions")
    .select("*")
    .eq("page_id", seitenId)
    .eq("kind", "published")
    .order("created_at", { ascending: false });
  if (error) throw error;
  return (data ?? []).map(alsFassung);
}

/** Gelöschte Seiten, die sich zurückholen lassen, die zuletzt gelöschte zuerst. */
export async function ladeGeloeschteSeiten(): Promise<Seitenfassung[]> {
  const { data, error } = await supabase
    .from("site_page_versions")
    .select("*")
    .eq("kind", "deleted")
    .order("created_at", { ascending: false });
  if (error) throw error;
  return (data ?? []).map(alsFassung);
}

/**
 * Legt eine gelöschte Seite als Entwurf wieder an.
 *
 * @returns Die Kennung der Seite – dieselbe wie vor dem Löschen.
 */
export async function holeSeiteZurueck(fassungId: string): Promise<string> {
  const { data, error } = await supabase.rpc("restore_deleted_page", { _version_id: fassungId });
  if (error) throw new Error(uebersetzeFehler(error.message));
  return data;
}

export async function legeSeiteAn(input: { slug: string; title: string }) {
  const { data, error } = await supabase
    .from("site_pages")
    .insert({
      slug: input.slug,
      title: input.title,
      is_published: false,
    })
    .select()
    .single();
  if (error) throw new Error(uebersetzeFehler(error.message));
  return alsSeite(data);
}

export async function aendereSeitenangaben(
  id: string,
  patch: Partial<Pick<SitePage, "title" | "slug" | "seo_description" | "noindex" | "seo_title" | "seo_type">>
) {
  const { error } = await supabase.from("site_pages").update(patch).eq("id", id);
  if (error) throw new Error(uebersetzeFehler(error.message));
}

export async function loescheSeite(id: string) {
  const { error } = await supabase.from("site_pages").delete().eq("id", id);
  if (error) throw error;
}

/** Aus einem Titel eine lesbare Adresse machen. */
export const slugify = (text: string) => kurzname(text, { laenge: 80, mitPfad: true }) || "seite";

function uebersetzeFehler(message: string): string {
  // Der Unique-Index auf slug meldet sich technisch – hier steht, was zu tun ist.
  if (message.includes("site_pages_slug_key") || message.includes("duplicate key")) {
    return "Diese Adresse gibt es schon. Wähle eine andere.";
  }
  return message;
}

/** Adresse und Titel aller Seiten, nach Titel – für Verweise aus Knöpfen und Karten. */
export async function ladeSeitenKurz(): Promise<Pick<Tables<"site_pages">, "slug" | "title">[]> {
  const { data, error } = await supabase.from("site_pages").select("slug, title")
    .not("slug", "like", `${VORSILBE_NEU}%`).not("slug", "like", `${VORSILBE_BISHER}%`).order("title");
  if (error) throw error;
  return data ?? [];
}

/** Die beiden Fassungen der öffentlichen Website. */
export type Websitefassung = "bisher" | "neu";

/**
 * Schaltet die öffentliche Website für alle um, samt Adressen der Seiten, und
 * lässt das fertige HTML für Suchmaschinen neu bauen.
 */
export async function schalteWebsiteUm(fassung: Websitefassung): Promise<void> {
  const { error } = await supabase.rpc("switch_website_design", { _design: fassung });
  if (error) throw error;
  // Umgeschaltet ist schon; klappt das Anstossen nicht, baut der nächtliche Lauf.
  await invokeFunction("website-bauen").catch(() => undefined);
}
