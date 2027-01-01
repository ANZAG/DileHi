import { useParams } from "react-router-dom";
import { EINBLENDEN_SEITE } from "@/lib/einblenden";
import EventFormBuilder from "@/neu/pages/intern/EventFormBuilder";
import EventFormEvaluation from "@/neu/pages/intern/EventFormEvaluation";
import { SEITE } from "@/lib/layout";

/**
 * Planung einer Veranstaltung samt Anmeldeformular. Die Adressen …/formular und
 * …/auswertung bleiben gültig: Die erste öffnet gleich das Formular.
 */
export default function EventFormPage({ initialTab }: { initialTab: "formular" | "anmeldungen" }) {
  const { eventId } = useParams<{ eventId: string }>();
  if (!eventId) return null;
  return (
    <div className={SEITE}>
      <div className={EINBLENDEN_SEITE}>
        <EventFormEvaluation start={initialTab === "formular" ? "formular" : undefined} formular={<EventFormBuilder embedded />} />
      </div>
    </div>
  );
}
