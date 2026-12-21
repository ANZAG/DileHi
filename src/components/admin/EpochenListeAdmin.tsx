import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  aendereBesucherpunkt, aendereEpochenquelle, epochenSchluessel, ladeBesucherpunkte, ladeEpochenquellen,
  legeBesucherpunktAn, legeEpochenquelleAn, loescheBesucherpunkt, loescheEpochenquelle,
  sortiereBesucherpunkte, sortiereEpochenquellen,
} from "@/daten/epochen";
import { useAuth } from "@/hooks/useAuth";
import { useToast } from "@/hooks/use-toast";
import { Plus, Trash2, GripVertical, Pencil, Check, X } from "lucide-react";
import { DragDropContext, Droppable, Draggable, type DropResult } from "@hello-pangea/dnd";
import { useKategorien } from "@/hooks/useKategorien";

type Zeile = { id: string; text: string; sort_order: number };

/** Kürzt einen Listeneintrag auf eine Länge, die als Knopfname noch taugt. */
const kurz = (text: string) => (text.length > 50 ? `${text.slice(0, 50)}…` : text);

/** Was eine der sortierbaren Listen je Kategorie ausmacht. */
type Liste = {
  schluessel: (epoch: string) => readonly string[];
  /** Weitere Abfragen, die dieselben Zeilen lesen und mit aufgefrischt werden. */
  auchAuffrischen: readonly (readonly string[])[];
  laden: (epoch: string) => Promise<Zeile[]>;
  anlegen: (zeile: { epoch: string; text: string; sort_order: number; created_by?: string }) => Promise<unknown>;
  aendern: (id: string, text: string) => Promise<unknown>;
  loeschen: (id: string) => Promise<unknown>;
  sortieren: (plaetze: { id: string; sort_order: number }[]) => Promise<unknown>;
  wort: string;
  titel: string;
  einleitung: string;
  platzhalter: string;
  leer: string;
};

const LISTEN = {
  quellen: {
    schluessel: epochenSchluessel.quellen,
    auchAuffrischen: [epochenSchluessel.alleQuellen()],
    laden: ladeEpochenquellen,
    anlegen: legeEpochenquelleAn,
    aendern: aendereEpochenquelle,
    loeschen: loescheEpochenquelle,
    sortieren: sortiereEpochenquellen,
    wort: "Quelle",
    titel: "Quellen",
    einleitung: "Woher die Angaben zu einer Kategorie stammen. Die Liste steht auf der Seite zu dieser Kategorie.",
    platzhalter: "z. B. Bumke, Joachim: Höfische Kultur, München 1986",
    leer: "Für diese Kategorie ist noch keine Quelle hinterlegt. Trag oben die erste ein.",
  },
  besucherpunkte: {
    schluessel: epochenSchluessel.besucherpunkte,
    auchAuffrischen: [],
    laden: ladeBesucherpunkte,
    anlegen: legeBesucherpunktAn,
    aendern: aendereBesucherpunkt,
    loeschen: loescheBesucherpunkt,
    sortieren: sortiereBesucherpunkte,
    wort: "Stichpunkt",
    titel: "Was Besucher erwartet",
    einleitung: "Kurze Stichpunkte je Kategorie. Sie stehen auf der Seite zu dieser Kategorie als Aufzählung.",
    platzhalter: "z. B. Einblicke in Kleidung und Mode des 13. Jahrhunderts",
    leer: "Für diese Kategorie steht noch nichts hier. Trag oben den ersten Stichpunkt ein, er erscheint dann auf der Website.",
  },
} satisfies Record<string, Liste>;

/**
 * Pflegt eine sortierbare Textliste je Kategorie: die Quellenangaben oder die
 * Stichpunkte „Was Besucher erwartet“.
 */
