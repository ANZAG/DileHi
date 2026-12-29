import { useQuery } from "@tanstack/react-query";
import { HelpCircle } from "lucide-react";
import { einfuehrungSchluessel, ladeHilfetexte } from "@/daten/einfuehrung";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { useWoerter } from "@/hooks/useBranding";
import { einsetzen } from "@/lib/organisationsform";

/**
 * Zwei Sätze Erklärung, direkt neben dem Feld.
 *
 * Die Texte stehen in der Datenbank (`onboarding_help`) und lassen sich unter
 * Verwaltung → System anpassen. Gibt es zum Schlüssel keinen Text, erscheint
 * gar nichts.
 *
 *   <Label>Zeltmasse <Hilfe k="zeltmasse" /></Label>
 */
export function Hilfe({ k }: { k: string }) {
  // Hilfetexte dürfen Platzhalter tragen: „{leitung}“ wird zu „Vorstand“
  // oder „Ansprechpartner“, je nach Form der Organisation.
  const woerter = useWoerter();
  const { data } = useQuery({
    queryKey: einfuehrungSchluessel.hilfetexte(),
    queryFn: ladeHilfetexte,
    staleTime: 60 * 60 * 1000,
    retry: 1,
  });

  const eintrag = data?.find((h) => h.key === k);
  if (!eintrag) return null;

  return (
    <Popover>
      <PopoverTrigger asChild>
        <button
          type="button"
          aria-label={eintrag.title ? `Hilfe: ${einsetzen(eintrag.title, woerter)}` : "Hilfe"}
          className="inline-flex align-middle [@media(pointer:coarse)]:after:h-11 [@media(pointer:coarse)]:after:w-11 text-muted-foreground hover:text-foreground transition-colors ml-1"
        >
          <HelpCircle size={14} />
        </button>
      </PopoverTrigger>
      <PopoverContent className="w-72 text-sm" align="start">
        {eintrag.title && <p className="font-medium mb-1">{einsetzen(eintrag.title, woerter)}</p>}
        <p className="text-muted-foreground leading-relaxed">{einsetzen(eintrag.text, woerter)}</p>
      </PopoverContent>
    </Popover>
  );
}

export default Hilfe;
