import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Plus, Trash2, Lock } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { UmbenennenFeld } from "./UmbenennenFeld";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  aendereAblage, dokumentSchluessel, legeAblageAn, loescheAblage, zaehleDokumenteJeAblage,
} from "@/daten/dokumente";
import { useToast } from "@/hooks/use-toast";
import { useWoerter } from "@/hooks/useBranding";
import { useDokumentkategorien, type Dokumentkategorie } from "@/hooks/useDokumentkategorien";
import { Feld } from "@/components/ui/feld";
import { Rueckfrage } from "@/components/ui/rueckfrage";
import { SortierbareListe } from "@/components/ui/sortierbar";
import { speichereReihenfolge, type Platz } from "@/daten/reihenfolge";


/**
 * Übersetzt die Fremdschlüssel-Meldung beim Löschen einer Ablage in einen
 * verständlichen Satz.
 *
 * Zwei Gründe halten eine Ablage fest: Es liegen noch Dokumente darin, oder
 * der Verweis auf die Satzung im Aufnahmeantrag zeigt auf sie.
 */
export function bremse(meldung: string, satzung: string): string {
  if (meldung.includes("app_settings_statutes_category_fkey")) {
    return `Auf diese Ablage zeigt der Verweis auf ${satzung} im Aufnahmeantrag. `
      + `Stellt ihn erst auf eine andere Ablage um (Verwaltung → Aufnahmeantrag → ${satzung}).`;
  }
  if (meldung.includes("documents_category_fkey")) {
    return "In dieser Ablage liegen noch Dokumente. Räumt sie erst um oder löscht sie.";
  }
  if (meldung.includes("foreign key") || meldung.includes("violates")) {
    return "Diese Ablage wird noch gebraucht.";
  }
  return meldung;
}

const STUFEN = [
  {
    value: "alle",
    recht: null as string | null,
    label: "Alle Mitglieder",
    hinweis: "Jedes Mitglied sieht und öffnet, was hier liegt.",
  },
  {
    value: "leitung",
    recht: "profiles.view_all" as string | null,
    label: "Nur die Leitung",
    hinweis: "Wer die Mitgliederdaten sehen darf, sieht auch diese Ablage.",
  },
  {
    value: "verwaltung",
    recht: "documents.manage" as string | null,
    label: "Nur die Dokumentenverwaltung",
    hinweis: "Nur, wer Dokumente hochlädt und löscht.",
  },
];

function stufeVon(recht: string | null): string {
  return STUFEN.find((s) => s.recht === recht)?.value ?? "verwaltung";
}

/**
 * Pflege der Ablagen für Dokumente.
 *
 * Wer eine Ablage sehen darf, wird hier festgelegt und nicht anderswo: Es ist
 * dieselbe Entscheidung wie die, sie anzulegen. Jede weitere Stufe müsste man
 * in der Richtlinie nachziehen.
 */
