import { useState, type ReactNode } from "react";
import { Text } from "@/components/bibliothek/Bausteine";
import { useBildAdresse } from "@/hooks/useBibliothek";
import { Textbild } from "./Textbild";

interface Seite {
  name: string;
  bild: string;
  text: string;
}

function Lage({ pfad, alt, oben }: { pfad: string; alt: string; oben?: boolean }) {
  const adresse = useBildAdresse(pfad, "vorschau");
  const src = adresse?.preview ?? adresse?.full;
  return src ? <img src={src} alt={alt} className={oben ? "oben" : undefined} loading="lazy" /> : null;
}

/** Zwei gleich aufgenommene Bilder übereinander; Knöpfe oder Regler ziehen das zweite auf. */
export function Vergleich({ titel, seiten, nummern }: {
  /** Die Überschrift, die unmittelbar über dem Vergleich steht. */
  titel?: ReactNode;
  seiten: Seite[];
  nummern: ReadonlyMap<string, number>;
}) {
  const [anteil, setAnteil] = useState(0);
  // Der Knopf zieht den Vorhang sanft, der Regler folgt der Hand ohne Verzug.
  const [sanft, setSanft] = useState(false);
  const [links, rechts] = seiten;
  if (!links || !rechts) {
    return <>{titel}<div className="bilderreihe">{seiten.map((s) => <Textbild key={s.bild} bild={{ ...s, quelle: "", alt: s.name }} nummern={nummern} />)}</div></>;
  }
  const zweite = anteil >= 0.5;
  const ziehe = (neu: number) => { setSanft(true); setAnteil(neu); };
  return (
    <div className="vergleich">
      <div>
        {titel}
        <div className="lagen">
          {[links, rechts].map((s, i) => (
            <div key={s.name} className={zweite === (i === 1) ? "jetzt" : ""} aria-hidden={zweite !== (i === 1)}><Text inhalt={s.text} lesetext nummern={nummern} /></div>
          ))}
        </div>
      </div>
      <div className="wechsel">
        <div className={`zwei ${sanft ? "sanft" : ""}`} style={{ "--p": anteil } as React.CSSProperties}>
          <Lage pfad={links.bild} alt={links.name} />
          <Lage pfad={rechts.bild} alt={rechts.name} oben />
          <i aria-hidden />
        </div>
        <div className="regler" role="group" aria-label="Bilder vergleichen">
          <button type="button" aria-pressed={!zweite} onClick={() => ziehe(0)}>{links.name}</button>
          <input
            type="range" min={0} max={100} value={Math.round(anteil * 100)}
            aria-label={`Von ${links.name} zu ${rechts.name}`}
            onChange={(e) => { setSanft(false); setAnteil(Number(e.target.value) / 100); }}
          />
          <button type="button" aria-pressed={zweite} onClick={() => ziehe(1)}>{rechts.name}</button>
        </div>
      </div>
    </div>
  );
}
