import { supabase } from "@/integrations/supabase/client";
import type { Json, Tables, TablesUpdate } from "@/integrations/supabase/types";
import { ausJson } from "@/lib/json";

/**
 * Datenzugriff für den Aufnahmeantrag: seine Felder, seine Texte, die
 * eingegangenen Anträge – und die Mailvorlagen, die daneben gepflegt werden.
 *
 * Das Einladen eines Mitglieds erledigt die Edge Function `invite-member`;
 * der Aufruf bleibt bei der Komponente.
 */

export type Antrag = Tables<"membership_applications">;
export type Antragsfeldzeile = Tables<"application_fields">;
/** Eine Zeile mit ihrem Auslieferungszustand in der Form, die die Maske kennt. */
type MitVorgabe<Zeile extends { defaults: Json }, Vorgabe> = Omit<Zeile, "defaults"> & { defaults: Vorgabe };

const mitVorgabe = <Zeile extends { defaults: Json }, Vorgabe>(zeile: Zeile): MitVorgabe<Zeile, Vorgabe> =>
  ({ ...zeile, defaults: ausJson<Vorgabe>(zeile.defaults) });

export const aufnahmeSchluessel = {
  alle: ["aufnahme"] as const,
  antraege: () => ["aufnahme", "antraege"] as const,
  felder: () => ["aufnahme", "felder"] as const,
  /** Präfix: die Texte des Antrags in beiden Formen. */
  texte: () => ["aufnahme", "texte"] as const,
  /** Die Zeilen mit Auslieferungszustand – für die Verwaltung. */
  textzeilen: () => ["aufnahme", "texte", "zeilen"] as const,
  /** Titel und Text je Kennung – für den Antrag selbst. */
  texteNachKennung: () => ["aufnahme", "texte", "nach-kennung"] as const,
  mailvorlagen: () => ["aufnahme", "mailvorlagen"] as const,
};

export async function ladeAntraege(): Promise<Antrag[]> {
  const { data, error } = await supabase
    .from("membership_applications")
    .select("*")
    .order("created_at", { ascending: false });
  if (error) throw error;
  return data ?? [];
}

/** Hält fest, wie über einen Antrag entschieden wurde, von wem und wann. */
export async function entscheideAntrag(
  antragId: string,
  entscheidung: { status: "approved" | "rejected"; von: string | undefined; vermerk?: string | null },
  jetzt = new Date(),
): Promise<void> {
  const aenderung: TablesUpdate<"membership_applications"> = {
    status: entscheidung.status,
    reviewed_by: entscheidung.von,
    reviewed_at: jetzt.toISOString(),
  };
  if (entscheidung.vermerk !== undefined) aenderung.review_notes = entscheidung.vermerk;
  const { error } = await supabase.from("membership_applications").update(aenderung).eq("id", antragId);
  if (error) throw error;
}

/**
 * Stellt einen Antrag allen Mitgliedern zur Debatte: mit einem Gespräch im
 * Forum und einer Abstimmung über sieben Tage.
 *
 * @param vorstellung Ein paar Worte zur Person, reiner Text.
 */
export async function stelleZurDebatte(antragId: string, vorstellung: string): Promise<void> {
  const { error } = await supabase.rpc("open_application_debate", { _application_id: antragId, _introduction: vorstellung });
  if (error) throw error;
}

/** Beendet die Abstimmung über einen Antrag; danach entscheidet der Vorstand. */
export async function zaehleAus(antragId: string): Promise<void> {
  const { error } = await supabase.rpc("close_application_debate", { _application_id: antragId });
  if (error) throw error;
}

export async function ladeAntragsfelder(): Promise<Antragsfeldzeile[]> {
  const { data, error } = await supabase.from("application_fields").select("*").order("sort_order");
  if (error) throw error;
  return data ?? [];
}

/** Die Textbausteine des Antrags: Titel und Text je Kennung. */
export async function ladeAntragstexte(): Promise<Record<string, { title: string; body: string }>> {
  const { data, error } = await supabase.from("pdf_texts").select("key, title, body");
  if (error) throw error;
  return Object.fromEntries((data ?? []).map((z) => [z.key, { title: z.title, body: z.body }]));
}

export async function ladeAntragstextzeilen<Vorgabe>(): Promise<MitVorgabe<Tables<"pdf_texts">, Vorgabe>[]> {
  const { data, error } = await supabase.from("pdf_texts").select("*").order("sort_order");
  if (error) throw error;
  return (data ?? []).map((zeile) => mitVorgabe(zeile));
}

export async function aendereAntragstext(key: string, aenderung: { title: string; body: string }): Promise<void> {
  const { error } = await supabase.from("pdf_texts").update(aenderung).eq("key", key);
  if (error) throw error;
}

export async function ladeMailvorlagen<Vorgabe>(): Promise<MitVorgabe<Tables<"mail_templates">, Vorgabe>[]> {
  const { data, error } = await supabase.from("mail_templates").select("*").order("sort_order");
  if (error) throw error;
  return (data ?? []).map((zeile) => mitVorgabe(zeile));
}

export async function aendereMailvorlage(key: string, aenderung: TablesUpdate<"mail_templates">): Promise<void> {
  const { error } = await supabase.from("mail_templates").update(aenderung).eq("key", key);
  if (error) throw error;
}
