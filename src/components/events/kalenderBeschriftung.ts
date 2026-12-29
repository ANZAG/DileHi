import { isSameDay, isSameYear, parseISO } from "date-fns";
import { nachMuster } from "@/lib/datumsmuster";
import type { Event } from "@/lib/termine";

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
      ? `${nachMuster(start, isSameYear(start, ende) ? "d. MMMM" : "d. MMMM yyyy")} bis ${nachMuster(ende, "d. MMMM yyyy")}`
      : nachMuster(start, "EEEE, d. MMMM yyyy");
  return `${ev.title}, ${datum}${ev.is_public ? ", öffentlich" : ""}`;
}
