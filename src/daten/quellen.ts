import { supabase } from "@/integrations/supabase/client";
import type { Tables, TablesInsert } from "@/integrations/supabase/types";

/**
 * Datenzugriff für die Quellensammlung: Quellen und ihre Ordner.
 *
 * Die Dateien selbst liegen im Speicher oder in SharePoint – Hochladen,
 * Vorschau und das Löschen mit Datei bleiben bei den Seiten
 * (`lib/sharePointFiles.ts`).
 */

export type Quelle = Tables<"sources">;
export type Quellenordner = Tables<"source_folders">;
export type OrdnerMitWeg = { id: string; weg: string };
export type QuelleKurz = Pick<Quelle, "id" | "title" | "epoch">;
export type QuelleOhneSharePointDatei = Pick<Quelle, "id" | "title" | "epoch" | "file_missing">;
/** Was die Vorschau einer Quelle braucht. */
export type QuelleFuerVorschau = Pick<
  Quelle,
  | "id"
  | "title"
  | "content"
  | "url"
  | "file_path"
  | "drive_item_id"
  | "file_name"
  | "file_missing"
  | "folder_id"
  | "created_by"
>;

/**
 * Jede Form der Daten hat ihren eigenen Schlüssel – der Name sagt, was
 * darunter liegt. Teilen sich zwei Formen einen Schlüssel, bestimmt, wer
 * zuerst lädt, was die andere Seite sieht.
 */
export const quellenSchluessel = {
  alle: ["quellen"] as const,

  /** Präfix für die Quellen aller Epochen. */
  quellen: () => ["quellen", "liste"] as const,
  quellenIn: (epoch: string) => ["quellen", "liste", epoch] as const,

  /** Präfix für die Ordner in jeder Form. */
  ordner: () => ["quellen", "ordner"] as const,
  /** Die Ordner einer Epoche, wie sie in der Datenbank stehen. */
  ordnerIn: (epoch: string) => ["quellen", "ordner", "zeilen", epoch] as const,
  /** Die Ordner einer Epoche als Auswahlliste: Kennung und Weg. */
  ordnerMitWeg: (epoch: string) => ["quellen", "ordner", "mit-weg", epoch] as const,

  /** Präfix für beide Listen von Quellen ohne Datei. */
  ohneDatei: () => ["quellen", "ohne-datei"] as const,
  /** Quellen ganz ohne Datei, nach Titel gesucht – zum Anhängen eines Scans. */
  ohneDateiSuche: (suche: string) => ["quellen", "ohne-datei", "suche", suche] as const,
  /** Alles ohne Datei in SharePoint, auch mit verlorener Datei – für den Eingangskorb. */
  ohneSharePointDatei: () => ["quellen", "ohne-datei", "eingangskorb"] as const,
  /** Quellen, deren Datei noch im Speicher von Supabase liegt. */
  inSupabase: () => ["quellen", "in-supabase"] as const,

  /** Was in SharePoint liegt und noch zu keiner Quelle gehört – liefert die Edge Function. */
  eingangskorb: () => ["quellen", "eingangskorb"] as const,

  textsuche: (begriff: string) => ["quellen", "textsuche", begriff] as const,

  /** Bestellte Austausche von Seiten. */
  seitenAuftraege: () => ["quellen", "seiten-auftraege"] as const,
  /** Seiten, die der Server nach dem Lesen zum Nachfotografieren vorschlägt. */
  nachfotografieren: () => ["quellen", "nachfotografieren"] as const,
  /** Kleinere Fassungen grosser Bücher. */
  lesefassungen: () => ["quellen", "lesefassungen"] as const,
};

export async function ladeOrdner(epoch: string): Promise<Quellenordner[]> {
  const { data, error } = await supabase
    .from("source_folders")
    .select("*")
    .eq("epoch", epoch)
    .order("name", { ascending: true });
  if (error) throw error;
  return data;
}

