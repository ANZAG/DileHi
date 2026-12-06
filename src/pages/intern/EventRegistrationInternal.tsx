import { useParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { ladeFormularZugang, veranstaltungSchluessel } from "@/daten/veranstaltungen";
import EventRegistration from "@/pages/EventRegistration";

/**
 * Anmeldung innerhalb des Mitgliederbereichs, mit der gewohnten Navigation.
 * Der öffentliche Link /anmeldung/<token> bleibt für Gäste bestehen.
 */
export default function EventRegistrationInternal() {
  const { eventId } = useParams<{ eventId: string }>();

  const { data, isLoading } = useQuery({
    queryKey: veranstaltungSchluessel.formularZugang(eventId),
    queryFn: () => ladeFormularZugang(eventId!),
    enabled: !!eventId,
  });

  if (isLoading) {
    return (
      <div className="min-h-[40vh] flex items-center justify-center">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary" />
        <span className="sr-only">Formular wird geladen …</span>
      </div>
    );
  }

  if (!data?.public_token) {
    return (
      <div className="container py-20 text-center max-w-lg px-4">
        <h1 className="text-xl font-bold mb-2">Kein Anmeldeformular</h1>
        <p className="text-muted-foreground">
          Für diese Veranstaltung gibt es kein Formular. Zusagen kannst du direkt in der
          Terminübersicht.
        </p>
      </div>
    );
  }

  return <EventRegistration tokenOverride={data.public_token} internal />;
}
