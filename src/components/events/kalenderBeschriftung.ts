import { format, isSameDay, isSameYear, parseISO } from "date-fns";
import { de } from "date-fns/locale";
import type { Event } from "./types";

/**
 * Vorgelesener Name eines Termins im Kalender: Titel und Datum.
 *
 * Sichtbar steht in der Zelle nur der gekürzte Titel; das Datum ergibt sich
 * dort aus der Spalte, beim Vorlesen aber nicht.
 */
export function terminBeschriftung(ev: Pick<Event, "title" | "start_date" | "end_date" | "is_public">): string {
  const start = parseISO(ev.start_date);
  const ende = ev.end_date ? parseISO(ev.end_date) : null;
  const datum =
    ende && !isSameDay(start, ende)
      ? `${format(start, isSameYear(start, ende) ? "d. MMMM" : "d. MMMM yyyy", { locale: de })} bis ${format(ende, "d. MMMM yyyy", { locale: de })}`
      : format(start, "EEEE, d. MMMM yyyy", { locale: de });
  return `${ev.title}, ${datum}${ev.is_public ? ", öffentlich" : ""}`;
}
