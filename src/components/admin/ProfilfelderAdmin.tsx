import { useEffect, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Eye, EyeOff, Loader2, Save, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import { mitgliedSchluessel, schalteProfilbereich, speichereProfilfelder } from "@/daten/mitglieder";
import { useToast } from "@/hooks/use-toast";
import FieldListEditor from "@/components/event-forms/FieldListEditor";
import FormFieldRenderer from "@/components/event-forms/FormFieldRenderer";
import type { FormField } from "@/components/event-forms/types";
import { useProfilfelder, PROFIL_FELDTYPEN, type Profilfeld } from "@/hooks/useProfilfelder";
import { useAntragsfelder } from "@/hooks/useAntragsfelder";
import { alsJson } from "@/lib/json";
import { Rueckfrage } from "@/components/ui/rueckfrage";
import { VerlassenSchutz } from "@/components/ui/verlassenSchutz";

/**
 * Ungespeicherte Felder überleben einen Reiterwechsel in der Verwaltung. Die
 * Reiter sind Knöpfe, keine Links, und bauen diese Ansicht ab – ohne den
 * Entwurf im Sitzungsspeicher wäre die Arbeit dann weg.
 */
const ENTWURF = "ding.profilfelder.entwurf";

function gemerkterEntwurf(): Profilfeld[] | null {
  try {
    const roh = sessionStorage.getItem(ENTWURF);
    return roh ? (JSON.parse(roh) as Profilfeld[]) : null;
  } catch {
    return null;
  }
}

function entwurfMerken(felder: Profilfeld[] | null) {
  try {
    if (felder) sessionStorage.setItem(ENTWURF, JSON.stringify(felder));
    else sessionStorage.removeItem(ENTWURF);
  } catch {
    // Ohne Speicher (privates Fenster) bleibt es beim Hinweis und der Rückfrage.
  }
}

/**
 * Was im Mitgliederprofil steht.
 *
 * Zwei Listen, weil es zwei verschiedene Dinge sind:
 *
 *   Bereiche  fertige Blöcke der Profilseite. Sie lassen sich an- und
 *             abschalten, aber nicht umbenennen oder löschen – dahinter steht
 *             Programmcode, nicht ein Feld. „Meine Zelte“ ist ein ganzer
 *             Editor, keine Frage.
 *   Felder    frei zusammengestellte Fragen, wie im Aufnahmeantrag. Ihre
 *             Antworten stehen in profiles.extra.
 *
 * Persönliche Daten, Mitgliedschaft, Benachrichtigungen und Konto stehen
 * bewusst in keiner der beiden Listen: Ein Profil ohne Namensfeld oder ohne
 * Passwortwechsel wäre keins.
 */
export default function ProfilfelderAdmin() {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const { data: gespeichert = [], isLoading } = useProfilfelder();

  const bereiche = gespeichert.filter((f) => f.block_key);
  const [wiederhergestellt] = useState(gemerkterEntwurf);
  const [felder, setFelder] = useState<Profilfeld[]>(wiederhergestellt ?? []);
  const [offen, setOffen] = useState<string | null>(null);
  const [geaendert, setGeaendert] = useState(!!wiederhergestellt);
  const [verwerfenFragen, setVerwerfenFragen] = useState(false);

  useEffect(() => {
    if (!geaendert) setFelder(gespeichert.filter((f) => !f.block_key));
  }, [gespeichert, geaendert]);

  useEffect(() => {
    entwurfMerken(geaendert ? felder : null);
  }, [felder, geaendert]);

  const bereichSchalten = useMutation({
    mutationFn: (feld: Profilfeld) => schalteProfilbereich(feld.id, !feld.is_active),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: mitgliedSchluessel.profilfelder() }),
    onError: (err: Error) =>
      toast({ title: "Nicht geändert", description: err.message, variant: "destructive" }),
  });

  const speichern = useMutation({
    mutationFn: async () => {
      await speichereProfilfelder(
        gespeichert.filter((f) => !f.block_key).map((f) => f.id),
        felder.map((feld, i) => ({
          id: feld.id,
          type: feld.type,
          label: feld.label,
          description: feld.description,
          required: feld.required,
          // Nach den Bereichen einsortieren, damit „Weitere Angaben“ im Profil
          // unter den fertigen Bloecken steht.
          sort_order: 1000 + (i + 1) * 10,
          options: feld.options ?? [],
          settings: alsJson(feld.settings ?? {}),
        })),
      );
    },
    onSuccess: () => {
      setGeaendert(false);
      queryClient.invalidateQueries({ queryKey: mitgliedSchluessel.profilfelder() });
      toast({ variant: "erfolg", title: "Gespeichert" });
    },
    onError: (err: Error) =>
      toast({ title: "Nicht gespeichert", description: err.message, variant: "destructive" }),
  });

  if (isLoading) {
    return <p className="py-8 text-center text-sm text-muted-foreground">Lade Profilfelder …</p>;
  }
  if (gespeichert.length === 0) {
    return (
      <p className="py-8 text-center text-sm text-muted-foreground">
        Keine Profilfelder gefunden. Gib bitte der Person Bescheid, die eure Seite technisch betreut.
      </p>
    );
  }

  const aendern = (neue: FormField[]) => {
    setFelder(neue as Profilfeld[]);
    setGeaendert(true);
  };

  return (
    <div className="space-y-8">
      <div>
        <h2 className="font-serif text-base font-semibold">Bereiche</h2>
        <p className="text-sm text-muted-foreground mb-3 max-w-prose">
          Was Mitglieder in ihrem Profil sehen und ausfüllen. Schaltest du einen Bereich ab, verschwindet er für alle; schon Eingetragenes bleibt gespeichert und ist beim Wiedereinschalten wieder da.
        </p>
        <ul className="divide-y rounded-lg border bg-card overflow-hidden">
          {bereiche.map((b) => (
            <li
              key={b.id}
              className={`flex flex-wrap items-center gap-2 p-3 ${b.is_active ? "" : "opacity-50"}`}
            >
              <span className="min-w-0 flex-1 basis-full sm:basis-auto">
                <span className="font-medium text-sm">{b.label}</span>
                {b.description && (
                  <span className="block text-xs text-muted-foreground">{b.description}</span>
                )}
              </span>
              {/* „Abschalten“ als Name widersprach dem sichtbaren „sichtbar“;
                  den Zustand trägt jetzt aria-pressed. */}
              <Button
                variant="ghost" size="sm"
                onClick={() => bereichSchalten.mutate(b)}
                aria-pressed={b.is_active}
                aria-label={`„${b.label}“ – ${b.is_active ? "sichtbar" : "aus"}`}
              >
                {b.is_active
                  ? <><Eye size={15} className="mr-1" /> sichtbar</>
                  : <><EyeOff size={15} className="mr-1" /> aus</>}
              </Button>
            </li>
          ))}
        </ul>
      </div>

      <div>
        <div className="flex flex-wrap items-start justify-between gap-3 mb-3">
          <div>
            <h2 className="font-serif text-base font-semibold">Eigene Felder</h2>
            <p className="text-sm text-muted-foreground max-w-prose">
              Für Angaben, die nur ihr braucht, etwa T-Shirt-Größe oder Instrument; Mitglieder finden sie im Profil unter „Weitere Angaben“. Frag nur, was ihr wirklich braucht – jede Angabe müsst ihr auch schützen.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {geaendert && (
              <span role="status" className="text-xs font-medium text-zustand-warnung">
                Nicht gespeicherte Änderungen
              </span>
            )}
            {geaendert && (
              <Button
                size="sm" variant="ghost"
                aria-expanded={verwerfenFragen}
                onClick={() => setVerwerfenFragen(!verwerfenFragen)}
              >
                Verwerfen
              </Button>
            )}
            <Button
              size="sm"
              disabled={!geaendert || speichern.isPending}
              onClick={() => speichern.mutate()}
            >
              {speichern.isPending
                ? <Loader2 size={15} className="mr-1 animate-spin" />
                : <Save size={15} className="mr-1" />}
              Speichern
            </Button>
          </div>
        </div>

        {geaendert && verwerfenFragen && (
          <Rueckfrage
            className="mb-3 rounded-lg border bg-card p-3"
            frage="Ungespeicherte Änderungen an den eigenen Feldern verwerfen?"
            hinweis="Danach stehen wieder die gespeicherten Felder da."
            bestaetigen="Ja, verwerfen"
            onBestaetigen={() => {
              setVerwerfenFragen(false);
              setGeaendert(false);
            }}
            onAbbrechen={() => setVerwerfenFragen(false)}
          />
        )}
        <VerlassenSchutz
          aktiv={geaendert}
          hinweis="Der Entwurf bleibt in diesem Browserfenster erhalten, bis du ihn speicherst oder verwirfst – nach dem Schließen des Fensters nicht mehr."
          className="mb-3 rounded-lg border bg-card p-3"
        />

        <AusDemAntrag
          vorhanden={felder}
          uebernehmen={(feld) => aendern([...felder, feld])}
        />

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 mt-3">
          <FieldListEditor
            fields={felder}
            onChange={aendern}
            activeId={offen}
            onActiveChange={setOffen}
            nurTypen={PROFIL_FELDTYPEN}
          />
          <div className="lg:sticky lg:top-20 self-start w-full">
            <Vorschau felder={felder} hervorgehoben={offen} />
          </div>
        </div>
      </div>
    </div>
  );
}

