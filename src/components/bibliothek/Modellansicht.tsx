import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import { Loader2, RotateCcw, ZoomIn, ZoomOut } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useModelldatei } from "@/hooks/useBibliothek";
import type { Modell } from "@/lib/bibliothek";
import { zeigeModell, type Modellszene } from "@/lib/modellszene";

const DREHSCHRITT = 15;

/** Drehen in Grad nach rechts und nach unten, je Pfeiltaste. */
const PFEILE: Record<string, [number, number]> = {
  ArrowLeft: [-DREHSCHRITT, 0], ArrowRight: [DREHSCHRITT, 0], ArrowUp: [0, -DREHSCHRITT], ArrowDown: [0, DREHSCHRITT],
};

/**
 * Ein 3D-Modell zum Drehen und Vergrössern. Füllt die Höhe, die es bekommt.
 *
 * Bringt die 3D-Bibliothek mit und wird deshalb erst geladen, wenn jemand ein
 * Modell öffnet.
 */
export default function Modellansicht({ modell }: { modell: Modell }) {
  const flaeche = useRef<HTMLDivElement>(null);
  const szene = useRef<Modellszene | null>(null);
  const [stand, setStand] = useState<"laedt" | "da" | "unlesbar">("laedt");
  const { data: datei, error, refetch } = useModelldatei(modell.pfad);

  useEffect(() => {
    setStand("laedt");
    if (!datei || !flaeche.current) return;
    let weg = false;
    zeigeModell(flaeche.current, datei).then(
      (fertig) => {
        if (weg) return fertig.schliessen();
        szene.current = fertig;
        setStand("da");
      },
      (fehler) => {
        console.error(`3D-Modell ${modell.pfad}:`, fehler);
        if (!weg) setStand("unlesbar");
      },
    );
    return () => {
      weg = true;
      szene.current?.schliessen();
      szene.current = null;
    };
  }, [datei, modell.pfad]);

  const taste = (e: KeyboardEvent) => {
    const pfeil = PFEILE[e.key];
    if (pfeil) szene.current?.drehen(...pfeil);
    else if (e.key === "+") szene.current?.zoomen("naeher");
    else if (e.key === "-") szene.current?.zoomen("weiter");
    else return;
    e.preventDefault();
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-2">
      <div className="relative min-h-0 flex-1 overflow-hidden rounded bg-gradient-to-b from-muted/30 to-muted">
        <div
          ref={flaeche}
          role="img"
          aria-label={`3D-Modell: ${modell.titel}. Mit den Pfeiltasten drehen, mit Plus und Minus vergrößern.`}
          tabIndex={0}
          onKeyDown={taste}
          className="absolute inset-0 cursor-grab touch-none active:cursor-grabbing focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
        />
        {error ? (
          <Hinweis>
            <p>Das Modell konnte nicht geladen werden. {error.message}</p>
            <Button variant="outline" size="sm" onClick={() => refetch()}>Noch einmal versuchen</Button>
          </Hinweis>
        ) : stand === "unlesbar" ? (
          <Hinweis><p>Das Modell lässt sich hier nicht anzeigen. Vielleicht klappt es mit einem anderen Browser.</p></Hinweis>
        ) : stand === "laedt" && (
          <Hinweis><Loader2 className="animate-spin" aria-hidden /><p>Modell wird geladen …</p></Hinweis>
        )}
      </div>
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs text-muted-foreground">Ziehen dreht, zwei Finger oder das Mausrad vergrößern.</p>
        <div className="flex shrink-0 gap-1">
          <Button variant="outline" size="icon" aria-label="Kleiner" disabled={stand !== "da"} onClick={() => szene.current?.zoomen("weiter")}><ZoomOut /></Button>
          <Button variant="outline" size="icon" aria-label="Größer" disabled={stand !== "da"} onClick={() => szene.current?.zoomen("naeher")}><ZoomIn /></Button>
          <Button variant="outline" size="icon" aria-label="Ansicht zurücksetzen" disabled={stand !== "da"} onClick={() => szene.current?.zuruecksetzen()}><RotateCcw /></Button>
        </div>
      </div>
    </div>
  );
}

function Hinweis({ children }: { children: React.ReactNode }) {
  return (
    <div role="status" className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-muted p-4 text-center text-sm text-muted-foreground">
      {children}
    </div>
  );
}
