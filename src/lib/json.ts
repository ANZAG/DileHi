import type { Json } from "@/integrations/supabase/types";

/**
 * Liest eine JSON-Spalte als Typ der Anwendung.
 *
 * Der erzeugte Datenbanktyp kennt nur `Json`; welche Form darin liegt, legt die
 * Anwendung fest. Diese beiden Funktionen sind die einzige Stelle, an der diese
 * Form behauptet wird – alles andere an der Zeile prüft weiter der Compiler.
 */
export const ausJson = <T>(wert: Json): T => wert as unknown as T;

/** Gegenrichtung: ein Wert der Anwendung für eine JSON-Spalte oder ein JSON-Argument. */
export const alsJson = (wert: unknown): Json => wert as Json;
