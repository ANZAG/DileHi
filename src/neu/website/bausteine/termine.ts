import { isSameDay, parseISO } from "date-fns";
import type { OeffentlicherTermin } from "@/daten/veranstaltungen";
import { istNochAktuell } from "@/lib/nochAktuell";
import type { Sprache } from "@/lib/sprachen.mjs";

const GEBIET: Record<Sprache, string> = { de: "de-DE", en: "en-GB", fr: "fr-FR" };

/** Was noch kommt oder gerade läuft, das nächste zuerst. */
export function kommendeTermine(termine: OeffentlicherTermin[], jetzt = new Date()): OeffentlicherTermin[] {
  return termine.filter((t) => istNochAktuell(t, jetzt)).sort((a, b) => a.start_date.localeCompare(b.start_date));
}

/** Der Zeitraum eines Termins in der Schreibweise der Sprache, z. B. „24.–27. September 2026“. */
export function alsZeitraum(t: OeffentlicherTermin, sprache: Sprache): string {
  const format = new Intl.DateTimeFormat(GEBIET[sprache], { day: "numeric", month: "long", year: "numeric" });
  const von = parseISO(t.start_date);
  const bis = parseISO(t.end_date ?? t.start_date);
  return isSameDay(von, bis) ? format.format(von) : format.formatRange(von, bis);
}