/** Ordner mit ihrem Weg, „Briefe / 1813“, alphabetisch. */
export function ordnerMitWeg(liste: Pick<Quellenordner, "id" | "name" | "parent_id">[]): OrdnerMitWeg[] {
  const nachId = new Map(liste.map((o) => [o.id, o]));
  const weg = (o: (typeof liste)[number]): string => {
    const teile = [o.name];
    let p = o.parent_id ? nachId.get(o.parent_id) : undefined;
    for (let i = 0; p && i < 10; i++) {
      teile.unshift(p.name);
      p = p.parent_id ? nachId.get(p.parent_id) : undefined;
    }
    return teile.join(" / ");
  };
  return liste.map((o) => ({ id: o.id, weg: weg(o) })).sort((a, b) => a.weg.localeCompare(b.weg, "de"));
}

export async function ladeOrdnerMitWeg(epoch: string): Promise<OrdnerMitWeg[]> {
  const { data, error } = await supabase.from("source_folders").select("id, name, parent_id").eq("epoch", epoch);
  if (error) throw error;
  return ordnerMitWeg(data ?? []);
}

export async function legeOrdnerAn(ordner: TablesInsert<"source_folders">): Promise<void> {
  const { error } = await supabase.from("source_folders").insert(ordner);
  if (error) throw error;
}

/** Die Datenbank räumt Unterordner und Quellen mit weg – nicht aber deren Dateien. */
export async function loescheOrdner(ordnerId: string): Promise<void> {
  const { error } = await supabase.from("source_folders").delete().eq("id", ordnerId);
  if (error) throw error;
}

/** Die Quellen einer Epoche, nach Titel. */
export async function ladeQuellen(epoch: string): Promise<Quelle[]> {
  const { data, error } = await supabase
    .from("sources")
    .select("*")
    .eq("epoch", epoch);
  if (error) throw error;
  // Hier statt in der Datenbank: Nur so steht „Band 2“ vor „Band 10“.
  return (data ?? []).sort((a, b) => a.title.localeCompare(b.title, "de", { numeric: true }));
}

/** Eine Internetadresse, der man folgen kann – sonst `null`. */
export function linkVon(quelle: Pick<Quelle, "url">): string | null {
  const url = quelle.url?.trim() ?? "";
  return /^https?:\/\//i.test(url) ? url : null;
}

/** Ob der Suchbegriff in Titel, Beschreibung oder Dateiname steht. */
export function passtZurSuche(quelle: Pick<Quelle, "title" | "content" | "file_name">, suche: string): boolean {
  const begriff = suche.trim().toLowerCase();
  return [quelle.title, quelle.content, quelle.file_name].some((t) => t?.toLowerCase().includes(begriff));
}

export async function ladeQuelleFuerVorschau(quelleId: string): Promise<QuelleFuerVorschau | null> {
  const { data, error } = await supabase
    .from("sources")
    .select("id, title, content, url, file_path, drive_item_id, file_name, file_missing, folder_id, created_by")
    .eq("id", quelleId)
    .maybeSingle();
  if (error) throw error;
  return data;
}

export async function legeQuelleAn(quelle: TablesInsert<"sources">): Promise<void> {
  const { error } = await supabase.from("sources").insert(quelle);
  if (error) throw error;
}

/** Nur die Zeile. Eine Quelle mit Datei löscht `deleteSourceWithFile` – sonst bliebe die Datei liegen. */
export async function loescheQuelle(quelleId: string): Promise<void> {
  const { error } = await supabase.from("sources").delete().eq("id", quelleId);
  if (error) throw error;
}

export async function benenneQuelleUm(quelleId: string, titel: string): Promise<void> {
  const { error } = await supabase.from("sources").update({ title: titel }).eq("id", quelleId);
  if (error) throw error;
}

export async function verschiebeQuelle(quelleId: string, ordnerId: string | null): Promise<void> {
  const { error } = await supabase.from("sources").update({ folder_id: ordnerId }).eq("id", quelleId);
  if (error) throw error;
}

/**
 * Quellen ganz ohne Datei, höchstens 30, nach Titel. Nur sie: Ein Buch, das
 * schon eine Datei hat, würde beim Anhängen überschrieben. Internetquellen
 * brauchen meist keine Datei und erscheinen erst, wenn man nach ihnen sucht.
 */
