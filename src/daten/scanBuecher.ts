import { supabase } from "@/integrations/supabase/client";
import { auftragAnstossen } from "@/daten/quellen";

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
  /** Abgegeben: Der Server baut gerade das PDF. */
  abgegeben: boolean;
  /** Warum das Fertigstellen auf dem Server zuletzt scheiterte. */
  fehler: string | null;
}

/**
 * Wo ein abgegebenes Buch steht. Ein neuer Auftrag nach einem Fehler hat
 * einen späteren Zeitpunkt als der Fehler; dann gilt der Fehler nicht mehr.
 */
export function abgabeStand(b: { finish_requested_at: string | null; finish_failed_at: string | null; finish_error: string | null }) {
  if (!b.finish_requested_at) return { abgegeben: false, fehler: null };
  const gescheitert = !!b.finish_failed_at && Date.parse(b.finish_failed_at) >= Date.parse(b.finish_requested_at);
  return gescheitert ? { abgegeben: false, fehler: b.finish_error ?? "unbekannt" } : { abgegeben: true, fehler: null };
}

/** Die angefangenen Bücher des Nutzers, das zuletzt bearbeitete zuerst. */
export async function offeneBuecher(): Promise<OffenesBuch[]> {
  const { data, error } = await supabase
    .from("scan_projects")
    .select("id, title, pages, device, updated_at, finish_requested_at, finish_failed_at, finish_error")
    .order("updated_at", { ascending: false });
  if (error) throw error;
  return (data ?? []).map((b) => ({
    id: b.id, titel: b.title, seiten: b.pages, geraet: b.device as Geraet | null, geaendert: b.updated_at, ...abgabeStand(b),
  }));
}

/**
 * Das Buch dem Server übergeben: Er baut aus der Sicherung das PDF, trägt
 * die Quelle ein und liest den Text. Vorher muss alles hochgeladen sein.
 */
export async function buchAbgeben(projekt: string): Promise<void> {
  const { data, error } = await supabase.from("scan_projects")
    .update({ finish_requested_at: new Date().toISOString() }).eq("id", projekt).select("id").maybeSingle();
  if (error) throw error;
  if (!data) throw new Error("Dieses Buch gibt es in der Sicherung nicht mehr.");
  auftragAnstossen();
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
 * @param stand.zeit Zeitpunkt der Änderung (ISO); daran erkennt das Gerät seinen eigenen Eintrag wieder.
 * @param bisher     Der Zeitpunkt, der jetzt eingetragen ist. Steht dort inzwischen ein anderer, sicherte
 *                   gleichzeitig ein zweites Gerät, und der Eintrag bleibt, wie er ist.
 * @returns Der neue Zeitpunkt der letzten Änderung, oder null, wenn es das Buch so nicht mehr gibt.
 */
export async function buchStandEintragen(
  projekt: string, stand: { titel: string; seiten: number; geraet: Geraet; zeit: string }, bisher: string,
): Promise<string | null> {
  const { data, error } = await supabase.from("scan_projects")
    .update({ pages: stand.seiten, title: stand.titel.slice(0, 300), device: stand.geraet, updated_at: stand.zeit })
    .eq("id", projekt).eq("updated_at", bisher).select("updated_at").maybeSingle();
  if (error) throw error;
  return data?.updated_at ?? null;
}

/** Wann das Buch zuletzt gesichert wurde, oder null. */
export async function buchZuletzt(projekt: string): Promise<string | null> {
  const { data, error } = await supabase.from("scan_projects").select("updated_at").eq("id", projekt).maybeSingle();
  if (error) throw error;
  return data?.updated_at ?? null;
}
