import { cn } from "@/lib/utils";

/** Drehender Kreis in der Mitte einer Seite, die noch lädt. */
export function Ladekreis({ text = "Seite wird geladen …", className = "min-h-[60vh]", klein = false }: {
  /** Nur für Bildschirmleser. */
  text?: string;
  /** Als kleines Zeichen am Rand statt in der Mitte einer leeren Seite. */
  klein?: boolean;
  /** Die Höhe, die frei bleibt, damit die Seite beim Erscheinen nicht springt. */
  className?: string;
}) {
  return (
    <div role="status" className={cn("flex items-center justify-center", className)}>
      <div className={cn("animate-spin rounded-full border-b-2 border-primary", klein ? "h-5 w-5" : "h-8 w-8")} />
      <span className="sr-only">{text}</span>
    </div>
  );
}