export async function sucheQuellenOhneDatei(suche: string): Promise<QuelleKurz[]> {
  let q = supabase
    .from("sources")
    .select("id, title, epoch")
    .is("drive_item_id", null)
    .is("file_path", null)
    .order("title")
    .limit(30);
  q = suche.trim() ? q.ilike("title", `%${suche.trim()}%`) : q.is("url", null);
  const { data, error } = await q;
  if (error) throw error;
  return data ?? [];
}

/**
 * Alles, was in SharePoint auf eine Datei wartet – auch Quellen, die noch auf
 * eine verlorene Datei zeigen. Reine Internetquellen warten auf keine.
 */
export async function ladeQuellenOhneSharePointDatei(): Promise<QuelleOhneSharePointDatei[]> {
  const { data, error } = await supabase
    .from("sources")
    .select("id, title, epoch, file_missing")
    .is("drive_item_id", null)
    .or("url.is.null,file_missing.is.true")
    .order("title");
  if (error) throw error;
  return data ?? [];
}

/** Quellen, deren Datei noch im Speicher von Supabase liegt und dort auch vorhanden ist. */
export async function ladeQuellenInSupabase(): Promise<Pick<Quelle, "id" | "title">[]> {
  const { data, error } = await supabase
    .from("sources")
    .select("id, title")
    .is("drive_item_id", null)
    .not("file_path", "is", null)
    .eq("file_missing", false);
  if (error) throw error;
  return data ?? [];
}

/** Eine Fundstelle im Text einer Quelle (Migration 20261119100000_quelltext). */
export interface TextTreffer {
  source_id: string;
  title: string;
  epoch: string;
  folder_id: string | null;
  page: number;
  /** Ausschnitt; Treffer stehen zwischen ⟦ und ⟧. */
  snippet: string;
  /** Bild oder Word-Datei: Der ganze Text zählt als eine Seite, eine Seitenzahl sagt dort nichts. */
  ohneSeiten: boolean;
  rank: number;
}

/** Den Text einer Datei ablegen, Seite für Seite. Ersetzt einen vorhandenen. */
export async function legeTextAb(fileKey: string, seiten: string[]): Promise<void> {
  const { error } = await supabase.rpc("source_text_save", { _file_key: fileKey, _pages: seiten });
  if (error) throw new Error(`Der Text liess sich nicht speichern: ${error.message}`);
}

/**
 * Den Text einer Datei vom Server lesen lassen (Modus „auftraege“ von
 * „Quellen nachbearbeiten“, alle Viertelstunde). Ein zweiter Auftrag für
 * dieselbe Datei ändert nichts.
 */
export async function textNachtsBestellen(fileKey: string): Promise<void> {
  const { error } = await supabase.from("source_text_jobs").insert({ file_key: fileKey });
  // 23505: schon bestellt.
  if (error && error.code !== "23505") throw new Error(`Das Lesen auf dem Server liess sich nicht bestellen: ${error.message}`);
  auftragAnstossen();
}

/**
 * Den Server gleich an die Arbeit schicken, statt auf seinen Zeitplan zu
 * warten. Ohne await und Fehlerbehandlung: Der Auftrag steht schon in der
 * Datenbank, und der Zeitplan holt ihn notfalls ab.
 */
export function auftragAnstossen(): void {
  void supabase.functions.invoke("quellen-anstossen").catch(() => undefined);
}

/** Ein bestellter Austausch von Seiten einer Quelle. */
export interface SeitenAuftrag {
  id: string;
  sourceId: string;
  /** PDF-Seiten der Quelle, in der Reihenfolge der neuen Fotos. */
  seiten: number[];
  /** Gesetzt, wenn der Server den Austausch nicht geschafft hat. */
  fehler: string | null;
  createdBy: string | null;
}

/**
 * Neu fotografierte Seiten in eine Quelle einsetzen lassen. Die Fotos liegen
 * als PDF im Posteingang (`eingangItemId`); der Server setzt sie in der
 * Reihenfolge von `seiten` ein und liest ihren Text.
 */
export async function seitenTauschBestellen(sourceId: string, seiten: number[], eingangItemId: string): Promise<void> {
  const { error } = await supabase.from("source_page_jobs").insert({ source_id: sourceId, pages: seiten, inbox_item_id: eingangItemId });
  if (error) throw new Error(`Der Austausch liess sich nicht bestellen: ${error.message}`);
  auftragAnstossen();
}

