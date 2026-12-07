import { useEffect, useRef, useState } from "react";
import { useNavigate, useParams, useLocation } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { EINBLENDEN_SEITE } from "@/lib/einblenden";
import { ArrowLeft, FileText, ClipboardList } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ladeVeranstaltungKopf, veranstaltungSchluessel } from "@/daten/veranstaltungen";
import EventFormBuilder from "./EventFormBuilder";
import EventFormEvaluation from "./EventFormEvaluation";
import { SEITE } from "@/lib/layout";

type Tab = "formular" | "anmeldungen";

/**
 * Formular und Anmeldungen einer Veranstaltung – eine Seite, zwei Reiter.
 * Beide Adressen bleiben gültig und wählen nur den Reiter vor.
 *
 * @param gliederung „reiter“ zeigt die Anmeldungen in flachen Reitern
 *                   (Übersicht, Teilnehmende, Versorgung & Lager, Formular)
 *                   statt der zwei Reiter mit gestapelten Abschnitten.
 */
export default function EventFormPage({
  initialTab,
  gliederung = "abschnitte",
}: {
  initialTab: Tab;
  gliederung?: "abschnitte" | "reiter";
}) {
  const { eventId } = useParams<{ eventId: string }>();
  const navigate = useNavigate();
  const location = useLocation();
  const [tab, setTab] = useState<Tab>(initialTab);

  // Der Zustand wird beim Wechsel mitgegeben, soll den Effekt aber nicht auslösen.
  const locationRef = useRef(location);
  locationRef.current = location;

  // Adresszeile beim Reiterwechsel mitführen, damit ein kopierter Link auf den
  // richtigen Reiter zeigt. Nur der Reiter löst aus, nicht der Pfad: Sonst
  // navigierte das Verlassen der Seite sofort wieder hierher zurück.
  const syncedTab = useRef(initialTab);
  useEffect(() => {
    if (syncedTab.current === tab) return;
    syncedTab.current = tab;
    navigate(
      tab === "formular"
        ? `/intern/veranstaltungen/${eventId}/formular`
        : `/intern/veranstaltungen/${eventId}/auswertung`,
      { replace: true, state: locationRef.current.state }
    );
  }, [tab, eventId, navigate]);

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

  if (gliederung === "reiter") {
    return (
      <div className={SEITE}>
        <div className={EINBLENDEN_SEITE}>
          <Kopf titel={event?.title} onBack={handleBack} />
          <EventFormEvaluation embedded gliederung="reiter" formular={<EventFormBuilder embedded />} />
        </div>
      </div>
    );
  }

  const tabs: { id: Tab; label: string; icon: typeof FileText }[] = [
    { id: "formular", label: "Formular", icon: FileText },
    { id: "anmeldungen", label: "Anmeldungen", icon: ClipboardList },
  ];

  return (
    <div className={SEITE}>
      <div className={EINBLENDEN_SEITE}>
        <Kopf titel={event?.title} onBack={handleBack} />

        <div className="flex gap-1 border-b mb-6" role="tablist">
          {tabs.map((t) => (
            <button
              key={t.id}
              id={`reiter-${t.id}`}
              role="tab"
              aria-selected={tab === t.id}
              aria-controls={`tafel-${t.id}`}
              onClick={() => setTab(t.id)}
              className={`flex items-center gap-2 px-4 py-2.5 text-sm font-medium border-b-2 -mb-px transition-colors ${
                tab === t.id
                  ? "border-primary text-foreground font-semibold"
                  : "border-transparent text-muted-foreground hover:text-foreground"
              }`}
            >
              <t.icon size={16} /> {t.label}
            </button>
          ))}
        </div>

        {/* Beide Reiter bleiben eingehängt: Der Baukasten hält ungespeicherte
            Änderungen im Zustand, die beim Wechseln sonst verloren gingen. */}
        <div id="tafel-formular" role="tabpanel" aria-labelledby="reiter-formular" hidden={tab !== "formular"}>
          <EventFormBuilder embedded />
        </div>
        <div id="tafel-anmeldungen" role="tabpanel" aria-labelledby="reiter-anmeldungen" hidden={tab !== "anmeldungen"}>
          <EventFormEvaluation embedded />
        </div>
      </div>
    </div>
  );
}

function Kopf({ titel, onBack }: { titel?: string; onBack: () => void }) {
  return (
    <div className="flex items-center gap-3 mb-4">
      <Button variant="ghost" size="icon" onClick={onBack} aria-label="Zurück">
        <ArrowLeft size={20} />
      </Button>
      <div className="flex-1 min-w-0">
        <h1 className="font-serif text-xl sm:text-2xl font-bold truncate">
          {titel ?? "Veranstaltung"}
        </h1>
        <p className="text-sm text-muted-foreground">Formular und Anmeldungen</p>
      </div>
    </div>
  );
}
