import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Rueckfrage } from "@/components/ui/rueckfrage";
import { SortierbareListe } from "@/components/ui/sortierbar";
import { UmbenennenFeld } from "./UmbenennenFeld";
import { naechsterPlatz, type SortierbareTabelle } from "@/daten/reihenfolge";
import { useReihenfolge } from "@/hooks/useReihenfolge";
import { kurzname } from "@/lib/kurzname";

interface Eintrag {
  key: string;
  label: string;
  sort_order: number;
}

interface Props<T extends Eintrag> {
  tabelle: SortierbareTabelle;
  eintraege: T[];
  laedt: boolean;
  /** Nach jeder Änderung: die betroffenen Abfragen auffrischen. */
  frisch: () => void;
  titel: string;
  erklaerung: string;
  /** Was ein Eintrag ist: „Kategorie“ oder „Ablage“. */
  einzahl: string;
  platzhalter: string;
  /** Steht da, solange es keinen Eintrag gibt. */
  leer: string;
  onAnlegen: (neu: Eintrag) => Promise<void>;
  onUmbenennen: (schluessel: string, name: string) => Promise<void>;
  onLoeschen: (schluessel: string) => Promise<void>;
  /** Der gespeicherte Name, wenn die Liste ihn anders anzeigt. */
  rohName?: (eintrag: T) => string;
  /** Kleine Zeile unter dem Namen. */
  zusatz: (eintrag: T) => React.ReactNode;
  /** Bedienelemente zwischen Name und Papierkorb. */
  steuerung?: (eintrag: T) => React.ReactNode;
  /** Weitere Felder im Formular für einen neuen Eintrag. */
  neuFelder?: React.ReactNode;
  /** Warum sich der Eintrag gerade nicht löschen lässt. */
  gesperrt?: (eintrag: T) => string | null;
  loeschfrage: (eintrag: T) => { frage: string; hinweis?: string };
  /** Übersetzt, womit die Datenbank das Löschen ablehnt. */
  loeschfehler?: (meldung: string) => string;
}

/**
 * Verwaltung einer Liste, deren Einträge vor allem einen Namen haben: anlegen,
 * umbenennen, sortieren, löschen.
 */
export function Namensliste<T extends Eintrag>({
  tabelle, eintraege, laedt, frisch, titel, erklaerung, einzahl, platzhalter, leer,
  onAnlegen, onUmbenennen, onLoeschen, rohName = (e) => e.label,
  zusatz, steuerung, neuFelder, gesperrt = () => null, loeschfrage, loeschfehler = (m) => m,
}: Props<T>) {
  const [neuOffen, setNeuOffen] = useState(false);
  const [neuName, setNeuName] = useState("");
  const [bearbeitet, setBearbeitet] = useState<string | null>(null);
  const [entwurf, setEntwurf] = useState("");
  const [gefragt, setGefragt] = useState<string | null>(null);

  const sortieren = useReihenfolge(tabelle, frisch);

  const anlegen = useMutation({
    mutationFn: async () => {
      const label = neuName.trim();
      const key = kurzname(label);
      if (!key) throw new Error("Bitte einen Namen mit wenigstens einem Buchstaben eingeben.");
      await onAnlegen({ key, label, sort_order: naechsterPlatz(eintraege) });
    },
    onSuccess: () => { setNeuOffen(false); setNeuName(""); frisch(); },
    meta: { fehler: "Nicht angelegt" },
  });

  const umbenennen = useMutation({
    mutationFn: (schluessel: string) => onUmbenennen(schluessel, entwurf.trim()),
    onSuccess: () => { setBearbeitet(null); frisch(); },
    meta: { fehler: "Nicht umbenannt" },
  });

  const entfernen = useMutation({
    mutationFn: (schluessel: string) =>
      onLoeschen(schluessel).catch((e: Error) => { throw new Error(loeschfehler(e.message)); }),
    onSuccess: frisch,
    meta: { fehler: "Nicht gelöscht" },
  });

  return (
    <div>
      <div className="flex flex-wrap items-start justify-between gap-3 mb-4">
        <div>
          <h2 className="font-serif text-lg font-semibold">{titel}</h2>
          <p className="text-sm text-muted-foreground max-w-prose">{erklaerung}</p>
        </div>
        {!neuOffen && (
          <Button size="sm" onClick={() => setNeuOffen(true)}>
            <Plus size={15} className="mr-1" /> {einzahl} anlegen
          </Button>
        )}
      </div>

      {neuOffen && (
        <form
          className="rounded-lg border bg-card p-4 mb-4 space-y-3"
          onSubmit={(e) => { e.preventDefault(); if (neuName.trim()) anlegen.mutate(); }}
        >
          <div>
            <Label htmlFor={`${tabelle}-name`} className="text-sm">Name</Label>
            <Input
              id={`${tabelle}-name`} value={neuName} autoFocus
              onChange={(e) => setNeuName(e.target.value)}
              placeholder={platzhalter}
            />
          </div>
          {neuFelder}
          <div className="flex justify-end gap-2">
            <Button type="button" variant="ghost" onClick={() => setNeuOffen(false)}>Abbrechen</Button>
            <Button type="submit" disabled={!neuName.trim() || anlegen.isPending}>Anlegen</Button>
          </div>
        </form>
      )}

      {laedt || eintraege.length === 0 ? (
        <p className="py-8 text-center text-sm text-muted-foreground">{laedt ? "Lade …" : leer}</p>
      ) : (
        <SortierbareListe
          eintraege={eintraege}
          schluessel={(e) => e.key}
          onReihenfolge={sortieren}
          className="divide-y rounded-lg border bg-card overflow-hidden"
        >
          {(e, griff) => {
            const sperre = gesperrt(e);
            return (
              <>
                <div className="flex flex-wrap items-center gap-2 p-3">
                  {griff}
                  <span className="min-w-0 flex-1 basis-[calc(100%-2.25rem)] sm:basis-auto">
                    {bearbeitet === e.key ? (
                      <UmbenennenFeld
                        wert={entwurf}
                        setWert={setEntwurf}
                        uebernehmen={() => umbenennen.mutate(e.key)}
                        abbrechen={() => setBearbeitet(null)}
                      />
                    ) : (
                      <button
                        type="button"
                        className="text-left hover:underline"
                        title="Umbenennen"
                        aria-label={`${einzahl} „${e.label}“ umbenennen`}
                        onClick={() => { setBearbeitet(e.key); setEntwurf(rohName(e)); }}
                      >
                        <span className="font-medium text-sm">{e.label}</span>
                        <span className="block text-xs text-muted-foreground">{zusatz(e)}</span>
                      </button>
                    )}
                  </span>

                  {steuerung?.(e)}

                  {/* Der Platz bleibt stehen, damit die Zeilen fluchten. */}
                  <span className="w-10 shrink-0 flex justify-center">
                    {bearbeitet !== e.key && (
                      <Button
                        variant="ghost" size="icon"
                        aria-label={`${einzahl} „${e.label}“ löschen`}
                        title={sperre ?? "Löschen"}
                        disabled={!!sperre}
                        aria-expanded={gefragt === e.key}
                        onClick={() => setGefragt(gefragt === e.key ? null : e.key)}
                      >
                        <Trash2 size={15} className="text-destructive" />
                      </Button>
                    )}
                  </span>
                </div>
                {gefragt === e.key && (
                  <Rueckfrage
                    className="border-t p-3"
                    {...loeschfrage(e)}
                    onBestaetigen={() => { entfernen.mutate(e.key); setGefragt(null); }}
                    onAbbrechen={() => setGefragt(null)}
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
