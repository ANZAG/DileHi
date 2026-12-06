import { ChevronDown } from "lucide-react";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";

interface Props {
  /** Kennung, unter der der Zustand gemerkt wird. */
  id: string;
  titel: string;
  /** Kurze Angabe hinter dem Titel, z. B. „(12)“ für die Zahl der Anmeldungen. */
  zusatz?: string;
  offen: boolean;
  onOffenChange: (offen: boolean) => void;
  children: React.ReactNode;
}

/**
 * Zuklappbarer Abschnitt der Auswertung. Die Überschrift ist zugleich die
 * Schaltfläche, damit sie in der Liste der Überschriften auftaucht und sich
 * von dort aus öffnen lässt.
 */
export default function AuswertungAbschnitt({ id, titel, zusatz, offen, onOffenChange, children }: Props) {
  const titelId = `abschnitt-${id}-titel`;
  return (
    <Collapsible asChild open={offen} onOpenChange={onOffenChange}>
      <section aria-labelledby={titelId} className="mb-2">
        <h2 id={titelId}>
          <CollapsibleTrigger className="flex w-full items-center justify-between gap-3 border-b py-3 px-1 text-left text-base font-semibold rounded-sm transition-colors hover:bg-accent/30 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring [&[data-state=open]>svg]:rotate-180">
            <span>
              {titel}
              {zusatz && <> <span className="text-sm font-normal text-muted-foreground">{zusatz}</span></>}
            </span>
            <ChevronDown size={18} aria-hidden className="shrink-0 text-muted-foreground transition-transform" />
          </CollapsibleTrigger>
        </h2>
        <CollapsibleContent className="pt-4">{children}</CollapsibleContent>
      </section>
    </Collapsible>
  );
}