const EpochenListeAdmin = ({ art }: { art: keyof typeof LISTEN }) => {
  const liste: Liste = LISTEN[art];
  const { user } = useAuth();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const kategorien = useKategorien();
  // Die Kategorien kommen erst nach dem ersten Aufbau; als Anfangswert von
  // `useState` bliebe die Wahl deshalb leer.
  const [gewaehlt, setGewaehlt] = useState("");
  const selectedEpoch = gewaehlt || kategorien[0]?.value || "";
  const [newText, setNewText] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editText, setEditText] = useState("");
  const [loeschen, setLoeschen] = useState<string | null>(null);

  const { data: zeilen = [], isLoading } = useQuery({
    queryKey: liste.schluessel(selectedEpoch),
    queryFn: () => liste.laden(selectedEpoch),
  });

  const addMutation = useMutation({
    mutationFn: async () => {
      const maxOrder = zeilen.length > 0 ? Math.max(...zeilen.map((s) => s.sort_order)) + 1 : 1;
      await liste.anlegen({ epoch: selectedEpoch, text: newText, sort_order: maxOrder, created_by: user?.id });
    },
    onSuccess: () => {
      setNewText("");
      invalidate();
      toast({ variant: "erfolg", title: `${liste.wort} hinzugefügt` });
    },
    onError: () => toast({ title: "Fehler", description: `${liste.wort} konnte nicht gespeichert werden.`, variant: "destructive" }),
  });

  const deleteMutation = useMutation({
    mutationFn: liste.loeschen,
    onSuccess: () => {
      invalidate();
      toast({ variant: "erfolg", title: `${liste.wort} gelöscht` });
    },
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, text }: { id: string; text: string }) => liste.aendern(id, text),
    onSuccess: () => {
      setEditingId(null);
      invalidate();
      toast({ variant: "erfolg", title: `${liste.wort} aktualisiert` });
    },
    onError: () => toast({ title: "Fehler", variant: "destructive" }),
  });

  const reorderMutation = useMutation({
    mutationFn: liste.sortieren,
    onSuccess: () => {
      invalidate();
    },
    onError: () => toast({ title: "Fehler beim Sortieren", variant: "destructive" }),
  });

  const invalidate = () => {
    queryClient.invalidateQueries({ queryKey: liste.schluessel(selectedEpoch) });
    for (const schluessel of liste.auchAuffrischen) queryClient.invalidateQueries({ queryKey: schluessel });
  };

  const handleDragEnd = (result: DropResult) => {
    if (!result.destination || result.source.index === result.destination.index) return;
    const items = Array.from(zeilen);
    const [moved] = items.splice(result.source.index, 1);
    items.splice(result.destination.index, 0, moved);
    const reordered = items.map((item, idx) => ({ id: item.id, sort_order: idx + 1 }));
    queryClient.setQueryData(liste.schluessel(selectedEpoch), items.map((item, idx) => ({ ...item, sort_order: idx + 1 })));
    reorderMutation.mutate(reordered);
  };

  const startEdit = (s: { id: string; text: string }) => {
    setEditingId(s.id);
    setEditText(s.text);
  };

  const cancelEdit = () => {
    setEditingId(null);
    setEditText("");
  };

  return (
    <div className="space-y-4">
      <div>
        <h2 className="font-serif text-lg font-semibold">{liste.titel}</h2>
        <p className="text-sm text-muted-foreground max-w-prose">{liste.einleitung}</p>
      </div>

      <fieldset className="grid grid-cols-2 sm:flex sm:flex-wrap gap-2 mb-6">
        <legend className="sr-only">Für welche Kategorie?</legend>
        {kategorien.map((ep) => (
          <button
            key={ep.value}
            type="button"
            aria-pressed={selectedEpoch === ep.value}
            onClick={() => setGewaehlt(ep.value)}
            className={`px-4 py-2 rounded-md text-sm font-medium transition-colors text-center ${
              selectedEpoch === ep.value
                ? "bg-primary text-primary-foreground"
                : "bg-muted text-muted-foreground hover:bg-muted/80"
            }`}
          >
            {ep.label}
          </button>
        ))}
      </fieldset>

      <div className="flex flex-col gap-2 mb-6">
        <input
          type="text"
          value={newText}
          onChange={(e) => setNewText(e.target.value)}
          aria-label={`${liste.wort} hinzufügen`}
          placeholder={liste.platzhalter}
          className="w-full px-3 py-2 rounded-md border bg-background text-sm"
        />
        <button
          type="button"
          onClick={() => addMutation.mutate()}
          disabled={!newText.trim() || addMutation.isPending}
          className="px-4 py-2 rounded-md bg-primary text-primary-foreground text-sm font-medium disabled:opacity-50 flex items-center gap-1 shrink-0 self-start"
        >
          <Plus size={16} /> Hinzufügen
        </button>
      </div>

      {isLoading ? (
        <p className="text-sm text-muted-foreground">Laden …</p>
      ) : zeilen.length === 0 ? (
        <p className="text-sm text-muted-foreground">{liste.leer}</p>
      ) : (
        <DragDropContext onDragEnd={handleDragEnd}>
          <Droppable droppableId={`${art}-liste`}>
            {(provided) => (
              <ul className="space-y-2" ref={provided.innerRef} {...provided.droppableProps}>
                {zeilen.map((s, index) => (
                  <Draggable key={s.id} draggableId={s.id} index={index}>
                    {(provided, snapshot) => (
                      <li
                        ref={provided.innerRef}
                        {...provided.draggableProps}
                        className={`flex flex-wrap items-start gap-2 p-3 rounded-md border bg-card text-sm transition-shadow ${
                          snapshot.isDragging ? "shadow-lg" : ""
                        }`}
                      >
                        <div {...provided.dragHandleProps} className="mt-0.5 touch-none cursor-grab active:cursor-grabbing shrink-0">
                          <GripVertical size={14} className="text-muted-foreground/40" />
                        </div>

                        {editingId === s.id ? (
                          <div className="flex-1 flex flex-col gap-2">
                            <input
                              value={editText}
                              onChange={(e) => setEditText(e.target.value)}
                              aria-label={`${liste.wort} bearbeiten`}
                              className="w-full px-2 py-1 rounded border bg-background text-sm"
                              autoFocus
                            />
                            <div className="flex gap-1">
                              <button
                                type="button"
                                onClick={() => updateMutation.mutate({ id: s.id, text: editText })}
                                disabled={!editText.trim() || updateMutation.isPending}
                                aria-label="Änderung übernehmen"
                                className="text-primary hover:text-primary/80 p-1"
                              >
                                <Check size={16} />
                              </button>
                              <button
                                type="button"
                                onClick={cancelEdit}
                                aria-label="Bearbeiten abbrechen"
                                className="text-muted-foreground hover:text-foreground p-1"
                              >
                                <X size={16} />
                              </button>
                            </div>
                          </div>
                        ) : (
                          <>
                            <span className="flex-1 text-foreground break-words min-w-0">{s.text}</span>
                            {/* Ohne den Text hiesse in einer langen Liste jeder
                                Knopf gleich. */}
                            <button
                              type="button"
                              onClick={() => startEdit(s)}
                              className="text-muted-foreground hover:text-foreground shrink-0"
                              aria-label={`„${kurz(s.text)}“ bearbeiten`}
                              title="Bearbeiten"
                            >
                              <Pencil size={14} />
                            </button>
                            {/* Ein Klick auf den Papierkorb löschte die Zeile sofort. */}
                            <button
                              type="button"
                              onClick={() => setLoeschen(s.id)}
                              className="text-destructive hover:text-destructive/80 shrink-0"
                              aria-label={`„${kurz(s.text)}“ löschen`}
                              title="Löschen"
                            >
                              <Trash2 size={16} />
                            </button>
                          </>
                        )}
                        {loeschen === s.id && (
                          <div className="basis-full border-t pt-2 mt-1 flex flex-wrap items-center gap-2">
                            <span className="text-sm text-destructive font-medium">
                              {liste.wort} wirklich löschen?
                            </span>
                            <button
                              type="button"
                              onClick={() => { deleteMutation.mutate(s.id); setLoeschen(null); }}
                              className="px-2 py-1 rounded bg-destructive text-destructive-foreground text-xs font-medium"
                            >
                              Ja, löschen
                            </button>
                            <button
                              type="button"
                              onClick={() => setLoeschen(null)}
                              className="px-2 py-1 rounded border text-xs"
                            >
                              Abbrechen
                            </button>
                          </div>
                        )}
                      </li>
                    )}
                  </Draggable>
                ))}
                {provided.placeholder}
              </ul>
            )}
          </Droppable>
        </DragDropContext>
      )}
    </div>
  );
};

export default EpochenListeAdmin;
