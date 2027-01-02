import { isSameDay, parseISO } from "date-fns";
import type { OeffentlicherTermin } from "@/daten/veranstaltungen";
import { istNochAktuell } from "@/lib/nochAktuell";
import type { Sprache } from "@/lib/sprachen.mjs";

const GEBIET: Record<Sprache, string> = { de: "de-DE", en: "en-GB", fr: "fr-FR" };

/** Trennt kommende Termine (nächster zuerst) von vergangenen (jüngster zuerst); ein laufender zählt als kommend. */
export function teileTermine(termine: OeffentlicherTermin[], jetzt = new Date()) {
  const nachBeginn = [...termine].sort((a, b) => a.start_date.localeCompare(b.start_date));
  return {
    kommende: nachBeginn.filter((t) => istNochAktuell(t, jetzt)),
    vergangene: nachBeginn.filter((t) => !istNochAktuell(t, jetzt)).reverse(),
  };
}

/** Der Zeitraum eines Termins in der Schreibweise der Sprache, z. B. „24.–27. September 2026“. */
export function alsZeitraum(t: OeffentlicherTermin, sprache: Sprache): string {
  const format = new Intl.DateTimeFormat(GEBIET[sprache], { day: "numeric", month: "long", year: "numeric" });
  const von = parseISO(t.start_date);
  const bis = parseISO(t.end_date ?? t.start_date);
  return isSameDay(von, bis) ? format.format(von) : format.formatRange(von, bis);
}
