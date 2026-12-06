import { useId, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { LayoutGrid, List, Loader2 } from "lucide-react";
import { Rueckfrage } from "@/components/ui/rueckfrage";
import { Switch } from "@/components/ui/switch";
import { einstellungSchluessel, schalteModul } from "@/daten/einstellungen";
import { useToast } from "@/hooks/use-toast";
import { useModule, type ModuleState } from "@/hooks/useModule";


/**
 * Kacheln oder Liste. Die Wahl bleibt im Browser, sie gilt nur für den, der
 * gerade hinsieht.
 */
type Ansicht = "liste" | "kacheln";

const GEMERKT = "ding.module.ansicht";

function gemerkteAnsicht(): Ansicht {
  try {
    return localStorage.getItem(GEMERKT) === "kacheln" ? "kacheln" : "liste";
  } catch {
    // Ohne Zugriff auf den Speicher (privates Fenster) bleibt es bei der Liste.
    return "liste";
  }
}

function AnsichtWahl({ ansicht, setze }: { ansicht: Ansicht; setze: (a: Ansicht) => void }) {
  return (
    <div className="flex rounded-md border bg-background p-0.5">
      {([
        ["liste", List, "Liste"],
        ["kacheln", LayoutGrid, "Kacheln"],
      ] as const).map(([wert, Icon, titel]) => (
        <button
          key={wert}
          type="button"
          onClick={() => setze(wert)}
          aria-pressed={ansicht === wert}
          title={titel}
          className={`flex items-center gap-1.5 rounded px-2 py-1 text-xs ${
            ansicht === wert ? "bg-muted font-medium" : "text-muted-foreground hover:text-foreground"
          }`}
        >
          <Icon size={14} /> {titel}
        </button>
      ))}
    </div>
  );
}

/**
 * Schaltet die Module dieser Installation an und ab.
 *
 * Abgeschaltet verschwindet ein Modul überall – Menü, Kacheln,
 * Verwaltungsreiter, Profilbereiche, Routen. Abschalten löscht nichts: Nach
 * dem Wiedereinschalten ist alles unverändert da.
 */
export default function ModuleAdmin() {
  const [ansicht, setAnsichtRoh] = useState<Ansicht>(gemerkteAnsicht);
  const setAnsicht = (a: Ansicht) => {
    setAnsichtRoh(a);
    try {
      localStorage.setItem(GEMERKT, a);
    } catch {
      // Nicht schlimm: Dann fängt der nächste Besuch wieder mit der Liste an.
    }
  };
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const { data: module = [], isLoading } = useModule();

  const schalten = useMutation({
    mutationFn: (m: ModuleState) => schalteModul(m.key, !m.enabled),
    onSuccess: () => {
      // Fast alles auf der Seite haengt daran – auch die Verwaltungskacheln
      // neben dieser Liste.
      queryClient.invalidateQueries({ queryKey: einstellungSchluessel.module() });
    },
    onError: (err: Error) =>
      toast({ title: "Nicht geändert", description: err.message, variant: "destructive" }),
  });

  if (isLoading) {
    return <p className="py-8 text-center text-sm text-muted-foreground">Lade Module …</p>;
  }
  if (module.length === 0) {
    return (
      <p className="py-8 text-center text-sm text-muted-foreground">
        Keine Module gefunden. Gib bitte der Person Bescheid, die eure Seite technisch betreut.
      </p>
    );
  }

  const label = (key: string | null) => module.find((m) => m.key === key)?.label ?? key;

  /** Was noch abgeschaltet wird, wenn dieses Modul ausgeht. */
  const haengtDran = (key: string) =>
    module.filter((m) => m.requires === key && m.enabled).map((m) => m.label);

  const grund = (m: ModuleState) => {
    if (!m.enabled) return null;
    // Die Bereiche für gemeinnützige Vereine hängen an einer Einstellung,
    // nicht an einem Schalter hier – das gehört dazugesagt.
    if (!m.active && m.requires === "nonprofit") {
      return "Erscheint erst, wenn unter Allgemeine Einstellungen → Erscheinungsbild „Gemeinnützig“ angekreuzt ist.";
    }
    // Eingeschaltet, aber wirkungslos: Das gehoert dazugesagt, sonst sucht
    // jemand den Bereich, dessen Schalter auf „an“ steht.
    if (!m.active) return `Wirkt nicht, solange „${label(m.requires)}“ abgeschaltet ist.`;
    return null;
  };

  // „Gemeinnütziger Verein“ ist kein Bereich, sondern eine Eigenschaft des
  // Vereins und wird im Erscheinungsbild eingestellt.
  const grundfunktionen = module.filter((m) => m.kind !== "addon" && m.key !== "nonprofit");
  const zusaetze = module.filter((m) => m.kind === "addon");

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="font-serif text-lg font-semibold">Module</h2>
          <p className="text-sm text-muted-foreground max-w-prose">
            Schaltet ab, was ihr nicht braucht: Der Bereich verschwindet dann für alle aus Menü und Verwaltung. Eingetragenes bleibt gespeichert und ist beim Wiedereinschalten wieder da.
          </p>
        </div>
        <AnsichtWahl ansicht={ansicht} setze={setAnsicht} />
      </div>

      <Liste
        titel="Grundfunktionen"
        hinweis="Eigene Bereiche des Mitgliederbereichs oder der öffentlichen Seite."
        module={grundfunktionen}
        ansicht={ansicht}
        schalten={schalten}
        grund={grund}
        haengtDran={haengtDran}
      />

      <Liste
        titel="Zusätze"
        hinweis="Ergänzungen zu einem der Bereiche oben für besondere Fälle, etwa Fahrten mit Übernachtung. Was ihr nicht kennt, braucht ihr vermutlich nicht."
        module={zusaetze}
        ansicht={ansicht}
        schalten={schalten}
        grund={grund}
        haengtDran={haengtDran}
      />

      <p className="text-xs text-muted-foreground mt-6 max-w-prose">
        Mitglieder, Rollen, Erscheinungsbild und öffentliche Seiten fehlen hier mit Absicht: Sie gehören immer dazu.
      </p>
    </div>
  );
}

