import { BookOpen, Loader2 } from "lucide-react";
import { Progress } from "@/components/ui/progress";
import type { OffenesBuch } from "@/daten/scanBuecher";

/**
 * Angefangene Bücher, die in SharePoint gesichert sind – zum Weitermachen auf
 * diesem Gerät. Steht nur da, solange hier noch keine Seite liegt. Ein
 * abgegebenes Buch baut gerade der Server; scheiterte das, steht der Grund
 * dabei, und es lässt sich noch einmal abgeben oder weiter bearbeiten.
 */
export function BuchFortsetzen({ buecher, onFortsetzen, onNochmal, laedt }: {
  buecher: OffenesBuch[];
  onFortsetzen: (id: string) => void;
  onNochmal: (id: string) => void;
  /** Anteil 0…1, während ein Buch geholt wird. */
  laedt: number | null;
}) {
  if (!buecher.length) return null;
  return (
    <div className="mb-6 p-4 rounded-lg border bg-card space-y-3 text-sm">
      <p className="font-medium">Angefangene Bücher</p>
      {laedt !== null ? (
        <div className="space-y-2">
          <p><Loader2 className="inline animate-spin mr-2" size={14} />Seiten werden geholt …</p>
          <Progress value={Math.round(laedt * 100)} className="h-1.5" />
        </div>
      ) : (
        <ul className="space-y-3">
          {buecher.map((b) => (
            <li key={b.id} className="space-y-1">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span>
                  <BookOpen size={14} className="inline mr-1.5 -mt-0.5" />
                  {b.titel ? `„${b.titel}“` : "Ohne Titel"} – {b.seiten} {b.seiten === 1 ? "Seite" : "Seiten"},
                  {" "}zuletzt {new Date(b.geaendert).toLocaleString("de-DE", { day: "numeric", month: "numeric", hour: "2-digit", minute: "2-digit" })}
                  {b.geraet ? ` am ${b.geraet === "handy" ? "Handy" : "Rechner"}` : ""}
                </span>
                {b.abgegeben ? (
                  <span className="text-muted-foreground">
                    <Loader2 className="inline animate-spin mr-1.5" size={14} />Der Server macht das PDF
                  </span>
                ) : (
                  <span className="flex gap-2">
                    {b.fehler && (
                      <button type="button" onClick={() => onNochmal(b.id)} className="px-3 py-1.5 rounded-md bg-primary text-primary-foreground">
                        Nochmal versuchen
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => onFortsetzen(b.id)}
                      className={b.fehler ? "px-3 py-1.5 rounded-md border" : "px-3 py-1.5 rounded-md bg-primary text-primary-foreground"}
                    >
                      Weitermachen
                    </button>
                  </span>
                )}
              </div>
              {b.fehler && <p className="text-destructive">Das PDF liess sich nicht bauen: {b.fehler}</p>}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
