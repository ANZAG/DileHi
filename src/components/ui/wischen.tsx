import { useRef, useState } from "react";
import { cn } from "@/lib/utils";

/** Ab diesem Anteil der Breite löst das Wischen aus; weniger schnappt zurück. */
const AUSLOESEN_AB = 0.35;
/** So weit muss der Finger gewandert sein, bevor feststeht, ob er wischt oder blättert. */
const RICHTUNG_AB_PX = 8;

interface WischenProps {
  /** Was nach links gewischt passiert, z. B. „Ausblenden“. Steht hinter der Zeile. */
  aktion: string;
  onWischen: () => void;
  className?: string;
  children: React.ReactNode;
}

/**
 * Zeile, die sich auf dem Handy nach links wegwischen lässt.
 *
 * Nur eine Abkürzung: Die Zeile muss denselben Knopf weiter selbst zeigen,
 * denn am Rechner und für Bildschirmleser gibt es kein Wischen. Mit der Maus
 * passiert hier nichts.
 */
export function Wischen({ aktion, onWischen, className, children }: WischenProps) {
  const [versatz, setVersatz] = useState(0);
  const [losgelassen, setLosgelassen] = useState(true);
  const zeile = useRef<HTMLDivElement>(null);
  const start = useRef<{ x: number; y: number; wischt: boolean | null } | null>(null);

  const beenden = () => {
    const breite = zeile.current?.offsetWidth ?? 0;
    const ausgeloest = start.current?.wischt && breite > 0 && -versatz > breite * AUSLOESEN_AB;
    start.current = null;
    setLosgelassen(true);
    if (ausgeloest) {
      setVersatz(-breite);
      onWischen();
    } else {
      setVersatz(0);
    }
  };

  return (
    <div ref={zeile} className={cn("relative overflow-hidden", className)}>
      <div
        aria-hidden="true"
        className="absolute inset-0 flex items-center justify-end rounded-md bg-muted px-3 text-xs font-medium text-muted-foreground"
        style={{ opacity: Math.min(1, -versatz / 60) }}
      >
        {aktion}
      </div>
      <div
        // Senkrechtes Blättern bleibt beim Browser; nur waagerecht übernimmt die
        // Zeile. Deckend, damit die Aktion dahinter erst beim Wischen auftaucht.
        className={cn(
          "relative touch-pan-y bg-card",
          losgelassen && "transition-transform duration-200 ease-out motion-reduce:transition-none",
        )}
        style={versatz ? { transform: `translateX(${versatz}px)` } : undefined}
        onPointerDown={(e) => {
          if (e.pointerType !== "touch") return;
          start.current = { x: e.clientX, y: e.clientY, wischt: null };
        }}
        onPointerMove={(e) => {
          const s = start.current;
          if (!s) return;
          const dx = e.clientX - s.x;
          const dy = e.clientY - s.y;
          if (s.wischt === null) {
            if (Math.abs(dx) < RICHTUNG_AB_PX && Math.abs(dy) < RICHTUNG_AB_PX) return;
            s.wischt = Math.abs(dx) > Math.abs(dy);
            if (s.wischt) {
              e.currentTarget.setPointerCapture(e.pointerId);
              setLosgelassen(false);
            }
          }
          if (s.wischt) setVersatz(Math.min(0, dx));
        }}
        onPointerUp={beenden}
        onPointerCancel={beenden}
      >
        {children}
      </div>
    </div>
  );
}
