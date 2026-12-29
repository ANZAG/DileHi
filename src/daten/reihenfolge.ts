import { supabase } from "@/integrations/supabase/client";

/** Tabellen, deren Zeilen die Verwaltung durch Ziehen sortiert, mit ihrer Schlüsselspalte. */
const SCHLUESSEL = {
  site_categories: "key",
  document_categories: "key",
  role_catalog: "key",
  contribution_categories: "key",
  consent_types: "id",
  certificate_types: "id",
  forum_categories: "id",
} as const;

export type SortierbareTabelle = keyof typeof SCHLUESSEL;

/** Neuer Platz einer Zeile nach dem Ziehen. */
export interface Platz {
  schluessel: string;
  sort_order: number;
}

/**
 * Schreibt die Plätze einer umsortierten Liste.
 *
 * Eine Abfrage je Zeile: Mehrere Zeilen mit je eigenem Wert ändert die
 * Datenbankschnittstelle nicht in einem Zug, und `upsert` bräuchte alle
 * Pflichtspalten. Es sind ohnehin nur die Zeilen, die sich bewegt haben.
 */
export async function speichereReihenfolge(tabelle: SortierbareTabelle, plaetze: Platz[]): Promise<void> {
  const spalte = SCHLUESSEL[tabelle];
  const ergebnisse = await Promise.all(
    plaetze.map(({ schluessel, sort_order }) =>
      supabase.from(tabelle).update({ sort_order }).match({ [spalte]: schluessel }),
    ),
  );
  const fehler = ergebnisse.find((e) => e.error)?.error;
  if (fehler) throw fehler;
}

/** Platz am Ende einer sortierten Liste. Zehnerschritte lassen Lücken zum Dazwischenschieben. */
export const naechsterPlatz = (liste: readonly { sort_order: number }[]): number =>
  Math.max(0, ...liste.map((e) => e.sort_order)) + 10;
