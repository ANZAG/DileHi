import { useMemo, useState } from "react";
import { RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Rueckfrage } from "@/components/ui/rueckfrage";
import type { Aufbauplatz, Vereinszelt } from "@/daten/vereinszelte";
import TentVisualizer from "./TentVisualizer";
import { vereinszelt } from "./lagerzelte";
import { alsStandardaufbau, standardaufbau } from "./standardplaetze";
import { hinweiseZumPlan, useLagerplan } from "./useLagerplan";

/** Üblicher Weg zwischen zwei Zelten; so weit rückt ein neues von seinen Nachbarn ab. */
const WEG = 1;

/**
 * Der Standardaufbau zum Verschieben: So stehen die Zelte des Vereins in jedem
 * neuen Lagerplan.
 *
 * @param onWechsel Bekommt die Plätze aller Zelte oder `null`, wenn der Aufbau verworfen ist.
 */
export default function Standardaufbau({ zelte, onWechsel }: {
  zelte: Vereinszelt[];
  onWechsel: (plaetze: Record<string, Aufbauplatz> | null) => void;
}) {
  const [verwerfen, setVerwerfen] = useState(false);
  const imPlan = useMemo(() => zelte.flatMap((z) => vereinszelt(z) ?? []), [zelte]);
  const standard = useMemo(() => standardaufbau(zelte), [zelte]);
  const plan = useLagerplan({
    zelte: imPlan, standard, weg: WEG,
    speichere: (standorte) => onWechsel(standorte && alsStandardaufbau(zelte, standorte)),
  });
  const eng = useMemo(() => new Set(plan.engstellen.flatMap(({ a, b }) => [a.id, b.id])), [plan]);
  const hinweise = hinweiseZumPlan(plan, WEG, []);

  return (
    <>
      <div className="rounded-lg border bg-white p-1 text-black sm:p-3">
        <TentVisualizer
          zelte={imPlan} plaetze={plan.plaetze} umriss={plan.umriss} eng={eng} hoechstens={460}
          onVersetzt={plan.versetze}
        />
      </div>
      {hinweise.length > 0 && (
        <ul className="mt-3 space-y-1 text-sm text-destructive">
          {hinweise.map((h) => <li key={h}>{h}</li>)}
        </ul>
      )}
      {verwerfen ? (
        <Rueckfrage
          className="mt-3"
          frage="Alle Zelte neu anordnen?"
          hinweis="Der jetzige Standardaufbau geht dabei verloren. Pläne, in denen schon Zelte verschoben sind, bleiben, wie sie sind."
          bestaetigen="Neu anordnen"
          onBestaetigen={() => { setVerwerfen(false); plan.ordneNeu(); }}
          onAbbrechen={() => setVerwerfen(false)}
        />
      ) : (standard.length > 0 || plan.vonHand) && (
        <Button variant="outline" size="sm" className="mt-3 min-h-11" onClick={() => setVerwerfen(true)}>
          <RefreshCw size={16} className="mr-1.5" /> Neu anordnen
        </Button>
      )}
    </>
  );
}
