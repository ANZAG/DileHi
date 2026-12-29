import { bediene } from "../_shared/http.ts";
import { dienstzugang } from "../_shared/datenbank.ts";
import { ICAL_SPALTEN, kalenderAntwort } from "../_shared/ical.ts";

/**
 * Öffentlicher Kalender aller freigegebenen Vereinstermine.
 *
 * Wird ohne Login abgerufen (verify_jwt = false) und ist als Abo gedacht.
 * Der Pfad darf ein beliebiges Suffix tragen – z. B. .../events-ical/kalender.ics –
 * weil Outlook Abonnement-URLs ohne .ics-Endung ablehnt.
 */
bediene("events-ical", async () => {
  const { data, error } = await dienstzugang()
    .from("events").select(ICAL_SPALTEN).eq("is_public", true).order("start_date");
  if (error) throw error;
  return kalenderAntwort(data ?? [], {
    name: Deno.env.get("CALENDAR_NAME_PUBLIC") || `${Deno.env.get("ORG_NAME") || "Verein"} – Veranstaltungen`,
    filename: "veranstaltungen.ics",
  });
}, { oeffentlich: true });
