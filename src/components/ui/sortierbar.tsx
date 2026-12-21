import { useEffect, useState } from "react";
import { DragDropContext, Draggable, Droppable, type DraggableProvidedDragHandleProps, type DropResult } from "@hello-pangea/dnd";
import { GripVertical } from "lucide-react";
import type { Platz } from "@/daten/reihenfolge";
import { cn } from "@/lib/utils";

/** Schatten und Rahmen, mit denen sich eine gezogene Zeile von der Liste abhebt. */
export const ANGEHOBEN = "rounded-md bg-card shadow-lg ring-1 ring-border";

/**
 * Griff am Anfang einer Zeile, an dem sie sich ziehen lässt.
 *
 * Für Tastatur und Vorlesesoftware ausgeblendet: Wo es Pfeile gibt, sind sie
 * der verlässlichere Weg; ohne Pfeile bleibt die Reihenfolge eine Frage der
 * Optik, die niemand am Bildschirmleser braucht.
 */
export function Griff({ griff }: { griff: DraggableProvidedDragHandleProps | null | undefined }) {
  return (
    <span
      {...griff}
      tabIndex={-1}
      aria-hidden="true"
      title="Zum Sortieren ziehen"
      className="-ml-1 shrink-0 cursor-grab touch-none p-1 text-muted-foreground/50 hover:text-muted-foreground active:cursor-grabbing"
    >
      <GripVertical size={16} />
    </span>
  );
}

interface SortierbareListeProps<T extends { sort_order: number }> {
  eintraege: T[];
  schluessel: (eintrag: T) => string;
  /** Erhält nur die Zeilen, deren Platz sich geändert hat. */
  onReihenfolge: (plaetze: Platz[]) => void;
  /** Klassen der Liste selbst (`ul`). */
  className?: string;
  /** Klassen jeder Zeile (`li`). */
  zeileClassName?: string;
  /** Inhalt einer Zeile; `griff` gehört an ihren Anfang. */
  children: (eintrag: T, griff: React.ReactNode) => React.ReactNode;
}

/**
 * Liste, deren Zeilen sich am Griff in eine andere Reihenfolge ziehen lassen.
 *
 * Die neue Reihenfolge steht sofort da; gespeichert wird sie vom Aufrufer.
 * Kommen danach neue Daten, gelten wieder sie.
 */
export function SortierbareListe<T extends { sort_order: number }>({
  eintraege, schluessel, onReihenfolge, className, zeileClassName, children,
}: SortierbareListeProps<T>) {
  const [vorlaeufig, setVorlaeufig] = useState<T[] | null>(null);
  // Nach dem Inhalt, nicht nach dem Objekt: Eine Liste, die der Aufrufer bei
  // jedem Zeichnen neu filtert, setzte das Ziehen sonst sofort zurück.
  const stand = eintraege.map((e) => `${schluessel(e)}:${e.sort_order}`).join("|");
  useEffect(() => setVorlaeufig(null), [stand]);
  const reihe = vorlaeufig ?? eintraege;

  const abgelegt = ({ source, destination }: DropResult) => {
    if (!destination || destination.index === source.index) return;
    const neu = [...reihe];
    const [gezogen] = neu.splice(source.index, 1);
    neu.splice(destination.index, 0, gezogen);
    setVorlaeufig(neu);
    onReihenfolge(
      neu
        .map((e, i) => ({ e, sort_order: (i + 1) * 10 }))
        .filter(({ e, sort_order }) => e.sort_order !== sort_order)
        .map(({ e, sort_order }) => ({ schluessel: schluessel(e), sort_order })),
    );
  };

  return (
    <DragDropContext onDragEnd={abgelegt}>
      <Droppable droppableId="liste">
        {(ablage) => (
          <ul ref={ablage.innerRef} {...ablage.droppableProps} className={className}>
            {reihe.map((e, i) => (
              <Draggable key={schluessel(e)} draggableId={schluessel(e)} index={i}>
                {(ziehen, zustand) => (
                  <li
                    ref={ziehen.innerRef}
                    {...ziehen.draggableProps}
                    className={cn(zeileClassName, zustand.isDragging && ANGEHOBEN)}
                  >
                    {children(e, <Griff griff={ziehen.dragHandleProps} />)}
                  </li>
                )}
              </Draggable>
            ))}
            {ablage.placeholder}
          </ul>
        )}
      </Droppable>
    </DragDropContext>
  );
}
