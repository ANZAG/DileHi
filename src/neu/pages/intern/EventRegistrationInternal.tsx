import { useParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { ladeFormularZugang, veranstaltungSchluessel } from "@/daten/veranstaltungen";
import EventRegistration from "@/neu/pages/EventRegistration";
import { Ladekreis } from "@/components/ui/ladekreis";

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
    return <Ladekreis text="Formular wird geladen …" className="min-h-[40vh]" />;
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
