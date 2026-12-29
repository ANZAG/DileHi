import { useEffect, useMemo, useState, type ReactNode } from "react";
import { useMutation, useQuery, useQueryClient, type QueryKey } from "@tanstack/react-query";
import { Loader2, RotateCcw, Save } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  aendereAntragstext, aendereMailvorlage, aufnahmeSchluessel, ladeAntragstextzeilen, ladeMailvorlagen,
} from "@/daten/aufnahme";
import { useToast } from "@/hooks/use-toast";
import ForumEditor from "@/components/forum/ForumEditor";
import { Rueckfrage } from "@/components/ui/rueckfrage";

interface MailVorlage {
  key: string;
  label: string;
  description: string | null;
  subject: string;
  eyebrow: string;
  heading: string;
  body: string;
  button_label: string;
  footnote: string;
  placeholders: string[];
  defaults: Record<string, string>;
  sort_order: number;
}

/** Die einzeiligen Textfelder einer Mailvorlage. */
type Mailfeld = "subject" | "eyebrow" | "heading" | "button_label" | "footnote";

interface PdfVorlage {
  key: string;
  label: string;
  description: string | null;
  title: string;
  body: string;
  placeholders: string[];
  defaults: Record<string, string>;
  sort_order: number;
}


interface Vorlage {
  key: string;
  label: string;
  defaults: Record<string, string>;
}

/**
 * Welche Vorlage offen ist und was an ihr geändert wurde. Beim Wechsel beginnt
 * der Entwurf wieder beim gespeicherten Stand.
 */
function useVorlagenEntwurf<T extends Vorlage>({ schluessel, laden, sichern, erneuern }: {
  schluessel: QueryKey;
  laden: () => Promise<T[]>;
  sichern: (vorlage: T) => Promise<void>;
  /** Welche Abfragen nach dem Speichern neu laden. */
  erneuern: QueryKey;
}) {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [offen, setOffen] = useState<string | null>(null);
  const [entwurf, setEntwurf] = useState<T | null>(null);
  const { data: vorlagen = [], isLoading } = useQuery({ queryKey: schluessel, queryFn: laden });

  const gewaehlt = useMemo(
    () => vorlagen.find((v) => v.key === (offen ?? vorlagen[0]?.key)),
    [vorlagen, offen],
  );
  useEffect(() => {
    if (gewaehlt) setEntwurf(gewaehlt);
  }, [gewaehlt]);

  const speichern = useMutation({
    mutationFn: sichern,
    onSuccess: () => {
      toast({ variant: "erfolg", title: "Gespeichert" });
      queryClient.invalidateQueries({ queryKey: erneuern });
    },
    meta: { fehler: "Nicht gespeichert" },
  });

  return {
    vorlagen, isLoading, gewaehlt, entwurf, waehle: setOffen,
    setze: (aenderung: Partial<T>) => setEntwurf((e) => e && { ...e, ...aenderung }),
    geaendert: JSON.stringify(entwurf) !== JSON.stringify(gewaehlt),
    speichern: () => entwurf && speichern.mutate(entwurf),
    speichert: speichern.isPending,
  };
}

/** Links die Liste der Vorlagen, rechts die Felder der gewählten. */
function Vorlagenmaske<T extends PdfVorlage | MailVorlage>({ stand, was, children }: {
  stand: ReturnType<typeof useVorlagenEntwurf<T>>;
  /** Was hier bearbeitet wird, in der Mehrzahl. */
  was: string;
  children: (entwurf: T, setze: (aenderung: Partial<T>) => void) => ReactNode;
}) {
  const { vorlagen, isLoading, gewaehlt, entwurf, geaendert } = stand;
  if (isLoading) {
    return <p className="py-8 text-center text-sm text-muted-foreground">Lade {was} …</p>;
  }
  if (vorlagen.length === 0) {
    return (
      <p className="py-8 text-center text-sm text-muted-foreground">
        Keine {was} gefunden. Gib bitte der Person Bescheid, die eure Seite technisch betreut.
      </p>
    );
  }
  if (!entwurf || !gewaehlt) return null;
  return (
    <div className="grid lg:grid-cols-[16rem_1fr] gap-4">
      <Liste eintraege={vorlagen} offen={gewaehlt.key} waehlen={stand.waehle} gesperrt={geaendert} />
      <div className="space-y-4">
        <Kopf label={gewaehlt.label} hinweis={gewaehlt.description} platzhalter={gewaehlt.placeholders} />
        {children(entwurf, stand.setze)}
        <Fuss
          name={gewaehlt.label}
          geaendert={geaendert}
          laeuft={stand.speichert}
          zuruecksetzen={() => stand.setze(gewaehlt.defaults as Partial<T>)}
          speichern={stand.speichern}
        />
      </div>
    </div>
  );
}