function Liste({ titel, hinweis, module, schalten, grund, haengtDran, ansicht }: {
  titel: string;
  hinweis: string;
  module: ModuleState[];
  ansicht: Ansicht;
  schalten: Schalten;
  grund: (m: ModuleState) => string | null;
  haengtDran: (key: string) => string[];
}) {
  if (module.length === 0) return null;

  return (
    <div className="mb-8">
      <h3 className="font-serif text-base font-semibold">{titel}</h3>
      <p className="text-sm text-muted-foreground mb-3 max-w-prose">{hinweis}</p>

      <ul
        className={
          ansicht === "kacheln"
            ? "grid gap-3 sm:grid-cols-2 lg:grid-cols-3"
            : "divide-y rounded-lg border bg-card overflow-hidden"
        }
      >
        {module.map((m) => (
          <ModulZeile
            key={m.key}
            modul={m}
            ansicht={ansicht}
            mit={haengtDran(m.key)}
            warnung={grund(m)}
            schalten={schalten}
          />
        ))}
      </ul>
    </div>
  );
}

type Schalten = { mutate: (m: ModuleState) => void; isPending: boolean; variables?: ModuleState };

/**
 * Ein Modul mit seinem Schalter. Nimmt das Abschalten andere Module mit, fragt
 * die Zeile vorher nach.
 */
function ModulZeile({ modul: m, ansicht, mit, warnung, schalten }: {
  modul: ModuleState;
  ansicht: Ansicht;
  /** Eingeschaltete Module, die mit diesem verschwinden. */
  mit: string[];
  warnung: string | null;
  schalten: Schalten;
}) {
  const nameId = useId();
  const beschreibungId = useId();
  const [nachfragen, setNachfragen] = useState(false);
  const laeuft = schalten.isPending && schalten.variables?.key === m.key;

  return (
    <li
      className={`${
        ansicht === "kacheln"
          ? "flex flex-col gap-2 rounded-lg border bg-card p-3"
          : "flex flex-wrap items-start gap-2 p-3"
      } ${m.active ? "" : "opacity-60"}`}
    >
      <span className="min-w-0 flex-1 basis-full sm:basis-auto">
        <span id={nameId} className="font-medium text-sm">{m.label}</span>
        <span id={beschreibungId}>
          {m.description && (
            <span className="block text-xs text-muted-foreground">{m.description}</span>
          )}
          {warnung && (
            <span className="block text-xs text-zustand-warnung mt-0.5">
              {warnung}
            </span>
          )}
          {m.enabled && mit.length > 0 && (
            <span className="block text-xs text-muted-foreground mt-0.5">
              Abschalten nimmt mit: {mit.join(", ")}
            </span>
          )}
        </span>
      </span>

      {/* Der Schalter heißt wie das Modul; „an“ und „aus“ daneben sind nur
          für das Auge, den Zustand liest der Screenreader am Schalter selbst. */}
      <span className="inline-flex items-center gap-2 text-sm">
        {laeuft && <Loader2 size={15} className="animate-spin text-muted-foreground" aria-hidden="true" />}
        <span aria-hidden="true" className={m.enabled ? "font-medium" : "text-muted-foreground"}>
          {m.enabled ? "an" : "aus"}
        </span>
        <Switch
          checked={m.enabled}
          disabled={schalten.isPending}
          aria-labelledby={nameId}
          aria-describedby={beschreibungId}
          onCheckedChange={() => {
            if (m.enabled && mit.length > 0) {
              setNachfragen(!nachfragen);
              return;
            }
            schalten.mutate(m);
          }}
        />
      </span>

      {nachfragen && (
        <Rueckfrage
          className="basis-full border-t pt-3"
          frage={`„${m.label}“ abschalten?`}
          hinweis={`Damit verschwindet auch: ${mit.join(", ")}. Daten bleiben erhalten.`}
          bestaetigen="Ja, abschalten"
          onBestaetigen={() => { setNachfragen(false); schalten.mutate(m); }}
          onAbbrechen={() => setNachfragen(false)}
        />
      )}
    </li>
  );
}
