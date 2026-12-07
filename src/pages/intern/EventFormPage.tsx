import { useQuery } from "@tanstack/react-query";
import { useParams, useLocation } from "react-router-dom";
import { EINBLENDEN_SEITE } from "@/lib/einblenden";
import { Seitenkopf, type Krume } from "@/components/intern/Seitenkopf";
import { ladeVeranstaltungKopf, veranstaltungSchluessel } from "@/daten/veranstaltungen";
import EventFormBuilder from "./EventFormBuilder";
import EventFormEvaluation from "./EventFormEvaluation";
import { SEITE } from "@/lib/layout";

/**
 * Formular und Anmeldungen einer Veranstaltung auf einer Seite mit flachen
 * Reitern. Die Adressen …/formular und …/auswertung bleiben gültig und
 * wählen nur den Reiter vor.
 */
export default function EventFormPage({ initialTab }: { initialTab: "formular" | "anmeldungen" }) {
  const { eventId } = useParams<{ eventId: string }>();
  const location = useLocation();

  const { data: event } = useQuery({
    queryKey: veranstaltungSchluessel.kopf(eventId),
    queryFn: () => ladeVeranstaltungKopf(eventId!),
    enabled: !!eventId,
  });

  // Aus der Anmeldungsliste kommt man mit `from`; sonst über den Kalender.
  const from = (location.state as { from?: string } | null)?.from;
  const herkunft: Krume = from === "/intern/auswertungen"
    ? { label: "Anmeldungen", to: from }
    : { label: "Veranstaltungen", to: "/intern/veranstaltungen" };

  if (!eventId) return null;

  return (
    <div className={SEITE}>
      <div className={EINBLENDEN_SEITE}>
        <Seitenkopf
          krumen={[herkunft]}
          titel={event?.title ?? "Veranstaltung"}
          untertitel="Formular und Anmeldungen"
        />
        <EventFormEvaluation
          embedded
          startReiter={initialTab === "formular" ? "formular" : "uebersicht"}
          formular={<EventFormBuilder embedded />}
        />
      </div>
    </div>
  );
}
