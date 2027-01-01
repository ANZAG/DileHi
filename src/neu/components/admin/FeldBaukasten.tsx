import { useState, type ReactNode } from "react";
import { Loader2, Save } from "lucide-react";
import FieldListEditor from "@/neu/components/event-forms/FieldListEditor";
import FormFieldRenderer from "@/neu/components/event-forms/FormFieldRenderer";
import { Button } from "@/components/ui/button";
import { Rueckfrage } from "@/components/ui/rueckfrage";
import { VerlassenSchutz } from "@/components/ui/verlassenSchutz";
import type { useFeldEntwurf } from "@/hooks/useFeldEntwurf";
import { ALLGEMEINE_FELDTYPEN, type FormField } from "@/lib/formularfelder";

interface Props<T extends FormField> {
  entwurf: ReturnType<typeof useFeldEntwurf<T>>;
  /** Überschrift und Erklärung über dem Baukasten. */
  einleitung: ReactNode;
  /** Zwischen Einleitung und Baukasten, etwa Felder zum Übernehmen. */
  dazwischen?: ReactNode;
  darfEntfernen?: (feld: T) => boolean;
  /** Steht in der Vorschau, solange es keine Felder gibt. */
  leer: string;
  /** Die Überschrift, unter der die Felder später erscheinen. */
  abschnitt?: string;
  /** Was nach den Feldern noch kommt und nicht von hier stammt. */
  danach?: string;
}

/**
 * Baukasten für die Fragen in Aufnahmeantrag und Profil: links die Felder,
 * rechts die Vorschau, darüber Speichern und Verwerfen.
 */
export function FeldBaukasten<T extends FormField>({
  entwurf, einleitung, dazwischen, darfEntfernen, leer, abschnitt, danach,
}: Props<T>) {
  const { felder, geaendert, aendern, verwerfen, speichern, speichert } = entwurf;
  const [offen, setOffen] = useState<string | null>(null);
  const [verwerfenFragen, setVerwerfenFragen] = useState(false);

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
        <div>{einleitung}</div>
        <div className="flex flex-wrap items-center gap-2">
          {geaendert && (
            <>
              <span role="status" className="text-xs font-medium text-zustand-warnung">
                Nicht gespeicherte Änderungen
              </span>
              <Button
                size="sm" variant="ghost"
                aria-expanded={verwerfenFragen}
                onClick={() => setVerwerfenFragen(!verwerfenFragen)}
              >
                Verwerfen
              </Button>
            </>
          )}
          <Button size="sm" disabled={!geaendert || speichert} onClick={speichern}>
            {speichert
              ? <Loader2 size={15} className="mr-1 animate-spin" />
              : <Save size={15} className="mr-1" />}
            Speichern
          </Button>
        </div>
      </div>

      {geaendert && verwerfenFragen && (
        <Rueckfrage
          className="mb-3 rounded-lg border bg-card p-3"
          frage="Ungespeicherte Änderungen an den Feldern verwerfen?"
          hinweis="Danach stehen wieder die gespeicherten Felder da."
          bestaetigen="Ja, verwerfen"
          onBestaetigen={() => { setVerwerfenFragen(false); verwerfen(); }}
          onAbbrechen={() => setVerwerfenFragen(false)}
        />
      )}
      <VerlassenSchutz
        aktiv={geaendert}
        hinweis="Der Entwurf bleibt in diesem Browserfenster erhalten, bis du ihn speicherst oder verwirfst – nach dem Schließen des Fensters nicht mehr."
        className="mb-3 rounded-lg border bg-card p-3"
      />

      {dazwischen}

      <div className="mt-3 grid grid-cols-1 gap-4 lg:grid-cols-2">
        <FieldListEditor
          fields={felder}
          onChange={aendern}
          activeId={offen}
          onActiveChange={setOffen}
          nurTypen={ALLGEMEINE_FELDTYPEN}
          darfEntfernen={darfEntfernen && ((feld) => darfEntfernen(feld as T))}
        />
        <div className="w-full self-start lg:sticky lg:top-20">
          <Vorschau felder={felder} hervorgehoben={offen} leer={leer} abschnitt={abschnitt} danach={danach} />
        </div>
      </div>
    </div>
  );
}

/** Wie die Felder später aussehen, gezeichnet vom selben Baustein wie im echten Formular. */
function Vorschau({ felder, hervorgehoben, leer, abschnitt, danach }: {
  felder: FormField[];
  hervorgehoben: string | null;
  leer: string;
  abschnitt?: string;
  danach?: string;
}) {
  const [werte, setWerte] = useState<Record<string, unknown>>({});
  if (felder.length === 0) {
    return <div className="rounded-lg border bg-card p-4 text-sm text-muted-foreground">{leer}</div>;
  }
  return (
    <div className="rounded-lg border bg-card p-4">
      <p className="mb-3 text-xs uppercase tracking-wide text-muted-foreground">Vorschau</p>
      {/* Keine Überschrift im Sinne der Gliederung: Sie gehört zur Seite, die
          hier nachgebaut ist. */}
      {abschnitt && <p className="mb-3 font-serif text-lg font-semibold">{abschnitt}</p>}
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
      {danach && <p className="mt-6 border-t pt-3 text-xs text-muted-foreground">{danach}</p>}
    </div>
  );
}
