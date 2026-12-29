import { Info } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";

/**
 * Kleiner Knopf mit einer Erklärung im Aufklappfeld – für Stellen, an denen
 * kein Platz für den Text ist, etwa im Kopf einer Tabelle.
 *
 * Statt `title`: Den Tooltip eines `title` sieht nur, wer mit der Maus
 * darüberfährt. Der Knopf geht mit Tastatur, Finger und Screenreader.
 */
export function InfoKnopf({ thema, children }: {
  /** Wofür die Erklärung gilt; wird Teil des Knopfnamens („Erklärung: Sehen“). */
  thema: string;
  children: React.ReactNode;
}) {
  return (
    <Popover>
      <PopoverTrigger asChild>
        <button
          type="button"
          aria-label={`Erklärung: ${thema}`}
          className="inline-flex align-middle [@media(pointer:coarse)]:after:h-11 [@media(pointer:coarse)]:after:w-11 rounded-sm text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <Info size={13} />
        </button>
      </PopoverTrigger>
      <PopoverContent className="w-64 text-sm text-muted-foreground" align="center">
        {children}
      </PopoverContent>
    </Popover>
  );
}
