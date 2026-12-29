import { supabase } from "@/integrations/supabase/client";
import { alsJson } from "@/lib/json";
import type { FormField } from "@/lib/formularfelder";

/** Die Tabellen, deren Zeilen je ein Feld eines Formulars beschreiben. */
export type Feldtabelle = "application_fields" | "event_form_fields" | "profile_fields";

/**
 * Neue Felder tragen im Entwurf „new-“ vor ihrer Kennung. Sie behalten sie beim
 * Speichern: Ein zweiter Versuch nach einem Fehler legt sie so nicht doppelt an.
 */
const kennung = (id: string) => id.replace(/^new-/, "");

/** Eine Kennung für ein Feld, das es bisher nur im Entwurf gibt. */
export const neueFeldkennung = () => `new-${crypto.randomUUID()}`;

/**
 * Speichert den Entwurf eines Baukastens: Was es schon gibt, wird geändert, der
 * Rest entsteht, und was im Entwurf fehlt, wird gelöscht.
 *
 * Felder entstehen hier nur als Zusatzfelder. Die tragenden Felder des Antrags
 * und die fertigen Bereiche des Profils kommen mit einer Migration.
 *
 * @param gespeicherteIds Die Felder, um die es geht; andere Zeilen der Tabelle
 *   bleiben unberührt.
 * @param zusatz Was in jeder Zeile steht, etwa das Formular, zu dem sie gehört.
 * @param ab     Letzte Stelle davor, wenn in der Tabelle andere Zeilen vorangehen.
 */
export async function speichereFelder(
  tabelle: Feldtabelle,
  gespeicherteIds: string[],
  entwurf: FormField[],
  { zusatz = {}, ab = 0 }: { zusatz?: Record<string, string>; ab?: number } = {},
): Promise<void> {
  const zeilen = entwurf.map((feld, i) => ({
    ...zusatz,
    id: kennung(feld.id),
    type: feld.type,
    label: feld.label,
    description: feld.description,
    required: feld.required,
    sort_order: ab + (i + 1) * 10,
    options: feld.options ?? [],
    settings: alsJson(feld.settings ?? {}),
  }));

  // In einem Aufruf, damit entweder alle Felder ankommen oder keines. Erst
  // danach wird gelöscht: Scheitert das Speichern, ist nichts verloren.
  if (zeilen.length > 0) {
    const { error } = await supabase.from(tabelle as "event_form_fields").upsert(zeilen as never);
    if (error) throw error;
  }

  const bleibt = new Set(zeilen.map((z) => z.id));
  const entfernt = gespeicherteIds.filter((id) => !bleibt.has(id));
  if (entfernt.length > 0) {
    const { error } = await supabase.from(tabelle).delete().in("id", entfernt);
    if (error) throw error;
  }
}