/** Welche Felder eine Mailvorlage hat und wie sie erklärt werden. */
const MAILFELDER: { feld: Mailfeld; label: string; hinweis: string }[] = [
  { feld: "subject", label: "Betreff", hinweis: "Steht in der Übersicht des Postfachs." },
  { feld: "eyebrow", label: "Kennzeile", hinweis: "Die kleine Zeile über der Überschrift. Darf leer bleiben." },
  { feld: "heading", label: "Überschrift", hinweis: "Die große Zeile in der Mail. Darf leer bleiben." },
  { feld: "button_label", label: "Beschriftung des Knopfes", hinweis: "Leer lassen, wenn die Mail keinen Knopf braucht. Wohin er führt, ist fest eingestellt." },
  { feld: "footnote", label: "Fußnote", hinweis: "Kleingedrucktes unter dem Text." },
];

/**
 * Die Texte der versendeten E-Mails.
 *
 * Bewusst keine Felder mit rohem HTML: Eine Mail, die in Outlook wie in Gmail
 * gleich aussieht, braucht Formatierung an jedem Absatz. Die macht die
 * Anwendung; hier steht nur der Inhalt.
 */
export default function VorlagenAdmin() {
  return (
    <div>
      <div className="mb-4">
        <h2 className="font-serif text-lg font-semibold">E-Mail-Vorlagen</h2>
        <p className="text-sm text-muted-foreground">
          Die Mails, die eure Seite von selbst verschickt, etwa Einladungen für neue Mitglieder. Absender, Anschrift und Farben stellst du unter „Erscheinungsbild“ ein.
        </p>
      </div>
      <Mailvorlagen />
    </div>
  );
}

function Mailvorlagen() {
  const stand = useVorlagenEntwurf<MailVorlage>({
    schluessel: aufnahmeSchluessel.mailvorlagen(),
    laden: () => ladeMailvorlagen<MailVorlage["defaults"]>(),
    sichern: (v) => aendereMailvorlage(v.key, {
      subject: v.subject, eyebrow: v.eyebrow, heading: v.heading,
      body: v.body, button_label: v.button_label, footnote: v.footnote,
    }),
    erneuern: aufnahmeSchluessel.mailvorlagen(),
  });

  return (
    <Vorlagenmaske stand={stand} was="Vorlagen">
      {(entwurf, setze) => {
        const zeile = ({ feld, label, hinweis }: (typeof MAILFELDER)[number]) => (
          <Zeile key={feld} label={label} hinweis={hinweis}>
            <Input value={entwurf[feld]} onChange={(e) => setze({ [feld]: e.target.value })} />
          </Zeile>
        );
        return (
          <>
            {MAILFELDER.slice(0, 3).map(zeile)}
            <Zeile label="Text" hinweis="Absätze, Fettung, Aufzählungen und Links.">
              <div className="rounded-md border">
                {/* Der Schlüssel ist nötig: Der Editor übernimmt seinen Inhalt nur
                    beim Anlegen und hört danach nicht mehr auf `value`. Eine andere
                    Vorlage braucht also einen neuen Editor. */}
                <ForumEditor
                  key={entwurf.key}
                  value={entwurf.body}
                  onChange={(html) => setze({ body: html })}
                  umfang="knapp"
                  compact
                  placeholder="Text der E-Mail …"
                />
              </div>
            </Zeile>
            {MAILFELDER.slice(3).map(zeile)}
          </>
        );
      }}
    </Vorlagenmaske>
  );
}

/** Die Texte des Aufnahmeantrags; eingebunden in dessen Verwaltungsmaske. */
export function Antragstexte() {
  const stand = useVorlagenEntwurf<PdfVorlage>({
    schluessel: aufnahmeSchluessel.textzeilen(),
    laden: () => ladeAntragstextzeilen<PdfVorlage["defaults"]>(),
    sichern: (t) => aendereAntragstext(t.key, { title: t.title, body: t.body }),
    // Die Zeilen der Verwaltung und die Texte, die der Antrag selbst liest.
    erneuern: aufnahmeSchluessel.texte(),
  });

  return (
    <Vorlagenmaske stand={stand} was="Texte">
      {(entwurf, setze) => (
        <>
          <Zeile label="Abschnittsüberschrift" hinweis="Steht auf dem gedruckten Antrag über dem Text. Darf leer bleiben.">
            <Input value={entwurf.title} onChange={(e) => setze({ title: e.target.value })} />
          </Zeile>
          <Zeile label="Text" hinweis="Jede Zeile ist ein eigener Absatz beziehungsweise eine eigene Angabe. Derselbe Wortlaut erscheint im Webformular und auf dem PDF.">
            <Textarea rows={8} value={entwurf.body} onChange={(e) => setze({ body: e.target.value })} />
          </Zeile>
        </>
      )}
    </Vorlagenmaske>
  );
}

