import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { cn } from "@/lib/utils";

/** Ein Eintrag einer Auswahlliste. */
export interface Wahl {
  wert: string;
  label: string | number;
}

interface AuswahlProps {
  wert: string;
  onWechsel: (wert: string) => void;
  optionen: Wahl[];
  platzhalter?: string;
  disabled?: boolean;
  /** Vergibt {@link Feld}, damit die Beschriftung zur Liste gehört. */
  id?: string;
  "aria-label"?: string;
  className?: string;
}

/** Auswahlliste, deren Einträge als Daten kommen. */
export function Auswahl({ wert, onWechsel, optionen, platzhalter, disabled, className, ...feld }: AuswahlProps) {
  return (
    <Select value={wert} onValueChange={onWechsel} disabled={disabled}>
      <SelectTrigger className={cn("h-9", className)} {...feld}>
        <SelectValue placeholder={platzhalter} />
      </SelectTrigger>
      <SelectContent>
        {optionen.map((o) => <SelectItem key={o.wert} value={o.wert}>{o.label}</SelectItem>)}
      </SelectContent>
    </Select>
  );
}

/** Auswahl aus einer Tabelle „Schlüssel → Bezeichnung“, in deren Reihenfolge. */
export const ausTabelle = (tabelle: Record<string, string | { label: string }>): Wahl[] =>
  Object.entries(tabelle).map(([wert, eintrag]) => ({
    wert, label: typeof eintrag === "string" ? eintrag : eintrag.label,
  }));

/** Auswahl aus Mitgliedern; der Wert ist die Kennung. */
export const ausMitgliedern = (mitglieder: { id: string; display_name: string }[]): Wahl[] =>
  mitglieder.map((m) => ({ wert: m.id, label: m.display_name }));
