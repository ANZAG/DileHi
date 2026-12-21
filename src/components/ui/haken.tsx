import { cn } from "@/lib/utils";

const STRICH = "[stroke-dasharray:1] animate-strich-zeichnen motion-reduce:animate-none";

interface HakenProps {
  /** Kantenlänge in Pixeln. */
  size?: number;
  /** Mit Kreis darum, für die große Bestätigung nach einem Formular. */
  kreis?: boolean;
  className?: string;
}

/**
 * Haken, der sich beim Erscheinen einmal kurz selbst zeichnet.
 *
 * Bestätigt ohne Worte, dass etwas geklappt hat. Form und Strich wie die
 * Symbole `Check` und `CheckCircle2`, damit er neben ihnen nicht fremd wirkt.
 * Wer „weniger Bewegung“ eingestellt hat, sieht ihn sofort fertig.
 */
export function Haken({ size = 16, kreis = false, className }: HakenProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      width={size}
      height={size}
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={cn("shrink-0", className)}
    >
      {kreis ? (
        <>
          <circle cx="12" cy="12" r="10" pathLength={1} transform="rotate(-90 12 12)" className={STRICH} />
          <path d="m9 12 2 2 4-4" pathLength={1} className={cn(STRICH, "[animation-delay:250ms]")} />
        </>
      ) : (
        // Von links gezogen, wie man einen Haken schreibt.
        <path d="m4 12 5 5L20 6" pathLength={1} className={STRICH} />
      )}
    </svg>
  );
}
