import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import type { Tables, TablesInsert } from "@/integrations/supabase/types";
import { alsJson, ausJson } from "@/lib/json";

/** Datenzugriff für die Zelte des Vereins und ihren Standardaufbau. */

/** Platz im Standardaufbau: Mitte in Metern, Drehung im Uhrzeigersinn in Grad. */
export interface Aufbauplatz {
  cx: number;
  cy: number;
  angle: number;
}

export type Vereinszelt = Omit<Tables<"club_tents">, "place"> & { place: Aufbauplatz | null };

export const vereinszeltSchluessel = { alle: ["vereinszelte"] as const };

/** Alle Zelte, auch ausgemusterte: Alte Lagerpläne zeigen sie weiter. */
export async function ladeVereinszelte(): Promise<Vereinszelt[]> {
  const { data, error } = await supabase.from("club_tents").select("*").order("created_at");
  if (error) throw error;
  return (data ?? []).map((z) => ({ ...z, place: z.place === null ? null : ausJson<Aufbauplatz>(z.place) }));
}

/** Trägt ein Zelt ein; gibt es die Kennung schon, wird es geändert. */
export async function speichereVereinszelt(zelt: Omit<TablesInsert<"club_tents">, "place" | "created_at"> & { id: string }): Promise<void> {
  const { error } = await supabase.from("club_tents").upsert(zelt);
  if (error) throw error;
}

/** Mustert ein Zelt aus oder holt es zurück. Den Platz im Standardaufbau gibt es dabei frei, weil dort inzwischen ein anderes stehen kann. */
export async function musterAus(id: string, retired: boolean): Promise<void> {
  const { error } = await supabase.from("club_tents").update({ retired, place: null }).eq("id", id);
  if (error) throw error;
}

/** Speichert, wo die Zelte im Standardaufbau stehen; `null` verwirft ihn. */
export async function speichereStandardaufbau(plaetze: Record<string, Aufbauplatz> | null): Promise<void> {
  const { error } = await supabase.rpc("save_club_tent_places", { _places: alsJson(plaetze ?? {}) });
  if (error) throw error;
}

export function useVereinszelte() {
  return useQuery({ queryKey: vereinszeltSchluessel.alle, queryFn: ladeVereinszelte });
}
