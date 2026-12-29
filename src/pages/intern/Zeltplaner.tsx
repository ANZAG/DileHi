import { useEffect, useMemo, useState } from "react";
import { Seitenkopf } from "@/components/intern/Seitenkopf";
import EigeneZelte from "@/components/evaluation/EigeneZelte";
import EvalAreaCalculator from "@/components/evaluation/EvalAreaCalculator";
import { LEERER_PLAN, liesPlan, merkePlan, type FreierPlan } from "@/components/evaluation/freierPlan";
import { eigenesZelt, type TentItem } from "@/components/evaluation/lagerzelte";
import { Button } from "@/components/ui/button";
import { Feld } from "@/components/ui/feld";
import { Input } from "@/components/ui/input";
import { Rueckfrage } from "@/components/ui/rueckfrage";
import { EINBLENDEN_SEITE } from "@/lib/einblenden";
import { SEITE } from "@/lib/layout";

/**
 * Lagerplan ohne Veranstaltung: Zelte von Hand eintragen, verschieben, Fläche
 * ablesen und drucken – auch für Lager, die nicht die des Vereins sind.
 */
export default function Zeltplaner() {
  const [plan, setPlan] = useState(liesPlan);
  const [fragt, setFragt] = useState(false);
  // Der Lagerplan merkt sich Verschobenes selbst; ein neuer Plan braucht ihn frisch.
  const [ausgabe, setAusgabe] = useState(0);
  const aendere = (teil: Partial<FreierPlan>) => setPlan((alt) => ({ ...alt, ...teil }));
  useEffect(() => merkePlan(plan), [plan]);

  const zelte = useMemo(() => plan.zelte.map(eigenesZelt).filter((z): z is TentItem => z !== null), [plan.zelte]);

  return (
    <div className={SEITE}>
      <div className={EINBLENDEN_SEITE}>
        <Seitenkopf
          krumen={[{ label: "Veranstaltungen", to: "/intern/veranstaltungen" }]}
          titel="Zeltplaner"
          untertitel="Für jedes Lager, auch ohne Veranstaltung. Dein Plan bleibt auf diesem Gerät."
          aktion={plan !== LEERER_PLAN && plan.zelte.length > 0 && (
            <Button variant="outline" size="sm" aria-expanded={fragt} onClick={() => setFragt(!fragt)}>Neuer Plan</Button>
          )}
        />
        {fragt && (
          <Rueckfrage
            className="mb-4"
            frage="Neuen Plan beginnen?"
            hinweis="Der jetzige wird dabei verworfen."
            bestaetigen="Neu beginnen"
            onBestaetigen={() => { setPlan(LEERER_PLAN); setAusgabe(ausgabe + 1); setFragt(false); }}
            onAbbrechen={() => setFragt(false)}
          />
        )}
        <div className="mb-4 max-w-sm">
          <Feld label="Wofür ist der Plan? (optional)">
            <Input value={plan.titel} placeholder="z. B. Lager im Juni" onChange={(e) => aendere({ titel: e.target.value })} />
          </Feld>
        </div>
        <EvalAreaCalculator
          key={ausgabe}
          spacing={plan.spacing_m}
          setSpacing={(spacing_m) => aendere({ spacing_m })}
          saveSettings={aendere}
          zelte={zelte}
          ohneGroesse={[]}
          standorte={plan.tent_positions}
          wiese={plan.wiese}
          aenderbar
          eventTitle={plan.titel}
          leer="Noch keine Zelte. Trag unten das erste ein."
        >
          <EigeneZelte zelte={plan.zelte} onWechsel={(neu) => aendere({ zelte: neu })} />
        </EvalAreaCalculator>
      </div>
    </div>
  );
}