/**
 * Ein Feld aus dem Aufnahmeantrag übernehmen.
 *
 * Kopiert, nicht verknüpft: Antrag und Profil sind zwei Zeitpunkte. Was
 * jemand beim Eintritt angegeben hat, soll nicht rückwirkend anders lauten,
 * weil das Profil geändert wurde.
 */
function AusDemAntrag({ vorhanden, uebernehmen }: {
  vorhanden: Profilfeld[];
  uebernehmen: (feld: Profilfeld) => void;
}) {
  const { data: antragsfelder = [] } = useAntragsfelder();
  const [gewaehlt, setGewaehlt] = useState("");

  const moeglich = antragsfelder.filter(
    (f) => !f.column_name && f.type !== "section" &&
      !vorhanden.some((v) => v.label === f.label)
  );
  if (moeglich.length === 0) return null;

  const nehmen = () => {
    const quelle = moeglich.find((f) => f.id === gewaehlt);
    if (!quelle) return;
    uebernehmen({
      type: quelle.type,
      label: quelle.label,
      description: quelle.description,
      required: quelle.required,
      options: quelle.options,
      settings: quelle.settings,
      // Neue Kennung: Es ist ein eigenes Feld, keine Verknuepfung.
      id: `neu-${crypto.randomUUID()}`,
      block_key: null,
      module: null,
      is_active: true,
      sort_order: 0,
    });
    setGewaehlt("");
  };

  return (
    <div className="flex flex-wrap items-center gap-2 rounded-lg border bg-muted/30 p-3">
      <span className="text-sm text-muted-foreground">Aus dem Aufnahmeantrag übernehmen:</span>
      <Select value={gewaehlt} onValueChange={setGewaehlt}>
        <SelectTrigger className="h-8 w-56"><SelectValue placeholder="Frage wählen" /></SelectTrigger>
        <SelectContent>
          {moeglich.map((f) => (
            <SelectItem key={f.id} value={f.id}>{f.label}</SelectItem>
          ))}
        </SelectContent>
      </Select>
      <Button size="sm" variant="outline" disabled={!gewaehlt} onClick={nehmen}>
        <Plus size={15} className="mr-1" /> Übernehmen
      </Button>
    </div>
  );
}

