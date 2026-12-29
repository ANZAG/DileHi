import { Checkbox } from "@/components/ui/checkbox";
import { Gruppentitel, Label } from "@/components/ui/label";
import { CLUB_TENTS } from "@/lib/formularfelder";
import { standflaeche } from "./lagerflaeche";
import { vereinszelt } from "./lagerzelte";

/** Auswahl der Zelte des Vereins für den Lagerplan einer Veranstaltung. */
export default function Gemeinschaftszelte({ gewaehlt, aenderbar, onWechsel }: {
  gewaehlt: string[];
  aenderbar: boolean;
  onWechsel: (ids: string[]) => void;
}) {
  return (
    <>
      <Gruppentitel className="text-sm mb-1 block">Gemeinschaftszelte einplanen</Gruppentitel>
      {CLUB_TENTS.map((ct) => (
        <div key={ct.id} className="flex items-center gap-2">
          <Checkbox
            id={`gemeinschaftszelt-${ct.id}`}
            checked={gewaehlt.includes(ct.id)}
            disabled={!aenderbar}
            onCheckedChange={(checked) => {
              onWechsel(checked ? [...gewaehlt, ct.id] : gewaehlt.filter((id) => id !== ct.id));
            }}
          />
          <Label htmlFor={`gemeinschaftszelt-${ct.id}`} className="flex-1 cursor-pointer py-3 text-sm font-normal">
            {ct.label}
            <span className="text-muted-foreground ml-1">({standflaeche(vereinszelt(ct.id)!).toFixed(0)} m²)</span>
          </Label>
        </div>
      ))}
    </>
  );
}
