import { useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Maximize2, Minus, Plus, Printer, RefreshCw, X } from "lucide-react";
import { Abschnitt } from "@/neu/components/anmeldung/Dashboard";
import Vereinszelte from "@/neu/components/zelte/Vereinszelte";
import { druckeLagerplan } from "@/components/evaluation/druckeLagerplan";
import { passtAuf, type GespeicherterPlatz, type Standardplatz, type Wiese } from "@/components/evaluation/lagerflaeche";
import type { Bildadresse } from "@/components/evaluation/platzbild";
import type { TentItem } from "@/components/evaluation/lagerzelte";
import TentVisualizer from "@/components/evaluation/TentVisualizer";
import Wiesenmass from "@/components/evaluation/Wiesenmass";
import { hinweiseZumPlan, useLagerplan } from "@/components/evaluation/useLagerplan";
import { useVollbildEbene } from "@/components/evaluation/useVollbildEbene";

interface Props {
  /** Weg zwischen zwei Zelten in Metern. */
  spacing: number;
  setSpacing: (v: number) => void;
  /** Welche Zelte des Vereins mitkommen; ohne Angabe stehen sie nicht zur Wahl. */
  selectedClubTents?: string[];
  setSelectedClubTents?: (v: string[]) => void;
  saveSettings: (patch: Record<string, unknown>) => void;
  zelte: TentItem[];
  /** Wie die Zelte des Vereins üblicherweise stehen. */
  standard: Standardplatz[];
  ohneGroesse: string[];
  standorte?: Record<string, GespeicherterPlatz> | null;
  wiese?: Wiese | null;
  aenderbar: boolean;
  /** Darf die Zelte des Vereins für alle Veranstaltungen ändern. */
  zeltePflegbar?: boolean;
  /** Plätze, die für Nachzügler frei bleiben; ohne Angabe stehen sie nicht zur Wahl. */
  freiePlaetze?: number;
  eventTitle?: string;
  bildadresse: Bildadresse;
  mapImagePath?: string | null;
  mapScale?: number | null;
  /** Zelte zum Dazunehmen; stehen zwischen Plan und Vereinszelten. */
  children?: React.ReactNode;
}