function Vorschau({ felder, hervorgehoben }: { felder: Profilfeld[]; hervorgehoben: string | null }) {
  const [werte, setWerte] = useState<Record<string, unknown>>({});
  if (felder.length === 0) {
    return (
      <div className="rounded-lg border bg-card p-4 text-sm text-muted-foreground">
        Noch keine eigenen Felder. Der Abschnitt „Weitere Angaben“ erscheint im
        Profil erst, wenn es welche gibt.
      </div>
    );
  }
  return (
    <div className="rounded-lg border bg-card p-4">
      <p className="text-xs uppercase tracking-wide text-muted-foreground mb-3">Vorschau</p>
      {/* Nachbau der Profilseite, keine Überschrift dieser Seite: als <h2>
          stünde sie in der Gliederung über den Abschnitten, die sie zeigt. */}
      <p className="font-serif text-lg font-semibold mb-3">Weitere Angaben</p>
      <div className="space-y-4">
        {felder.map((feld) => (
          <div
            key={feld.id}
            className={`rounded-md ${hervorgehoben === feld.id ? "ring-2 ring-primary/40 ring-offset-2 ring-offset-card" : ""}`}
          >
            <FormFieldRenderer
              field={feld}
              value={werte[feld.id]}
              onChange={(v) => setWerte({ ...werte, [feld.id]: v })}
            />
          </div>
        ))}
      </div>
    </div>
  );
}
