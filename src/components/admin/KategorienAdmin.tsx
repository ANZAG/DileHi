import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { UmbenennenFeld } from "./UmbenennenFeld";
import { Label } from "@/components/ui/label";
import {
  benenneKategorieUm, kategorieSchluessel, ladeKategorien, legeKategorieAn, loescheKategorie,
  zaehleKategorieVerwendung,
} from "@/daten/kategorien";
import { useToast } from "@/hooks/use-toast";
import { kategorienAktualisieren } from "@/hooks/useKategorien";
import { Rueckfrage } from "@/components/ui/rueckfrage";
import { SortierbareListe } from "@/components/ui/sortierbar";
import { speichereReihenfolge, type Platz } from "@/daten/reihenfolge";


/**
 * Kategorien für Galerien, Quellen und Besucher-Highlights.
 *
 * Bewusst nicht „Epoche“: Die meisten Vereine stellen genau eine Zeit dar und
 * sortieren nach Themen – Kleidung, Handwerk, Lager.
 */
export default function KategorienAdmin() {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [neuOffen, setNeuOffen] = useState(false);
  const [neuLabel, setNeuLabel] = useState("");
  const [bearbeitet, setBearbeitet] = useState<string | null>(null);
  const [entwurf, setEntwurf] = useState("");
  const [loeschen, setLoeschen] = useState<string | null>(null);

  const { data: kategorien = [], isLoading } = useQuery({
    queryKey: kategorieSchluessel.liste(),
    queryFn: ladeKategorien,
  });

  // Die Zahl warnt, bevor jemand eine Kategorie löscht, an der noch etwas hängt.
  const { data: verwendung = {} } = useQuery({
    queryKey: kategorieSchluessel.verwendung(),
    queryFn: zaehleKategorieVerwendung,
  });

  // Auch die Abfrage, aus der Galerie, Quellen und Besucher-Highlights ihre
  // Knöpfe bauen.
  const frisch = () => kategorienAktualisieren(queryClient);

  const sortieren = useMutation({
    mutationFn: (plaetze: Platz[]) => speichereReihenfolge("site_categories", plaetze),
    onSettled: frisch,
    onError: (err: Error) => toast({ title: "Reihenfolge nicht gespeichert", description: err.message, variant: "destructive" }),
  });


  const anlegen = useMutation({
    mutationFn: async () => {
      const key = neuLabel.trim().toLowerCase()
        .replace(/ä/g, "ae").replace(/ö/g, "oe").replace(/ü/g, "ue").replace(/ß/g, "ss")
        .replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 40);
      if (!key) throw new Error("Bitte einen Namen eingeben.");
      await legeKategorieAn({
        key,
        label: neuLabel.trim(),
        sort_order: (kategorien[kategorien.length - 1]?.sort_order ?? 0) + 10,
      });
    },
    onSuccess: () => { setNeuOffen(false); setNeuLabel(""); frisch(); },
    onError: (err: Error) =>
      toast({ title: "Nicht angelegt", description: err.message, variant: "destructive" }),
  });

  const umbenennen = useMutation({
    mutationFn: ({ key, label }: { key: string; label: string }) => benenneKategorieUm(key, label),
    onSuccess: () => { setBearbeitet(null); frisch(); },
  });

  const entfernen = useMutation({
    mutationFn: loescheKategorie,
    onSuccess: frisch,
  });

  return (
    <div>
      <div className="flex flex-wrap items-start justify-between gap-3 mb-4">
        <div>
          <h2 className="font-serif text-lg font-semibold">Kategorien</h2>
          <p className="text-sm text-muted-foreground max-w-prose">
            Ordnen Galerien, Quellen und Besucher-Highlights. Auf der Website
            stehen sie als Themen der einzelnen Seiten.
          </p>
        </div>
        {!neuOffen && (
          <Button size="sm" onClick={() => setNeuOffen(true)}>
            <Plus size={15} className="mr-1" /> Kategorie anlegen
          </Button>
        )}
      </div>

      {neuOffen && (
        <div className="rounded-lg border bg-card p-4 mb-4 space-y-3">
          <div>
            <Label htmlFor="kat-name" className="text-sm">Name</Label>
            <Input
              id="kat-name" value={neuLabel} autoFocus
              onChange={(e) => setNeuLabel(e.target.value)}
              onKeyDown={(e) => { if (e.key === "Enter" && neuLabel.trim()) anlegen.mutate(); }}
              placeholder="z. B. Lagerleben"
            />
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setNeuOffen(false)}>Abbrechen</Button>
            <Button disabled={!neuLabel.trim() || anlegen.isPending} onClick={() => anlegen.mutate()}>
              Anlegen
            </Button>
          </div>
        </div>
      )}

      {isLoading ? (
        <p className="py-8 text-center text-sm text-muted-foreground">Lade Kategorien …</p>
      ) : kategorien.length === 0 ? (
        <p className="py-8 text-center text-sm text-muted-foreground">
          Noch keine Kategorie. Bis du eine anlegst, stehen die Kategorien zur Wahl, die schon an Bildern hängen.
        </p>
      ) : (
        <SortierbareListe
          eintraege={kategorien}
          schluessel={(k) => k.key}
          onReihenfolge={(plaetze) => sortieren.mutate(plaetze)}
          className="divide-y rounded-lg border bg-card overflow-hidden"
        >
          {(k, griff) => {
            const anzahl = verwendung[k.key] ?? 0;
            return (
              <>
                <div className="flex flex-wrap items-center gap-2 p-3">
                  {griff}
                  <span className="min-w-0 flex-1 basis-[calc(100%-2.25rem)] sm:basis-auto">
                    {bearbeitet === k.key ? (
                      <UmbenennenFeld
                        wert={entwurf}
                        setWert={setEntwurf}
                        uebernehmen={() => umbenennen.mutate({ key: k.key, label: entwurf })}
                        abbrechen={() => setBearbeitet(null)}
                      />
                    ) : (
                      // Der Name war anklickbar, sah aber nicht danach aus.
                      <button
                        type="button"
                        className="text-left hover:underline"
                        title="Umbenennen"
                        aria-label={`Kategorie „${k.label}“ umbenennen`}
                        onClick={() => { setBearbeitet(k.key); setEntwurf(k.label); }}
                      >
                        <span className="font-medium text-sm">{k.label}</span>
                        <span className="block text-xs text-muted-foreground">
                          {k.key}
                          {anzahl > 0 && ` · ${anzahl}× verwendet`}
                        </span>
                      </button>
                    )}
                  </span>

                  {/* Der Platz bleibt stehen, damit die Zeilen fluchten. */}
                  <span className="w-10 shrink-0 flex justify-center">
                    {bearbeitet !== k.key && (
                      <Button
                        variant="ghost" size="icon"
                        aria-label={`Kategorie „${k.label}“ löschen`}
                        title={anzahl > 0 ? `Wird noch ${anzahl}× verwendet` : "Löschen"}
                        aria-expanded={loeschen === k.key}
                        onClick={() => setLoeschen(loeschen === k.key ? null : k.key)}
                      >
                        <Trash2 size={15} className="text-destructive" />
                      </Button>
                    )}
                  </span>
                </div>
                {loeschen === k.key && (
                  <Rueckfrage
                    className="border-t p-3"
                    frage={anzahl > 0
                      ? `„${k.label}“ wird noch ${anzahl}× verwendet. Trotzdem löschen?`
                      : `Kategorie „${k.label}“ löschen?`}
                    hinweis={anzahl > 0 ? "Die Bilder und Quellen bleiben erhalten, verlieren aber ihre Zuordnung." : undefined}
                    onBestaetigen={() => { entfernen.mutate(k.key); setLoeschen(null); }}
                    onAbbrechen={() => setLoeschen(null)}
                  />
                )}
              </>
            );
          }}
        </SortierbareListe>
      )}
    </div>
  );
}
