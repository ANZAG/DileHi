import { Suspense, lazy, useState } from "react";
import { Box } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import type { Modell } from "@/lib/bibliothek";

const Modellansicht = lazy(() => import("@/components/bibliothek/Modellansicht"));

/**
 * Öffnet die 3D-Modelle einer Bildtafel in einem grossen Fenster; bei mehreren
 * lässt sich dort wechseln. Ohne Modell erscheint nichts.
 */
export function Modellknopf({ modelle, titel, className }: {
  modelle: Modell[];
  /** Titel der Tafel, als Überschrift des Fensters. */
  titel: string;
  className?: string;
}) {
  const [offen, setOffen] = useState(false);
  const [gewaehlt, setGewaehlt] = useState<string | null>(null);
  if (!modelle.length) return null;
  const modell = modelle.find((m) => m.pfad === gewaehlt) ?? modelle[0];

  return (
    <>
      <Button variant="outline" className={className} onClick={() => setOffen(true)}>
        <Box aria-hidden /> In 3D ansehen
      </Button>
      <Dialog open={offen} onOpenChange={setOffen}>
        <DialogContent className="max-w-[96vw] w-[96vw] h-[94dvh] p-2 sm:p-3 flex flex-col gap-2">
          <DialogTitle className="text-sm font-medium pr-8">{titel}</DialogTitle>
          {modelle.length > 1 && (
            <div role="group" aria-label="Modell wählen" className="flex shrink-0 gap-1.5 overflow-x-auto pb-1">
              {modelle.map((m) => (
                <Button
                  key={m.pfad}
                  size="sm"
                  variant={m === modell ? "default" : "outline"}
                  aria-pressed={m === modell}
                  className="shrink-0 rounded-full"
                  onClick={() => setGewaehlt(m.pfad)}
                >
                  {m.titel}
                </Button>
              ))}
            </div>
          )}
          <Suspense fallback={<div className="flex-1 animate-pulse rounded bg-muted" />}>
            <Modellansicht key={modell.pfad} modell={modell} />
          </Suspense>
        </DialogContent>
      </Dialog>
    </>
  );
}
