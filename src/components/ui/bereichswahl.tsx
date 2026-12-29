import { cn } from "@/lib/utils";

/**
 * Leiste, die zwischen Bereichen einer Seite umschaltet. Anders als die
 * {@link Reiterleiste} zeigt sie nur einen Bereich zur Zeit; die übrigen sind
 * nicht im Dokument.
 */
export function Bereichswahl<T extends string>({ bereiche, aktiv, onWechsel, className }: {
  bereiche: readonly { id: NoInfer<T>; label: string }[];
  aktiv: T | undefined;
  onWechsel: (id: NoInfer<T>) => void;
  className?: string;
}) {
  return (
    <div className={cn("mb-4 flex flex-wrap gap-1 border-b", className)}>
      {bereiche.map(({ id, label }) => (
        <button
          key={id}
          type="button"
          onClick={() => onWechsel(id)}
          aria-current={id === aktiv ? "true" : undefined}
          className={cn(
            "-mb-px border-b-2 px-3 py-2 text-sm transition-colors",
            id === aktiv
              ? "border-primary font-semibold text-foreground"
              : "border-transparent font-medium text-muted-foreground hover:text-foreground",
          )}
        >
          {label}
        </button>
      ))}
    </div>
  );
}
