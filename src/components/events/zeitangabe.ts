import { format, isSameDay, parseISO } from "date-fns";
import { nachMuster } from "@/lib/datumsmuster";
import type { Event } from "@/lib/termine";

/**
 * Wann ein Termin ist, in einer Zeile – für die aufgeklappte Liste und den
 * Termindialog.
 *
 * Am selben Tag genügen die Uhrzeiten, der Tag steht in der Liste daneben.
 * Über mehrere Tage gehört zu jeder Uhrzeit ihr Tag – sonst stünde ein Lager
 * von Freitag 15 Uhr bis Sonntag 14 Uhr als „15:00 – 14:00“ da.
 */
export function zeitangabe(ev: Pick<Event, "start_date" | "end_date" | "all_day">): string {
  const start = parseISO(ev.start_date);
  const ende = ev.end_date ? parseISO(ev.end_date) : null;
  const mehrtaegig = ende !== null && !isSameDay(start, ende);

  if (ev.all_day) {
    if (mehrtaegig) {
      return `${nachMuster(start, "d. MMM")} – ${nachMuster(ende, "d. MMM")}`;
    }
    return "Ganztägig";
  }
  if (mehrtaegig) {
    const mitTag = "EEEEEE d. MMM, HH:mm";
    return `${nachMuster(start, mitTag)} – ${nachMuster(ende, mitTag)}`;
  }
  return `${format(start, "HH:mm")}${ende ? ` – ${format(ende, "HH:mm")}` : ""}`;
}
