import { useId } from "react";
import { useBildAdresse } from "@/hooks/useBibliothek";
import type { Linienbild } from "@/lib/bibliothekKapitel";

/**
 * Liegt genau auf einer Zeichnung und lässt ihre Linien beim Scrollen entstehen:
 * unten die Fassung ohne Linien, darüber die fertige, sichtbar nur entlang der
 * Wege. So liegen Namen und Punkte immer richtig über den Linien. Wo der
 * Browser das nicht kann, bleibt die Lage aus und das fertige Bild steht da.
 */
export function Linienzug({ linien: { bild, ohne, feld: [links, oben, breite, hoehe], wege, bis = 48 } }: { linien: Linienbild }) {
  const maske = useId();
  const fertig = useBildAdresse(bild);
  const leer = useBildAdresse(ohne);
  const mit = fertig?.full ?? fertig?.preview;
  const darunter = leer?.full ?? leer?.preview;
  if (!mit || !darunter) return null;
  return (
    <svg className="linienzug" viewBox={`${links} ${oben} ${breite} ${hoehe}`} preserveAspectRatio="xMinYMin meet" aria-hidden style={{ "--bis": `${bis}%` } as React.CSSProperties}>
      <mask id={maske} maskUnits="userSpaceOnUse" x={links} y={oben} width={breite} height={hoehe}>
        {wege.map((w, i) => <path key={i} d={w.d} pathLength={1} strokeWidth={w.breite} />)}
      </mask>
      <image href={darunter} x={links} y={oben} width={breite} height={hoehe} preserveAspectRatio="none" />
      <image href={mit} x={links} y={oben} width={breite} height={hoehe} preserveAspectRatio="none" mask={`url(#${maske})`} />
    </svg>
  );
}
