import { useEffect, useRef, useState } from "react";
import type { Brettszene, Brettstand } from "@/lib/brett3d/brettszene";
import type { Bodenzeichen } from "@/lib/spiele/anleitung";
import { brettVon } from "@/lib/spiele/bretter";
import { useNaehe } from "@/neu/hooks/useNaehe";
import { Griffe } from "../Griffe";
import { Brettgrund } from "./Brettgrund";

const VORLAUF = 400;

interface Brett3dprops {
  stand: Brettstand;
  boden?: readonly Bodenzeichen[];
  tippe?: (ort: string) => void;
  /** Für Vorleseprogramme. */
  beschreibung: string;
  /** Steht da, wenn der Browser kein 3D kann. */
  ersatz: React.ReactNode;
}

/** Ein Spielbrett zum Drehen; es lädt erst, wenn es in die Nähe kommt. */
export function Brett3d({ stand, boden, tippe, beschreibung, ersatz }: Brett3dprops) {
  const rahmen = useRef<HTMLDivElement>(null);
  const flaeche = useRef<HTMLDivElement>(null);
  const zeichnung = useRef<SVGSVGElement>(null);
  const nah = useNaehe(rahmen, VORLAUF);
  const [szene, setSzene] = useState<Brettszene | null>(null);
  const [gescheitert, setGescheitert] = useState(false);
  const beimTippen = useRef(tippe);
  beimTippen.current = tippe;

  useEffect(() => {
    const ziel = flaeche.current;
    if (!nah || !ziel) return;
    let weg = false;
    let offen: Brettszene | null = null;
    import("@/lib/brett3d/brettszene")
      .then(({ richteBrettEin }) => {
        if (weg) return;
        offen = richteBrettEin(ziel, (ort) => beimTippen.current?.(ort));
        setSzene(offen);
      })
      .catch(() => { if (!weg) setGescheitert(true); });
    return () => { weg = true; offen?.schliessen(); setSzene(null); };
  }, [nah]);
  useEffect(() => { if (szene && zeichnung.current) szene.zeige(stand, zeichnung.current); }, [szene, stand]);

  if (gescheitert) return <>{ersatz}<p className="dazu">Dein Browser kann hier kein 3D zeigen.</p></>;
  const { breite, hoehe } = brettVon(stand.art);
  return (
    <div className="brett3d" ref={rahmen} style={{ "--form": breite / (0.9 * hoehe + 0.08 * breite) } as React.CSSProperties}>
      {/* Aus der unsichtbaren Zeichnung wird die Oberfläche des Bretts; ihre Farben kommen aus dem Stylesheet. */}
      <svg ref={zeichnung} className={`vorlage ${stand.art === "tisch" || stand.art === "platz" ? `auf-${stand.art}` : ""}`} viewBox={`0 0 ${breite} ${hoehe}`} aria-hidden><Brettgrund art={stand.art} boden={boden} /></svg>
      <div className="leinwand" ref={flaeche} role="img" aria-label={`${beschreibung}, in 3D`} />
      {!szene && <p className="laedt">3D-Ansicht lädt …</p>}
      {szene && <Griffe szene={szene} />}
    </div>
  );
}
