import { useRef, type KeyboardEvent, type ReactNode } from "react";
import type { LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

/** Ein Reiter der Leiste. */
export interface Reiter<T extends string> {
  id: T;
  label: string;
  icon?: LucideIcon;
  /** Kleine Zahl hinter der Beschriftung, z. B. die Zahl der Anmeldungen. */
  zahl?: number;
}

/**
 * Reiterleiste nach dem Muster der WAI-ARIA-Reiter: Nur der aktive Reiter
 * liegt in der Tab-Reihenfolge, die Pfeiltasten wechseln, Pos1 und Ende
 * springen an den Rand. Die Tafeln dazu liefert {@link Reitertafel}.
 *
 * @param praefix Gemeinsamer Anfang der Element-IDs, damit Reiter und Tafel
 *                einander per `aria-controls` und `aria-labelledby` finden.
 */
export function Reiterleiste<T extends string>({
  reiter, aktiv, onWechsel, praefix, beschriftung, className,
}: {
  reiter: Reiter<T>[];
  aktiv: T;
  onWechsel: (id: T) => void;
  praefix: string;
  beschriftung: string;
  className?: string;
}) {
  const knoepfe = useRef<(HTMLButtonElement | null)[]>([]);

  const taste = (e: KeyboardEvent, index: number) => {
    const ziel =
      e.key === "ArrowRight" ? (index + 1) % reiter.length
      : e.key === "ArrowLeft" ? (index - 1 + reiter.length) % reiter.length
      : e.key === "Home" ? 0
      : e.key === "End" ? reiter.length - 1
      : null;
    if (ziel === null) return;
    e.preventDefault();
    onWechsel(reiter[ziel].id);
    knoepfe.current[ziel]?.focus();
  };

  return (
    <div
      role="tablist"
      aria-label={beschriftung}
      // Die Grundlinie als Schatten statt als Rahmen: So kann der aktive
      // Reiter sie überdecken, ohne über die Leiste hinauszuragen – das
      // brächte beim seitlichen Rollen einen senkrechten Rollbalken.
      className={cn("flex gap-1 overflow-x-auto shadow-[inset_0_-1px_0_hsl(var(--border))]", className)}
    >
      {reiter.map((r, i) => {
        const an = r.id === aktiv;
        return (
          <button
            key={r.id}
            ref={(el) => (knoepfe.current[i] = el)}
            type="button"
            role="tab"
            id={`${praefix}-reiter-${r.id}`}
            aria-selected={an}
            aria-controls={`${praefix}-tafel-${r.id}`}
            tabIndex={an ? 0 : -1}
            onClick={() => onWechsel(r.id)}
            onKeyDown={(e) => taste(e, i)}
            className={cn(
              // Am Handy teilen sich die Reiter die Breite und brechen um, statt
              // die Leiste seitlich rollen zu lassen: Ein angeschnittener Reiter
              // am Rand wird leicht übersehen.
              "flex min-h-11 min-w-0 flex-1 flex-wrap items-center justify-center gap-x-1.5 border-b-2 px-2 py-1 text-center text-xs leading-tight transition-colors",
              "sm:flex-none sm:shrink-0 sm:flex-nowrap sm:justify-start sm:gap-2 sm:whitespace-nowrap sm:px-4 sm:py-0 sm:text-sm",
              "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2",
              an
                ? "border-primary font-semibold text-foreground"
                : "border-transparent font-medium text-muted-foreground hover:text-foreground",
            )}
          >
            {r.icon && <r.icon size={16} aria-hidden className="hidden sm:block" />}
            {r.label}
            {r.zahl !== undefined && (
              <span className="rounded-full bg-muted px-1.5 text-xs tabular-nums text-muted-foreground">{r.zahl}</span>
            )}
          </button>
        );
      })}
    </div>
  );
}

/**
 * Inhalt zu einem Reiter. Bleibt eingehängt, wenn er nicht aktiv ist, damit
 * Eingaben darin den Wechsel überstehen.
 */
export function Reitertafel({
  id, praefix, aktiv, children,
}: {
  id: string;
  praefix: string;
  aktiv: boolean;
  children: ReactNode;
}) {
  return (
    <div
      role="tabpanel"
      id={`${praefix}-tafel-${id}`}
      aria-labelledby={`${praefix}-reiter-${id}`}
      hidden={!aktiv}
      tabIndex={0}
      className="pt-6 focus-visible:outline-none"
    >
      {children}
    </div>
  );
}
