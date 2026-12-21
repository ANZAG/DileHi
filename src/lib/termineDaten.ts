import { format, parseISO } from "date-fns";
import { istNochAktuell } from "@/components/events/nochAktuell";
import type { OeffentlicherTermin } from "@/daten/veranstaltungen";

/** Was die strukturierten Angaben vom Verein brauchen. */
export interface Veranstalter {
  org_name?: string | null;
  website_url?: string | null;
}

/**
 * Die öffentlichen Termine als strukturierte Daten (schema.org/Event).
 *
 * Damit kann eine Suchmaschine einen Markt oder ein Lager als Veranstaltung
 * mit Datum und Ort anzeigen. Vergangene Termine fallen weg, weil
 * Suchmaschinen sie nicht mehr zeigen, ebenso Termine ohne Ort, weil ein
 * Event ohne Ort als fehlerhaft gilt.
 *
 * @param seitenAdresse Volle Adresse der Seite, auf der die Termine stehen.
 * @returns `undefined`, wenn kein Termin übrig bleibt.
 */
export function termineAlsDaten(
  termine: OeffentlicherTermin[],
  verein: Veranstalter,
  seitenAdresse?: string,
  jetzt = new Date(),
): Record<string, unknown> | undefined {
  const name = verein.org_name?.trim();
  const veranstalter = name
    ? { "@type": "Organization", name, url: verein.website_url?.trim() || undefined }
    : undefined;

  // Ganztägige Termine als reines Datum; mit Uhrzeit sähe ein Lager aus, als
  // finge es um Mitternacht an.
  const zeit = (iso: string, ganztags: boolean) =>
    ganztags ? format(parseISO(iso), "yyyy-MM-dd") : parseISO(iso).toISOString();

  const eintraege = termine
    .filter((t) => t.location?.trim() && istNochAktuell(t, jetzt))
    .map((t) => ({
      "@type": "Event",
      name: t.title,
      startDate: zeit(t.start_date, t.all_day),
      endDate: t.end_date ? zeit(t.end_date, t.all_day) : undefined,
      eventStatus: "https://schema.org/EventScheduled",
      eventAttendanceMode: "https://schema.org/OfflineEventAttendanceMode",
      location: { "@type": "Place", name: t.location!.trim(), address: t.location!.trim() },
      organizer: veranstalter,
      url: seitenAdresse,
    }));

  if (eintraege.length === 0) return undefined;
  return { "@context": "https://schema.org", "@graph": eintraege };
}

/**
 * JSON für ein `<script>` im Seiteninhalt. `<` wird umschrieben, damit ein
 * Titel mit „</script>“ den Block nicht vorzeitig beendet.
 */
export function alsSkriptText(daten: Record<string, unknown>): string {
  return JSON.stringify(daten).replace(/</g, "\\u003c");
}
