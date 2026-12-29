import { useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Maximize2, Minus, Plus, Printer, RefreshCw, Tent, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Gruppentitel, Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import { CLUB_TENTS } from "@/components/event-forms/types";
import { druckeLagerplan } from "./druckeLagerplan";
import { passtAuf, standflaeche, type GespeicherterPlatz, type Wiese } from "./lagerflaeche";
import { vereinszelt, type TentItem } from "./lagerzelte";
import TentVisualizer from "./TentVisualizer";
import Wiesenmass from "./Wiesenmass";
import { hinweiseZumPlan, useLagerplan } from "./useLagerplan";
import { useVollbildEbene } from "./useVollbildEbene";

interface Props {
  /** Weg zwischen zwei Zelten in Metern. */
  spacing: number;
  setSpacing: (v: number) => void;
  selectedClubTents: string[];
  setSelectedClubTents: (v: string[]) => void;
  saveSettings: (patch: Record<string, unknown>) => void;
  zelte: TentItem[];
  ohneGroesse: string[];
  standorte?: Record<string, GespeicherterPlatz> | null;
  wiese?: Wiese | null;
  /** Ob die angemeldete Person den Plan ändern darf; sonst ist er nur zum Ansehen. */
  aenderbar: boolean;
  eventTitle?: string;
  mapImagePath?: string | null;
  mapScale?: number | null;
}

/** Flächenrechner und verschiebbarer Lagerplan in der Auswertung einer Veranstaltung. */
export default function EvalAreaCalculator({
  spacing, setSpacing, selectedClubTents, setSelectedClubTents, saveSettings,
  zelte, ohneGroesse, standorte, wiese, aenderbar, eventTitle, mapImagePath, mapScale,
}: Props) {
  const blatt = useRef<HTMLDivElement>(null);
  const [gross, setGross] = useState(false);
  const hoehe = useVollbildEbene(gross, () => setGross(false));
  const plan = useLagerplan({
    zelte, gespeichert: standorte, weg: spacing, wiese, bildPfad: mapImagePath, massstab: mapScale,
    speichere: (tent_positions) => saveSettings({ tent_positions }),
  });
  const eng = useMemo(
    () => new Set([...plan.engstellen.flatMap(({ a, b }) => [a.id, b.id]), ...plan.daneben.map((z) => z.id)]),
    [plan]
  );
  const hinweise = hinweiseZumPlan(plan, spacing, ohneGroesse);
  const passung = wiese && !plan.bild && zelte.length > 0 ? passtAuf(plan.umriss, wiese) : null;
  const setzeWeg = (n: number) => {
    setSpacing(n);
    saveSettings({ spacing_m: n });
  };

  const zeichnung = (hoechstens: number) => (
    <TentVisualizer
      zelte={zelte} plaetze={plan.plaetze} umriss={plan.umriss} wiese={wiese ?? undefined} bild={plan.bild} eng={eng}
      hoechstens={hoechstens}
      onVersetzt={aenderbar ? plan.versetze : undefined}
    />
  );

  return (
    <div className="border rounded-lg p-4 mb-6" ref={blatt}>
      <h3 className="font-semibold mb-3 flex items-center gap-2 text-sm sm:text-base">
        <Tent size={18} /> Flächenrechner & Lagerplan
      </h3>

      {zelte.length === 0 && !plan.bild ? (
        <p className="rounded-lg border border-dashed p-4 text-sm text-muted-foreground">
          Noch keine Zelte. Sie kommen mit den Anmeldungen dazu oder über die Auswahl darunter.
        </p>
      ) : (
        <>
          <div className="flex flex-wrap items-center gap-2 mb-2">
            <Button variant="outline" size="sm" className="min-h-11" onClick={() => druckeLagerplan(blatt.current, plan.umriss, spacing, eventTitle)}>
              <Printer size={16} className="mr-1.5" /> Drucken
            </Button>
            {aenderbar && plan.vonHand && (
              <Button variant="outline" size="sm" className="min-h-11" onClick={plan.ordneNeu}>
                <RefreshCw size={16} className="mr-1.5" /> Neu anordnen
              </Button>
            )}
            <Button variant="outline" size="sm" className="min-h-11" onClick={() => setGross(true)}>
              <Maximize2 size={16} className="mr-1.5" /> Groß
            </Button>
          </div>
          <div className="rounded-lg border bg-white text-black p-1 sm:p-3">{zeichnung(460)}</div>
        </>
      )}

      {hinweise.length > 0 && (
        <ul className="mt-3 space-y-1 text-sm text-destructive">
          {hinweise.map((h) => <li key={h}>{h}</li>)}
        </ul>
      )}

      <div className="mt-4 grid gap-6 md:grid-cols-2">
        <div>
          <p className="text-3xl font-semibold tabular-nums">{plan.umriss.flaeche.toFixed(0)} m²</p>
          <p className="text-sm text-muted-foreground">
            Wiese von Seil zu Seil, Wege eingerechnet. Die Zelte selbst brauchen {plan.zeltflaeche.toFixed(0)} m².
          </p>
          {passung && <p className={`mt-1 text-sm font-medium ${passung.passt ? "" : "text-destructive"}`}>{passung.satz}</p>}
          {aenderbar && (
            <div className="mt-4 space-y-3 text-sm">
              <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Weg zwischen den Zelten">
                <span className="w-36">Weg dazwischen</span>
                <Button variant="outline" size="icon" className="h-11 w-11" aria-label="Weg um 0,5 m verringern" onClick={() => setzeWeg(Math.max(0, +(spacing - 0.5).toFixed(1)))} disabled={spacing <= 0}>
                  <Minus size={16} />
                </Button>
                <output className="w-14 text-center font-medium tabular-nums">{spacing.toFixed(1).replace(".", ",")} m</output>
                <Button variant="outline" size="icon" className="h-11 w-11" aria-label="Weg um 0,5 m erhöhen" onClick={() => setzeWeg(+(spacing + 0.5).toFixed(1))}>
                  <Plus size={16} />
                </Button>
              </div>
              {!plan.bild && (
                <div className="flex flex-wrap items-center gap-2">
                  <span className="w-36">Unsere Wiese</span>
                  <Wiesenmass wiese={wiese} onChange={(neu) => saveSettings({ wiese: neu })} />
                </div>
              )}
            </div>
          )}
        </div>

        <div>
          <Gruppentitel className="text-sm mb-1 block">Gemeinschaftszelte einplanen</Gruppentitel>
          {CLUB_TENTS.map((ct) => (
            <div key={ct.id} className="flex items-center gap-2">
              <Checkbox
                id={`gemeinschaftszelt-${ct.id}`}
                checked={selectedClubTents.includes(ct.id)}
                disabled={!aenderbar}
                onCheckedChange={(checked) => {
                  const next = checked ? [...selectedClubTents, ct.id] : selectedClubTents.filter((id) => id !== ct.id);
                  setSelectedClubTents(next);
                  saveSettings({ club_tents: next });
                }}
              />
              <Label htmlFor={`gemeinschaftszelt-${ct.id}`} className="flex-1 cursor-pointer py-3 text-sm font-normal">
                {ct.label}
                <span className="text-muted-foreground ml-1">({standflaeche(vereinszelt(ct.id)!).toFixed(0)} m²)</span>
              </Label>
            </div>
          ))}
        </div>
      </div>

      {gross && createPortal(
        <div role="dialog" aria-modal="true" aria-label="Lagerplan groß" className="fixed inset-0 z-50 overflow-auto bg-white text-black p-3">
          <div className="flex justify-end">
            <Button variant="ghost" size="icon" className="h-11 w-11" aria-label="Schließen" onClick={() => setGross(false)} autoFocus>
              <X size={20} />
            </Button>
          </div>
          {zeichnung(hoehe - 130)}
        </div>,
        document.body
      )}
    </div>
  );
}
