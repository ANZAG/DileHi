import { useMemo, useState } from "react";
import { RefreshCw } from "lucide-react";
import { Rueckfrage } from "@/components/ui/rueckfrage";
import type { Aufbauplatz, Vereinszelt } from "@/daten/vereinszelte";
import { Abschnitt } from "@/neu/components/anmeldung/Dashboard";
import TentVisualizer from "@/components/evaluation/TentVisualizer";
import { vereinszelt } from "@/components/evaluation/lagerzelte";
import { alsStandardaufbau, standardaufbau } from "@/components/evaluation/standardplaetze";
import { hinweiseZumPlan, useLagerplan } from "@/components/evaluation/useLagerplan";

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
    <Abschnitt
      titel="So bauen wir üblicherweise auf"
      zusatz={(standard.length > 0 || plan.vonHand) && !verwerfen && (
        <div className="planknoepfe"><button type="button" className="rund" onClick={() => setVerwerfen(true)} aria-label="Zelte neu anordnen" title="Neu anordnen"><RefreshCw size={20} /></button></div>
      )}
    >
      <p className="dash-hinweis zeltpflege">Schieb die Zelte zurecht. Jeder neue Stellplan beginnt so, alle weiteren Zelte kommen in die Lücken und ringsum.</p>
      {verwerfen && (
        <Rueckfrage
          className="planersatz"
          frage="Alle Zelte neu anordnen?"
          hinweis="Der jetzige Standardaufbau geht dabei verloren. Pläne, in denen schon Zelte verschoben sind, bleiben, wie sie sind."
          bestaetigen="Neu anordnen"
          onBestaetigen={() => { setVerwerfen(false); plan.ordneNeu(); }}
          onAbbrechen={() => setVerwerfen(false)}
        />
      )}
      <div className="lagerplan">
        <TentVisualizer zelte={imPlan} plaetze={plan.plaetze} umriss={plan.umriss} eng={eng} hoechstens={460} onVersetzt={plan.versetze} />
      </div>
      {hinweise.length > 0 && <ul className="planhinweise">{hinweise.map((h) => <li key={h}>{h}</li>)}</ul>}
    </Abschnitt>
  );
}
