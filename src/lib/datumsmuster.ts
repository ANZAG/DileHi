import { format, formatDistanceToNow, isValid, parseISO } from "date-fns";
import { de } from "date-fns/locale";

/**
 * Formatiert ein Datum auf Deutsch nach einem Muster von date-fns, etwa
 * „d. MMMM yyyy“. Für „15.09.2026“ und Uhrzeiten genügt `@/lib/datum`; das
 * lädt die Sprachdaten nicht mit.
 *
 * @returns Unlesbares bleibt stehen, wie es ist.
 */
export function nachMuster(wert: string | Date, muster: string): string {
  const tag = typeof wert === "string" ? parseISO(wert) : wert;
  return isValid(tag) ? format(tag, muster, { locale: de }) : String(wert);
}

/** Wie lange ein Zeitpunkt her ist: „vor 3 Tagen“. */
export const vorWieLange = (iso: string): string => formatDistanceToNow(parseISO(iso), { locale: de, addSuffix: true });