export default function DokumentkategorienAdmin() {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const woerter = useWoerter();
  const [neuOffen, setNeuOffen] = useState(false);
  const [neuLabel, setNeuLabel] = useState("");
  const [neuStufe, setNeuStufe] = useState("alle");
  const [bearbeitet, setBearbeitet] = useState<string | null>(null);
  const [entwurf, setEntwurf] = useState("");
  const [loeschen, setLoeschen] = useState<string | null>(null);

  const { data: kategorien = [], isLoading } = useDokumentkategorien();

  // Die Zahl warnt, bevor jemand eine Ablage löschen will, an der noch
  // Dokumente hängen.
  const { data: verwendung = {} } = useQuery({
    queryKey: dokumentSchluessel.jeAblage(),
    queryFn: zaehleDokumenteJeAblage,
  });

  const frisch = () => {
    // Ablagen, Zählung und die Dokumente selbst.
    queryClient.invalidateQueries({ queryKey: dokumentSchluessel.alle });
  };

  const sortieren = useMutation({
    mutationFn: (plaetze: Platz[]) => speichereReihenfolge("document_categories", plaetze),
    onSettled: frisch,
    onError: (err: Error) => toast({ title: "Reihenfolge nicht gespeichert", description: err.message, variant: "destructive" }),
  });

  const anlegen = useMutation({
    mutationFn: async () => {
      const key = neuLabel.trim().toLowerCase()
        .replace(/ä/g, "ae").replace(/ö/g, "oe").replace(/ü/g, "ue").replace(/ß/g, "ss")
        .replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 40);
      if (!key) throw new Error("Bitte einen Namen eingeben.");
      const letzte = kategorien[kategorien.length - 1]?.sort_order ?? 0;
      await legeAblageAn({
        key,
        label: neuLabel.trim(),
        sort_order: letzte + 10,
        required_permission: STUFEN.find((s) => s.value === neuStufe)?.recht ?? null,
      });
    },
    onSuccess: () => { setNeuOffen(false); setNeuLabel(""); setNeuStufe("alle"); frisch(); },
    onError: (err: Error) =>
      toast({ title: "Nicht angelegt", description: err.message, variant: "destructive" }),
  });

  const umbenennen = useMutation({
    mutationFn: ({ key, label }: { key: string; label: string }) => aendereAblage(key, { label }),
    onSuccess: () => { setBearbeitet(null); frisch(); },
    onError: (err: Error) =>
      toast({ title: "Nicht geändert", description: err.message, variant: "destructive" }),
  });

  const stufeSetzen = useMutation({
    mutationFn: ({ key, stufe }: { key: string; stufe: string }) =>
      aendereAblage(key, { required_permission: STUFEN.find((s) => s.value === stufe)?.recht ?? null }),
    onSuccess: frisch,
    onError: (err: Error) =>
      toast({ title: "Nicht geändert", description: err.message, variant: "destructive" }),
  });

  const entfernen = useMutation({
    mutationFn: loescheAblage,
    onSuccess: frisch,
    onError: (err: Error) =>
      toast({
        title: "Nicht gelöscht",
        description: bremse(err.message, woerter.satzung),
        variant: "destructive",
      }),
  });

  return (
    <div>
      <div className="flex flex-wrap items-start justify-between gap-3 mb-4">
        <div>
          <h2 className="font-serif text-lg font-semibold">Ablagen für {woerter.dokumente}</h2>
          <p className="text-sm text-muted-foreground max-w-prose">
            Wonach die Dokumente sortiert sind – und wer hineinsehen darf.
          </p>
        </div>
        {!neuOffen && (
          <Button size="sm" onClick={() => setNeuOffen(true)}>
            <Plus size={15} className="mr-1" /> Ablage anlegen
          </Button>
        )}
      </div>

      {neuOffen && (
        <div className="rounded-lg border bg-card p-4 mb-4 space-y-3">
          <div>
            <Label htmlFor="ablage-name" className="text-sm">Name</Label>
            <Input
              id="ablage-name" value={neuLabel} autoFocus
              onChange={(e) => setNeuLabel(e.target.value)}
              onKeyDown={(e) => { if (e.key === "Enter" && neuLabel.trim()) anlegen.mutate(); }}
              placeholder="z. B. Versicherungen"
            />
          </div>
          <div>
            <Feld label="Wer sieht sie?" labelClassName="text-sm">
              <Select value={neuStufe} onValueChange={setNeuStufe}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {STUFEN.map((s) => (
                    <SelectItem key={s.value} value={s.value}>{s.label}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Feld>
            <p className="mt-1 text-xs text-muted-foreground">
              {STUFEN.find((s) => s.value === neuStufe)?.hinweis}
            </p>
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
        <p className="py-8 text-center text-sm text-muted-foreground">Lade Ablagen …</p>
      ) : kategorien.length === 0 ? (
        <p className="py-8 text-center text-sm text-muted-foreground">
          Noch keine Ablage. Ohne mindestens eine lässt sich nichts hochladen.
        </p>
      ) : (
        <SortierbareListe
          eintraege={kategorien}
          schluessel={(k: Dokumentkategorie) => k.key}
          onReihenfolge={(plaetze) => sortieren.mutate(plaetze)}
          className="divide-y rounded-lg border bg-card overflow-hidden"
        >
          {(k: Dokumentkategorie, griff) => {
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
                        aria-label={`Ablage ${k.label} umbenennen`}
                        // Beim Bearbeiten steht der gespeicherte Text da, mit
                        // Platzhalter: Wer „{satzung}“ sieht, versteht, warum
                        // die Ablage bei ihm anders heisst.
                        onClick={() => { setBearbeitet(k.key); setEntwurf(k.rohLabel); }}
                      >
                        <span className="font-medium text-sm">{k.label}</span>
                        <span className="block text-xs text-muted-foreground">
                          {anzahl === 0 ? "leer" : `${anzahl} Dokument${anzahl === 1 ? "" : "e"}`}
                          {k.required_permission && (
                            <>
                              {" · "}
                              <Lock size={11} className="inline -mt-0.5" />{" "}
                              {STUFEN.find((s) => s.recht === k.required_permission)?.label}
              </>
                          )}
                        </span>
                      </button>
                    )}
                  </span>

                  <span className="w-64 shrink-0">
                    <Select
                      value={stufeVon(k.required_permission)}
                      onValueChange={(stufe) => stufeSetzen.mutate({ key: k.key, stufe })}
                    >
                      <SelectTrigger aria-label={`Wer sieht ${k.label}?`}><SelectValue /></SelectTrigger>
                      <SelectContent>
                        {STUFEN.map((s) => (
                          <SelectItem key={s.value} value={s.value}>{s.label}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </span>

                  {/* Der Platz bleibt stehen, damit die Zeilen fluchten. */}
                  <span className="w-10 shrink-0 flex justify-center">
                    {bearbeitet !== k.key && (
                      <Button
                        variant="ghost" size="icon"
                        aria-label={`Ablage ${k.label} löschen`}
                        title={anzahl > 0 ? `Enthält noch ${anzahl} Dokument${anzahl === 1 ? "" : "e"}` : "Löschen"}
                        disabled={anzahl > 0}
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
                    frage={`Ablage „${k.label}“ löschen?`}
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
