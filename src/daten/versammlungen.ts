import { supabase } from "@/integrations/supabase/client";
import type { Tables } from "@/integrations/supabase/types";
import { alsJson, ausJson } from "@/lib/json";

/**
 * Datenzugriff für Versammlungen: eröffnen, schließen, Protokoll führen und die
 * eigene Stimme weitergeben.
 *
 * Geschrieben wird über Funktionen der Datenbank, weil die Rechte am Zustand
 * hängen: Das Protokoll schreibt nur, wer dafür gewählt ist, und nach der
 * Unterschrift niemand mehr.
 */

/** Ein Protokoll im Wortlaut der Unterschrift. */
export interface Protokollblatt {
  titel: string;
  beginn: string;
  ort: string | null;
  items: {
    titel: string;
    /** Was die Anwendung selbst beisteuert, etwa Ergebnisse. */
    bekannt: string[];
    /** Was der Protokollant geschrieben hat, als HTML. */
    text: string | null;
  }[];
}

export type Versammlung = Omit<Tables<"assemblies">, "record"> & { record: Protokollblatt | null };

export const versammlungSchluessel = {
  alle: ["versammlungen"] as const,
  liste: () => ["versammlungen", "liste"] as const,
  notizen: (terminId: string) => ["versammlungen", "notizen", terminId] as const,
};

/** Alle eröffneten Versammlungen, die jüngste zuerst. */
export async function ladeVersammlungen(): Promise<Versammlung[]> {
  const { data, error } = await supabase.from("assemblies").select("*").order("opened_at", { ascending: false });
  if (error) throw error;
  return data.map((v) => ({ ...v, record: v.record === null ? null : ausJson<Protokollblatt>(v.record) }));
}

/** Die Texte des Protokollanten nach Tagesordnungspunkt; für alle anderen leer. */
export async function ladeNotizen(terminId: string): Promise<Record<string, string>> {
  const { data, error } = await supabase.from("assembly_notes").select("item, body").eq("event_id", terminId);
  if (error) throw error;
  return Object.fromEntries(data.map((n) => [n.item, n.body]));
}

export async function sichereNotiz(terminId: string, punkt: string, text: string): Promise<void> {
  const { error } = await supabase
    .from("assembly_notes")
    .upsert({ event_id: terminId, item: punkt, body: text, updated_at: new Date().toISOString() }, { onConflict: "event_id,item" });
  if (error) throw error;
}

export async function eroeffneVersammlung(terminId: string): Promise<void> {
  const { error } = await supabase.rpc("assembly_open", { _event_id: terminId });
  if (error) throw error;
}

/** Schließt die Versammlung samt ihrem Abstimmungsthema oder öffnet beide wieder. */
export async function setzeGeschlossen(terminId: string, geschlossen: boolean): Promise<void> {
  const { error } = await supabase.rpc("assembly_set_closed", { _event_id: terminId, _closed: geschlossen });
  if (error) throw error;
}

/** Trägt ein, wer das Protokoll schreibt; die Person bekommt eine Nachricht. */
export async function setzeProtokollant(terminId: string, userId: string | null): Promise<void> {
  const { error } = await supabase.rpc("assembly_set_minute_taker", { _event_id: terminId, ...(userId && { _user_id: userId }) });
  if (error) throw error;
}

export async function berichtigeZeiten(terminId: string, eroeffnet: string, geschlossen: string | null): Promise<void> {
  const { error } = await supabase.rpc("assembly_correct_times", {
    _event_id: terminId, _opened_at: eroeffnet, ...(geschlossen && { _closed_at: geschlossen }),
  });
  if (error) throw error;
}

export async function unterschreibe(terminId: string, blatt: Protokollblatt): Promise<void> {
  const { error } = await supabase.rpc("assembly_sign", { _event_id: terminId, _record: alsJson(blatt) });
  if (error) throw error;
}

/** Nimmt die Unterschrift zurück, damit sich noch etwas berichtigen lässt. */
export async function oeffneProtokoll(terminId: string): Promise<void> {
  const { error } = await supabase.rpc("assembly_sign", { _event_id: terminId });
  if (error) throw error;
}

/**
 * Überträgt die eigene Stimme auf ein anderes Mitglied.
 *
 * @param an `null` holt die Stimme zurück.
 */
export async function uebertrageStimme(themaId: string, an: string | null): Promise<void> {
  const { error } = await supabase.rpc("transfer_own_vote", { _group_id: themaId, ...(an && { _to: an }) });
  if (error) throw error;
}
