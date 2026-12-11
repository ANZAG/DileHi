import { supabase } from "@/integrations/supabase/client";

/**
 * Datenzugriff für angefangene Bücher des Scanners (Tabelle `scan_projects`).
 * Die Dateien liegen in SharePoint unter `Scanner/<id>`; Hochladen und
 * Löschen laufen über die Edge Function `sharepoint-files`
 * (`lib/scan/sicherung.ts`). Jeder sieht nur seine eigenen Bücher.
 */

export type Geraet = "handy" | "rechner";

/** Ein angefangenes Buch des Nutzers. */
export interface OffenesBuch {
  id: string;
  titel: string;
  seiten: number;
  geraet: Geraet | null;
  /** Wann es zuletzt gesichert wurde (ISO). */
  geaendert: string;
}

/** Die angefangenen Bücher des Nutzers, das zuletzt bearbeitete zuerst. */
export async function offeneBuecher(): Promise<OffenesBuch[]> {
  const { data, error } = await supabase
    .from("scan_projects")
    .select("id, title, pages, device, updated_at")
    .order("updated_at", { ascending: false });
  if (error) throw error;
  return (data ?? []).map((b) => ({ id: b.id, titel: b.title, seiten: b.pages, geraet: b.device as Geraet | null, geaendert: b.updated_at }));
}

/** Ein Buch anlegen. @returns Seine Kennung, zugleich der Name seines Ordners. */
export async function buchEintragen(titel: string, geraet: Geraet): Promise<string> {
  const { data, error } = await supabase.from("scan_projects").insert({ title: titel.slice(0, 300), device: geraet }).select("id").single();
  if (error) throw error;
  return data.id;
}

/**
 * Den neuen Stand eines Buches eintragen.
 *
 * @returns Der neue Zeitpunkt der letzten Änderung, oder null, wenn es das Buch nicht mehr gibt.
 */
export async function buchStandEintragen(projekt: string, stand: { titel: string; seiten: number; geraet: Geraet }): Promise<string | null> {
  const { data, error } = await supabase.from("scan_projects")
    .update({ pages: stand.seiten, title: stand.titel.slice(0, 300), device: stand.geraet, updated_at: new Date().toISOString() })
    .eq("id", projekt).select("updated_at").maybeSingle();
  if (error) throw error;
  return data?.updated_at ?? null;
}

/** Wann das Buch zuletzt gesichert wurde, oder null. */
export async function buchZuletzt(projekt: string): Promise<string | null> {
  const { data, error } = await supabase.from("scan_projects").select("updated_at").eq("id", projekt).maybeSingle();
  if (error) throw error;
  return data?.updated_at ?? null;
}
