import { useMemo, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, Pause, Play, RotateCcw } from "lucide-react";
import { Text } from "@/components/bibliothek/Bausteine";
import { bilderfolge, brettZu, type Spielanleitung, type Spielbild } from "@/lib/spiele/anleitung";
import { liegtDaneben } from "@/lib/spiele/lage";
import { Textbild } from "../Textbild";
import { Brett } from "./Brett";
import { Wuerfel } from "./Wuerfel";
import { useAblauf, useImBlick } from "./useAblauf";

/** Die Anleitung eines Spiels: je Schritt ein kurzer Text, und das Brett macht ihn vor. */
export function Anleitung({ spiel, nummern }: { spiel: Spielanleitung; nummern: ReadonlyMap<string, number> }) {
  const brett = brettZu(spiel);
  const folgen = useMemo(() => bilderfolge(spiel.schritte, brett), [spiel, brett]);
  const ablage = useMemo(() => folgen.some((f) => f.some((b) => b.steine.some(liegtDaneben))), [folgen]);
  const [nr, setNr] = useState(0);
  const buehne = useRef<HTMLDivElement>(null);
  const ablauf = useAblauf(folgen[nr], useImBlick(buehne));
  const schritt = spiel.schritte[nr];
  const bild = schritt.bild ?? spiel.bild;
  const buehneNoetig = !!brett || !!bild || folgen.some((f) => f.some((b) => b.wurf));
  const letzter = nr === spiel.schritte.length - 1;
  return (
    <div className={`spielfeld ${buehneNoetig ? "" : "ohne-tisch"}`}>
      {buehneNoetig && <div className="tischplatte" ref={buehne}>
        {bild ? <Textbild key={bild} bild={{ bild, text: "", quelle: "", alt: `${spiel.name}: ${schritt.titel}` }} nummern={nummern} /> : brett ? <Brett art={brett} regeln={spiel.regeln} boden={spiel.boden} steine={ablauf.bild.steine} zeige={ablauf.bild.zeige} ablage={ablage} beschreibung={`${spiel.name}, Schritt ${nr + 1}: ${schritt.titel}`} /> : <Wurfplatz bild={ablauf.bild} nummer={ablauf.nummer} />}
        {brett && ablauf.bild.wurf && <Wuerfel augen={ablauf.bild.wurf} wurf={ablauf.nummer} />}
        {!bild && <p className="dazu" aria-live="polite">{ablauf.bild.text}</p>}
      </div>}
      <div className="spielschritt">
        <p className="wieweit">Schritt {nr + 1} von {spiel.schritte.length}</p>
        <h4>{schritt.titel}</h4>
        <Text inhalt={schritt.text} lesetext nummern={nummern} />
        {folgen[nr].length > 1 && <Abspieler ablauf={ablauf} />}
        <div className="blaettern-schritte">
          <button type="button" className="knopf still" disabled={nr === 0} onClick={() => setNr(nr - 1)}><ChevronLeft aria-hidden /> Zurück</button>
          <button type="button" className="knopf" disabled={letzter} onClick={() => setNr(nr + 1)}>Weiter <ChevronRight aria-hidden /></button>
        </div>
        <ol className="schrittpunkte" aria-label="Alle Schritte">
          {spiel.schritte.map((s, i) => <li key={i}><button type="button" aria-current={i === nr ? "step" : undefined} onClick={() => setNr(i)}><i>{i + 1}</i><span>{s.titel}</span></button></li>)}
        </ol>
      </div>
    </div>
  );
}

/** Anhalten, weiterlaufen, noch einmal: für alles, was sich Bild für Bild abspielt. */
export function Abspieler({ ablauf }: { ablauf: Pick<ReturnType<typeof useAblauf>, "laeuft" | "amEnde" | "halte" | "weiter" | "nochmal"> }) {
  if (ablauf.amEnde) return <button type="button" className="abspielen" onClick={ablauf.nochmal}><RotateCcw aria-hidden /> Noch einmal zeigen</button>;
  return ablauf.laeuft
    ? <button type="button" className="abspielen" onClick={ablauf.halte}><Pause aria-hidden /> Anhalten</button>
    : <button type="button" className="abspielen" onClick={ablauf.weiter}><Play aria-hidden /> Weiter zeigen</button>;
}

/** Der Tisch eines Würfelspiels: nur die Würfel, groß. */
function Wurfplatz({ bild, nummer }: { bild: Spielbild; nummer: number }) {
  return <div className="wurfplatz">{bild.wurf ? <Wuerfel augen={bild.wurf} wurf={nummer} /> : <Wuerfel augen={[6, 5, 4]} />}</div>;
}
