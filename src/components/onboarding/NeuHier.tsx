import { Compass, HelpCircle, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useToast } from "@/hooks/use-toast";
import { NEUE_ANSICHT } from "@/lib/neueAnsicht";
import { useOnboarding, fuehrungStarten } from "./useOnboarding";

/**
 * Das Angebot einer Einführung – als Streifen, nicht als Fenster.
 *
 * Ein Streifen über dem Inhalt fragt, statt zu übernehmen: Er ist zu sehen,
 * hält aber niemanden auf.
 *
 * Er erscheint nur, solange die Tour unberührt ist. Erreichbar bleibt sie über
 * das Fragezeichen neben der Überschrift. Die Touren beschreiben die neue
 * Ansicht; in der bisherigen wird deshalb keine angeboten.
 */
export function NeuHier({ tour, text, anlass }: {
  tour: string;
  text?: string;
  /** Kennung eines Anlasses, zu dem die Tour noch einmal angeboten wird, auch wenn jemand sie schon kennt. */
  anlass?: string;
}) {
  const { streifenOffen, streifenSchliessen } = useOnboarding();
  const { toast } = useToast();

  if (!NEUE_ANSICHT || !streifenOffen(tour, anlass)) return null;
  const weg = () => streifenSchliessen(anlass ?? tour);

  return (
    <div className="neuhier mb-6 flex flex-wrap items-center gap-3 rounded-lg border border-primary/30 bg-primary/5 px-4 py-3">
      <Compass size={18} className="text-primary shrink-0" />
      <p className="text-sm flex-1 min-w-40">
        {text ?? "Neu hier? Ich zeige dir in zwei Minuten, was wo liegt."}
      </p>
      <div className="flex items-center gap-1 shrink-0">
        <Button size="sm" onClick={() => { if (anlass) void weg(); fuehrungStarten(tour); }}>
          Zeig mir das
        </Button>
        <button
          onClick={() => {
            void weg();
            // Wer wegklickt, meint es meistens so – aber er soll wissen, wo
            // die Einführung liegt, falls er sie doch noch braucht.
            toast({
              title: "Alles klar",
              description: "Die Einführung findest du jederzeit beim Fragezeichen neben der Überschrift.",
            });
          }}
          aria-label="Angebot ausblenden"
          title="Später"
          className="p-2 rounded-md text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
        >
          <X size={16} />
        </button>
      </div>
    </div>
  );
}

/**
 * Das Fragezeichen im Kopf eines Bereichs.
 *
 * Hält die Einführung auffindbar, auch wenn der Streifen weg ist. Gibt es für
 * den Bereich nichts zu zeigen (abgeschaltetes Modul, fehlendes Recht,
 * bisherige Ansicht), erscheint es nicht.
 */
export function TourKnopf({ tour, titel = "Einführung" }: { tour: string; titel?: string }) {
  const { schritteFuer, bereit } = useOnboarding();

  if (!NEUE_ANSICHT || !bereit || schritteFuer(tour).length === 0) return null;

  return (
    <button
      type="button"
      onClick={() => fuehrungStarten(tour)}
      aria-label={titel}
      title={titel}
      className="inline-flex h-8 shrink-0 items-center gap-1.5 px-2 text-xs rounded-md text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
    >
      <HelpCircle size={15} />
      <span className="sr-only sm:not-sr-only">{titel}</span>
    </button>
  );
}

/**
 * Die Überschrift einer Seite mit dem Fragezeichen dahinter.
 *
 * Eine Stelle für alle Seiten, damit das Fragezeichen überall gleich zur
 * Schrift sitzt: gleiche Grösse, Zeilenhöhe genau eine Schrifthöhe, beides auf
 * dieselbe Mitte.
 */
export function SeitenTitel({ tour, titel, children }: {
  tour: string;
  titel?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex items-center gap-1 flex-wrap min-w-0">
      <h1 className="font-serif text-2xl sm:text-3xl font-bold leading-none py-1">{children}</h1>
      <TourKnopf tour={tour} titel={titel} />
    </div>
  );
}