function Liste({ eintraege, offen, waehlen, gesperrt }: {
  eintraege: { key: string; label: string }[];
  offen: string;
  waehlen: (key: string) => void;
  gesperrt: boolean;
}) {
  const [wechselZu, setWechselZu] = useState<string | null>(null);
  const offenLabel = eintraege.find((e) => e.key === offen)?.label;
  return (
    <ul className="rounded-lg border bg-card divide-y overflow-hidden h-fit">
      {eintraege.map((e) => (
        <li key={e.key}>
          <button
            type="button"
            aria-expanded={gesperrt && e.key !== offen ? wechselZu === e.key : undefined}
            onClick={() => {
              if (e.key === offen) return;
              // Ungespeichertes ginge beim Wechsel verloren – und zwar
              // unbemerkt, weil der neue Text sofort dasteht.
              if (gesperrt) {
                setWechselZu(wechselZu === e.key ? null : e.key);
                return;
              }
              waehlen(e.key);
            }}
            aria-current={e.key === offen ? "true" : undefined}
            className={`w-full text-left px-3 py-2 text-sm transition-colors ${
              e.key === offen ? "bg-primary/15 text-foreground font-semibold" : "hover:bg-muted"
            }`}
          >
            {e.label}
          </button>
          {wechselZu === e.key && gesperrt && (
            <Rueckfrage
              className="border-t p-3"
              frage={`Ungespeicherte Änderungen an „${offenLabel}“ verwerfen?`}
              hinweis={`Danach öffnet sich „${e.label}“.`}
              bestaetigen="Verwerfen"
              onBestaetigen={() => { setWechselZu(null); waehlen(e.key); }}
              onAbbrechen={() => setWechselZu(null)}
            />
          )}
        </li>
      ))}
    </ul>
  );
}

function Kopf({ label, hinweis, platzhalter }: {
  label: string; hinweis: string | null; platzhalter: string[];
}) {
  return (
    <div className="rounded-lg border bg-muted/30 p-3">
      <p className="font-medium text-sm">{label}</p>
      {hinweis && <p className="text-sm text-muted-foreground mt-0.5">{hinweis}</p>}
      {platzhalter.length > 0 && (
        <p className="text-xs text-muted-foreground mt-2">
          Platzhalter:{" "}
          {platzhalter.map((p) => (
            <code key={p} className="mr-1 rounded bg-background px-1 py-0.5">{`{{${p}}}`}</code>
          ))}
          <span className="block mt-1">
            Beim Versand steht dort der passende Inhalt, etwa ein Name oder Datum – lass sie samt Klammern stehen. <code>{"{{block}}"}</code> wird zu einer fertigen Aufstellung.
          </span>
        </p>
      )}
    </div>
  );
}

function Zeile({ label, hinweis, children }: {
  label: string; hinweis: string; children: React.ReactNode;
}) {
  return (
    <div>
      <Label className="text-sm">{label}</Label>
      <p className="text-xs text-muted-foreground mb-1">{hinweis}</p>
      {children}
    </div>
  );
}

function Fuss({ name, geaendert, laeuft, zuruecksetzen, speichern }: {
  /** Name der Vorlage, damit die Rückfrage sagt, welche zurückgesetzt wird. */
  name: string;
  geaendert: boolean; laeuft: boolean; zuruecksetzen: () => void; speichern: () => void;
}) {
  const [fragen, setFragen] = useState(false);
  if (fragen) {
    return (
      <Rueckfrage
        className="pt-2"
        frage={`„${name}“ auf den ursprünglichen Text zurücksetzen?`}
        hinweis="Gespeichert wird erst mit „Speichern“."
        bestaetigen="Ja, zurücksetzen"
        onBestaetigen={() => { setFragen(false); zuruecksetzen(); }}
        onAbbrechen={() => setFragen(false)}
      />
    );
  }
  return (
    <div className="flex flex-wrap justify-end gap-2 pt-2">
      <Button
        variant="ghost" size="sm"
        onClick={() => setFragen(true)}
      >
        <RotateCcw size={15} className="mr-1" /> Ursprünglicher Text
      </Button>
      <Button size="sm" disabled={!geaendert || laeuft} onClick={speichern}>
        {laeuft ? <Loader2 size={15} className="mr-1 animate-spin" /> : <Save size={15} className="mr-1" />}
        Speichern
      </Button>
    </div>
  );
}
