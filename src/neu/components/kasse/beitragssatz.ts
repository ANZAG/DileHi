import type { Tables } from "@/integrations/supabase/types";

/** So viele Beitragsjahre stehen zur Wahl, das laufende zuerst. */
const JAHRE = 5;
export const beitragsjahre = (heute = new Date()) => Array.from({ length: JAHRE }, (_, i) => heute.getFullYear() - i);

/**
 * Der Satz eines Jahres für eine Mitgliedsart. Ohne eigenen Satz gilt der erste
 * des Jahres; sonst stünde bei einer frisch angelegten Art „kein Beitrag“.
 *
 * @returns `null`, solange für das Jahr noch nichts festgelegt ist.
 */
export function satzFuer(saetze: Tables<"contribution_rates">[], jahr: number, art: string | null | undefined): number | null {
  const desJahres = saetze.filter((s) => s.year === jahr).sort((a, b) => (a.category ?? "").localeCompare(b.category ?? ""));
  const satz = desJahres.find((s) => (s.category ?? "aktiv") === (art ?? "aktiv")) ?? desJahres[0];
  return satz ? Number(satz.amount) : null;
}
