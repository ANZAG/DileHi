import { cn } from "@/lib/utils";

/** Drehender Kreis in der Mitte einer Seite, die noch lädt. */
export function Ladekreis({ text = "Seite wird geladen …", className = "min-h-[60vh]" }: {
  /** Nur für Bildschirmleser. */
  text?: string;
  /** Die Höhe, die frei bleibt, damit die Seite beim Erscheinen nicht springt. */
  className?: string;
}) {
  return (
    <div role="status" className={cn("flex items-center justify-center", className)}>
      <div className="h-8 w-8 animate-spin rounded-full border-b-2 border-primary" />
      <span className="sr-only">{text}</span>
    </div>
  );
}
