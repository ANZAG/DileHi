import { useState } from "react";
import { Minus, Move, Plus, RotateCcw, RotateCw } from "lucide-react";

interface Bedienung {
  drehe: (um: number) => void;
  naeher: (faktor: number) => void;
  schiebe: (an: boolean) => void;
}

/** Knöpfe zum Drehen, Vergrößern und Verschieben; das Wischen auf der Fläche bleibt daneben möglich. */
export function Griffe({ szene }: { szene: Bedienung }) {
  const [schiebt, setSchiebt] = useState(false);
  const umschalten = () => {
    setSchiebt(!schiebt);
    szene.schiebe(!schiebt);
  };
  return (
    <div className="griffe">
      <button type="button" aria-label="Nach links drehen" onClick={() => szene.drehe(-0.8)}><RotateCcw aria-hidden strokeWidth={1.7} /></button>
      <button type="button" aria-label="Nach rechts drehen" onClick={() => szene.drehe(0.8)}><RotateCw aria-hidden strokeWidth={1.7} /></button>
      <button type="button" aria-label="Näher heran" onClick={() => szene.naeher(1.35)}><Plus aria-hidden strokeWidth={1.7} /></button>
      <button type="button" aria-label="Weiter weg" onClick={() => szene.naeher(0.74)}><Minus aria-hidden strokeWidth={1.7} /></button>
      <button type="button" aria-label="Mit dem Finger oder der Maus verschieben statt drehen" title="Verschieben" aria-pressed={schiebt} onClick={umschalten}><Move aria-hidden strokeWidth={1.7} /></button>
    </div>
  );
}
