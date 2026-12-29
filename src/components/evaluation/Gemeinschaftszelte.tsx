import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Gruppentitel, Label } from "@/components/ui/label";
import { useVereinszelte } from "@/daten/vereinszelte";
import { useAuth } from "@/hooks/useAuth";
import { standflaeche } from "./lagerflaeche";
import { vereinszelt } from "./lagerzelte";

/** Auswahl der Zelte des Vereins für einen Lagerplan. */
export default function Gemeinschaftszelte({ gewaehlt, aenderbar, onWechsel }: {
  gewaehlt: string[];
  aenderbar: boolean;
  onWechsel: (ids: string[]) => void;
}) {
  const { hasPermission } = useAuth();
  const { data: alle = [] } = useVereinszelte();
  const pflegbar = hasPermission("events.moderate");
  const zurWahl = alle.filter((z) => !z.retired || gewaehlt.includes(z.id));
  const fehlende = zurWahl.filter((z) => !gewaehlt.includes(z.id));
  if (zurWahl.length === 0 && !pflegbar) return null;

  return (
    <>
      <div className="mb-1 flex flex-wrap items-center justify-between gap-x-3">
        <Gruppentitel className="text-sm">Gemeinschaftszelte einplanen</Gruppentitel>
        {aenderbar && zurWahl.length > 1 && (
          <Button variant="link" size="sm" className="h-11 px-0" onClick={() => onWechsel(fehlende.length > 0 ? zurWahl.map((z) => z.id) : [])}>
            {fehlende.length > 0 ? "Alle" : "Keine"}
          </Button>
        )}
      </div>
      {zurWahl.map((z) => {
        const imPlan = vereinszelt(z);
        return (
          <div key={z.id} className="flex items-center gap-2">
            <Checkbox
              id={`gemeinschaftszelt-${z.id}`}
              checked={gewaehlt.includes(z.id)}
              disabled={!aenderbar}
              onCheckedChange={(checked) => {
                onWechsel(checked ? [...gewaehlt, z.id] : gewaehlt.filter((id) => id !== z.id));
              }}
            />
            <Label htmlFor={`gemeinschaftszelt-${z.id}`} className="flex-1 cursor-pointer py-3 text-sm font-normal">
              {z.name}
              {imPlan && <span className="text-muted-foreground ml-1">({standflaeche(imPlan).toFixed(0)} m²)</span>}
            </Label>
          </div>
        );
      })}
      {pflegbar && (
        <Button asChild variant="link" size="sm" className="h-11 px-0">
          <Link to="/intern/zeltplaner/vereinszelte">Zelte und Standardaufbau pflegen</Link>
        </Button>
      )}
    </>
  );
}
