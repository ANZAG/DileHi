import { parseISO } from "date-fns";
import type { Event } from "@/lib/termine";

export function heuteBeginn(jetzt = new Date()): Date {
  const d = new Date(jetzt);
  d.setHours(0, 0, 0, 0);
  return d;
}

/**
 * Ob ein Termin noch in die Liste des Kommenden gehört. Es zählt das Ende, bis
 * 23:59 Uhr des letzten Tages – ein mehrtägiges Lager verschwindet nicht am
 * ersten Morgen. Ohne Ende gilt der Tag des Beginns bis Mitternacht.
 */
export function istNochAktuell(
  ev: Pick<Event, "start_date" | "end_date">,
  jetzt = new Date(),
): boolean {
  const grenze = heuteBeginn(jetzt).getTime();
  // parseISO statt new Date: eine Zeitzone der Form "+00" statt "+00:00" würde
  // new Date verwerfen, und die Liste bliebe ohne Fehlermeldung leer.
  return parseISO(ev.end_date ?? ev.start_date).getTime() >= grenze;
}

/** Dieselbe Regel als PostgREST-Filter für `.or(...)`. */
export function nochAktuellFilter(jetzt = new Date()): string {
  const grenze = heuteBeginn(jetzt).toISOString();
  return `end_date.gte.${grenze},and(end_date.is.null,start_date.gte.${grenze})`;
}