/** Lagerplan mit Platzbedarf in der Auswertung einer Veranstaltung. */
export default function EvalAreaCalculator({
  spacing, setSpacing, selectedClubTents, setSelectedClubTents, saveSettings,
  zelte, standard, ohneGroesse, standorte, wiese, aenderbar, zeltePflegbar = false, freiePlaetze, eventTitle, bildadresse, mapImagePath, mapScale, children,
}: Props) {
  const blatt = useRef<HTMLDivElement>(null);
  const [gross, setGross] = useState(false);
  const hoehe = useVollbildEbene(gross, () => setGross(false));
  const plan = useLagerplan({
    zelte, standard, gespeichert: standorte, weg: spacing, wiese, bildadresse, bildPfad: mapImagePath, massstab: mapScale,
    speichere: (tent_positions) => saveSettings({ tent_positions }),
  });
  const eng = useMemo(
    () => new Set([...plan.engstellen.flatMap(({ a, b }) => [a.id, b.id]), ...plan.daneben.map((z) => z.id)]),
    [plan],
  );
  const hinweise = hinweiseZumPlan(plan, spacing, ohneGroesse);
  const passung = wiese && !plan.bild && zelte.length > 0 ? passtAuf(plan.umriss, wiese) : null;
  const setzeWeg = (n: number) => { setSpacing(n); saveSettings({ spacing_m: n }); };
  const leer = zelte.length === 0 && !plan.bild;
  const zeichnung = (hoechstens: number) => (
    <TentVisualizer
      zelte={zelte} plaetze={plan.plaetze} umriss={plan.umriss} wiese={wiese ?? undefined} bild={plan.bild} eng={eng}
      hoechstens={hoechstens} onVersetzt={aenderbar ? plan.versetze : undefined}
    />
  );

  return (
    <div ref={blatt}>
      <Abschnitt
        titel="Aufstellung"
        zusatz={!leer && (
          <div className="planknoepfe">
            {aenderbar && plan.vonHand && <button type="button" className="rund" onClick={plan.ordneNeu} aria-label="Zelte neu anordnen" title="Neu anordnen"><RefreshCw size={20} /></button>}
            <button type="button" className="rund" onClick={() => druckeLagerplan(blatt.current, plan.umriss, spacing, zelte, eventTitle)} aria-label="Stellplan drucken" title="Drucken"><Printer size={20} /></button>
            <button type="button" className="rund" onClick={() => setGross(true)} aria-label="Stellplan groß zeigen" title="Groß zeigen"><Maximize2 size={20} /></button>
          </div>
        )}
      >
        {leer
          ? <p>Noch keine Zelte. {eventTitle === undefined ? "Trag unten das erste ein oder tippe eines vom Verein an." : "Sie kommen mit den Anmeldungen dazu, oder du stellst sie hier unten dazu."}</p>
          : (
            <>
              <div className="lagerplan">{zeichnung(460)}</div>
              {hinweise.length > 0 && <ul className="planhinweise">{hinweise.map((h) => <li key={h}>{h}</li>)}</ul>}
              <div className="planfuss">
                <p>
                  <b>{plan.umriss.flaeche.toFixed(0)} m²</b>
                  <small>Wiese von Seil zu Seil, Wege eingerechnet. Die Zelte selbst brauchen {plan.zeltflaeche.toFixed(0)} m².{passung && <> <strong className={passung.passt ? "" : "fehlt"}>{passung.satz}</strong></>}</small>
                </p>
                {aenderbar && (
                  <div className="planmasse">
                    <div className="stufen" role="group" aria-label="Weg zwischen den Zelten">
                      <span>Weg dazwischen</span>
                      <button type="button" className="rund" aria-label="Weg um 0,5 m verringern" onClick={() => setzeWeg(Math.max(0, +(spacing - 0.5).toFixed(1)))} disabled={spacing <= 0}><Minus size={18} /></button>
                      <output>{spacing.toFixed(1).replace(".", ",")} m</output>
                      <button type="button" className="rund" aria-label="Weg um 0,5 m erhöhen" onClick={() => setzeWeg(+(spacing + 0.5).toFixed(1))}><Plus size={18} /></button>
                    </div>
                    {freiePlaetze !== undefined && <div className="stufen" role="group" aria-label="Plätze freihalten">
                      <span>Plätze frei</span>
                      <button type="button" className="rund" aria-label="Ein freier Platz weniger" onClick={() => saveSettings({ plan_freie_plaetze: freiePlaetze - 1 })} disabled={freiePlaetze <= 0}><Minus size={18} /></button>
                      <output>{freiePlaetze}</output>
                      <button type="button" className="rund" aria-label="Einen Platz mehr freihalten" onClick={() => saveSettings({ plan_freie_plaetze: freiePlaetze + 1 })}><Plus size={18} /></button>
                    </div>}
                    {!plan.bild && <div className="stufen"><span>Unsere Wiese</span><Wiesenmass wiese={wiese} onChange={(neu) => saveSettings({ wiese: neu })} /></div>}
                  </div>
                )}
              </div>
            </>
          )}
      </Abschnitt>

      {children}

      {selectedClubTents && (
        <Vereinszelte
          gewaehlt={selectedClubTents}
          pflegbar={zeltePflegbar}
          onWahl={aenderbar ? (club_tents) => { setSelectedClubTents?.(club_tents); saveSettings({ club_tents }); } : undefined}
        />
      )}

      {gross && createPortal(
        <div role="dialog" aria-modal="true" aria-label="Stellplan" className="verw planvoll">
          <button type="button" className="rund" aria-label="Schließen" onClick={() => setGross(false)} autoFocus><X size={20} /></button>
          {zeichnung(hoehe - 120)}
        </div>,
        document.body,
      )}
    </div>
  );
}