/** Alle offenen oder gescheiterten Austausch-Aufträge. */
export async function ladeSeitenAuftraege(): Promise<SeitenAuftrag[]> {
  const { data, error } = await supabase
    .from("source_page_jobs")
    .select("id, source_id, pages, error, created_by")
    .order("created_at");
  if (error) throw error;
  return (data ?? []).map((a) => ({ id: a.id, sourceId: a.source_id, seiten: a.pages, fehler: a.error, createdBy: a.created_by }));
}

/** Einen gescheiterten Auftrag wegnehmen (nur den eigenen). */
export async function verwerfeSeitenAuftrag(id: string): Promise<void> {
  const { error } = await supabase.from("source_page_jobs").delete().eq("id", id);
  if (error) throw error;
}

/** Eine Seite, die der Server beim Lesen als unscharf oder kopfstehend erkannt hat. */
export interface NeuFotografieren {
  sourceId: string;
  /** PDF-Seite der Quelle. */
  seite: number;
  grund: "unscharf" | "kopf";
}

/** Alle Seiten, die der Server zum Nachfotografieren vorschlägt (Tabelle source_page_checks). */
export async function ladeNachfotografieren(): Promise<NeuFotografieren[]> {
  const { data, error } = await supabase.from("source_page_checks").select("source_id, page, reason").order("page");
  if (error) throw error;
  return (data ?? []).map((x) => ({ sourceId: x.source_id, seite: x.page, grund: x.reason === "kopf" ? "kopf" : "unscharf" }));
}

/** Den Vorschlag für eine Quelle ausblenden – etwa einen Fehlalarm auf einem dicht gesetzten Register. */
export async function verwerfeNachfotografieren(sourceId: string): Promise<void> {
  const { error } = await supabase.from("source_page_checks").delete().eq("source_id", sourceId);
  if (error) throw error;
}

/** Eine kleinere Fassung neben dem Original, gebaut vom Server (Tabelle source_reading_copies). */
export interface Lesefassung {
  /** Grösse in Byte. */
  groesse: number;
  /** Grösse des Originals, aus dem sie entstand. */
  vonGroesse: number;
}

/** Alle Lesefassungen: Kennung der Quelle → Fassung. */
export async function ladeLesefassungen(): Promise<Map<string, Lesefassung>> {
  const { data, error } = await supabase.from("source_reading_copies")
    .select("source_id, file_size, of_size").not("item_id", "is", null);
  if (error) throw error;
  return new Map((data ?? []).map((z) => [z.source_id, { groesse: z.file_size ?? 0, vonGroesse: z.of_size }]));
}

/** Die Lesefassung einer Quelle, solange sie zum Original passt; nach einem Seitentausch gilt sie nicht mehr. */
export const gueltigeLesefassung = (
  quelle: { id: string; file_size?: number | null },
  alle: Map<string, Lesefassung>
): Lesefassung | null => {
  const z = alle.get(quelle.id);
  return z && z.groesse > 0 && z.vonGroesse === quelle.file_size ? z : null;
};

/** Sucht im Text aller Quellen, höchstens 60 Fundstellen. */
export async function sucheImText(begriff: string): Promise<TextTreffer[]> {
  const [{ data, error }, { data: andere, error: andereFehler }] = await Promise.all([
    supabase.rpc("source_text_search", { _q: begriff, _max: 60 }),
    supabase.from("sources").select("id").not("drive_item_id", "is", null).not("file_name", "ilike", "%.pdf"),
  ]);
  if (error) throw error;
  if (andereFehler) throw andereFehler;
  const ohneSeiten = new Set((andere ?? []).map((q) => q.id));
  return (data ?? []).map((t) => ({ ...t, ohneSeiten: ohneSeiten.has(t.source_id) }));
}

/** Welche Dateien schon durchsuchbar sind: Kennung → Zahl der Seiten. */
export async function ladeDurchsuchbareDateien(): Promise<Map<string, number>> {
  const { data, error } = await supabase.rpc("source_text_files");
  if (error) throw error;
  return new Map((data ?? []).map((z) => [z.file_key, z.pages]));
}
