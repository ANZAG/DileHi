import { useQuery } from "@tanstack/react-query";
import { useNavigate, useParams, useLocation } from "react-router-dom";
import { ArrowLeft } from "lucide-react";
import { EINBLENDEN_SEITE } from "@/lib/einblenden";
import { Button } from "@/components/ui/button";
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
  const navigate = useNavigate();
  const location = useLocation();

  const { data: event } = useQuery({
    queryKey: veranstaltungSchluessel.kopf(eventId),
    queryFn: () => ladeVeranstaltungKopf(eventId!),
    enabled: !!eventId,
  });

  const handleBack = () => {
    const from = (location.state as { from?: string } | null)?.from;
    if (from) navigate(from);
    else navigate("/intern/veranstaltungen");
  };

  if (!eventId) return null;

  return (
    <div className={SEITE}>
      <div className={EINBLENDEN_SEITE}>
        <div className="flex items-center gap-3 mb-4">
          <Button variant="ghost" size="icon" onClick={handleBack} aria-label="Zurück">
            <ArrowLeft size={20} />
          </Button>
          <div className="flex-1 min-w-0">
            <h1 className="font-serif text-xl sm:text-2xl font-bold truncate">
              {event?.title ?? "Veranstaltung"}
            </h1>
            <p className="text-sm text-muted-foreground">Formular und Anmeldungen</p>
          </div>
        </div>
        <EventFormEvaluation
          embedded
          startReiter={initialTab === "formular" ? "formular" : "uebersicht"}
          formular={<EventFormBuilder embedded />}
        />
      </div>
    </div>
  );
}
