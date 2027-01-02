import { useEffect, useRef } from "react";
import { BookOpen, FileText, Loader2, X } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Progress } from "@/components/ui/progress";
import { restzeit, type Uebernahme } from "@/lib/scan/uebernahme";
import { kleid } from "@/lib/neueAnsicht";

interface Props {
  /** Ausgewählt, aber noch nicht begonnen: Erst muss klar sein, was auf den Bildern ist. */
  auswahl: {
    neu: { length: number };
    schonDa: number;
    /** Aufnahmen des angefangenen Buchs, wenn die Bilder von anderswo mitgebracht sind. */
    zuBuchMit?: number;
  } | null;
  onStarten: (doppelseite: boolean) => void;
  onAbbrechen: () => void;
  uebernahme: Uebernahme | null;
  onAnhalten: () => void;
  onSchliessen: () => void;
  /** Unscharfe Seiten aus dieser Übernahme. */
  unscharf: { aufnahmeId: string; bildId: string; nummer: number }[];
  bilder: Map<string, string>;
  onBilderNoetig: (bildIds: string[]) => void;
  onZeigen: (aufnahmeId: string) => void;
}

const bilderText = (n: number) => `${n} ${n === 1 ? "Bild" : "Bilder"}`;
const KARTE = kleid("rounded-lg border bg-card p-4 space-y-3 text-sm", "scankarte space-y-3");

const JE_BILD = kleid("flex flex-col items-center gap-2 rounded-md border p-4 text-sm hover:bg-muted", "jebild");

/** Die Frage vor dem Start; die Antwort startet die Übernahme sofort. */
function Seitenfrage({ auswahl, onStarten }: { auswahl: NonNullable<Props["auswahl"]>; onStarten: Props["onStarten"] }) {
  return (
    <>
      <DialogTitle className="pr-10 leading-snug">{bilderText(auswahl.neu.length)} ausgewählt. Was ist auf jedem Bild?</DialogTitle>
      {(auswahl.schonDa > 0 || !!auswahl.zuBuchMit) && (
        <DialogDescription asChild>
          <div className="space-y-2">
            {auswahl.schonDa > 0 && <p>{bilderText(auswahl.schonDa)} {auswahl.schonDa === 1 ? "ist" : "sind"} schon im Buch und {auswahl.schonDa === 1 ? "bleibt" : "bleiben"} weg.</p>}
            {!!auswahl.zuBuchMit && (
              <p className="text-foreground">
                Sie kommen zu dem Buch, das hier schon angefangen ist. Gehören sie zu einem anderen, brich ab und mach das angefangene zuerst fertig.
              </p>
            )}
          </div>
        </DialogDescription>
      )}
      <div className="grid grid-cols-2 gap-3">
        <button type="button" onClick={() => onStarten(false)} className={JE_BILD}>
          <FileText size={28} /> Eine Seite
        </button>
        <button type="button" onClick={() => onStarten(true)} className={JE_BILD}>
          <BookOpen size={28} /> Aufgeschlagenes Buch
        </button>
      </div>
    </>
  );
}

/** Der Stand der Übernahme, fest am unteren Rand: Er bleibt zu sehen, wohin man auch scrollt. */
function Ladeleiste({ uebernahme: u, onAnhalten }: { uebernahme: Uebernahme; onAnhalten: () => void }) {
  const rest = restzeit(u, Date.now());
  return (
    <div
      role="status"
      className={`fixed inset-x-3 bottom-[calc(0.75rem+env(safe-area-inset-bottom))] z-40 mx-auto max-w-xl space-y-3 border bg-card p-4 shadow-lg ${kleid("rounded-lg text-sm", "ladeleiste")}`}
    >
      <div className="flex items-center justify-between gap-3">
        <p>
          <Loader2 className="inline animate-spin mr-2" size={16} />
          {u.zustand === "prueft" ? "Die letzten Seiten werden auf Schärfe geprüft …" : (
            <><span className="font-medium">Bild {Math.min(u.erledigt + 1, u.gesamt)} von {u.gesamt}</span>{rest && `, ${rest}`}</>
          )}
        </p>
        {u.zustand === "laeuft" && (
          <button type="button" onClick={onAnhalten} className={kleid("px-3 py-2 rounded-md border hover:bg-muted", "knopf hell")}>Anhalten</button>
        )}
      </div>
      <Progress value={(u.erledigt / Math.max(1, u.gesamt)) * 100} className="h-2" />
      <p className="text-muted-foreground">Lass diese Seite offen, bis alle Bilder da sind.</p>
    </div>
  );
}

/**
 * Ein ganzes Buch aus Bildern übernehmen: eine Frage vorweg als Fenster, der
 * Stand währenddessen am unteren Rand und am Ende die Seiten, die neu
 * fotografiert werden sollten. Fenster und Leiste, weil das iPhone nach der
 * Auswahl zum Seitenanfang springt und alles Weitere dort außer Sicht läge.
 */
export function BilderUebernahme({ auswahl, onStarten, onAbbrechen, uebernahme: u, onAnhalten, onSchliessen, unscharf, bilder, onBilderNoetig, onZeigen }: Props) {
  const abgeschlossen = u?.zustand === "fertig" || u?.zustand === "angehalten";
  const fehlend = abgeschlossen ? unscharf.filter((x) => !bilder.has(x.bildId)).map((x) => x.bildId) : [];
  const fehlendSchluessel = fehlend.join(",");
  useEffect(() => {
    if (fehlend.length) onBilderNoetig(fehlend);
  }, [fehlendSchluessel]); // eslint-disable-line react-hooks/exhaustive-deps

  const ergebnis = useRef<HTMLDivElement>(null);
  useEffect(() => {
    // Wer gerade den Titel eintippt, soll nicht von seinem Feld weggezogen werden.
    if (abgeschlossen && !document.activeElement?.matches("input, textarea, select")) ergebnis.current?.scrollIntoView?.({ block: "nearest" });
  }, [abgeschlossen]);

  if (auswahl) {
    return (
      <Dialog open onOpenChange={(offen) => { if (!offen) onAbbrechen(); }}>
        {/* Ein Tipp daneben darf die Auswahl nicht verwerfen: Am iPhone hat sie Minuten gedauert. */}
        <DialogContent className={kleid("max-w-md", "terminfenster")} onInteractOutside={(e) => e.preventDefault()} {...(auswahl.schonDa || auswahl.zuBuchMit ? {} : { "aria-describedby": undefined })}>
          {auswahl.neu.length ? <Seitenfrage auswahl={auswahl} onStarten={onStarten} /> : (
            <>
              <DialogTitle className="pr-10 leading-snug">Diese Bilder sind alle schon im Buch.</DialogTitle>
              <button type="button" onClick={onAbbrechen} className={kleid("justify-self-start px-4 py-2 rounded-md bg-primary text-primary-foreground", "knopf justify-self-start")}>Gut</button>
            </>
          )}
        </DialogContent>
      </Dialog>
    );
  }

  if (!u) return null;

  if (!abgeschlossen) return <Ladeleiste uebernahme={u} onAnhalten={onAnhalten} />;

  return (
    <div ref={ergebnis} className={`${KARTE} scroll-mt-28`} role="status">
      <div className="flex items-start justify-between gap-3">
        <div className="space-y-1">
          <p className="font-medium">
            {u.zustand === "fertig" ? `${bilderText(u.erledigt - u.misslungen.length)} übernommen.` : `Angehalten: ${u.erledigt - u.misslungen.length} von ${bilderText(u.gesamt)} übernommen.`}
          </p>
          {u.zustand === "angehalten" && <p>Zum Weitermachen dieselben Bilder noch einmal auswählen. Was schon im Buch ist, bleibt weg.</p>}
          {u.misslungen.length > 0 && (
            <p className="text-destructive break-words">
              Nicht zu lesen: {u.misslungen.join(", ")}. Speichere {u.misslungen.length === 1 ? "das Bild" : "die Bilder"} als JPG und übernimm {u.misslungen.length === 1 ? "es" : "sie"} noch einmal.
            </p>
          )}
          <p>
            {unscharf.length > 0
              ? `${unscharf.length} ${unscharf.length === 1 ? "Seite ist" : "Seiten sind"} unscharf. Tippe auf eine Seite und nimm sie dort mit „Neu“ noch einmal auf:`
              : u.aufnahmen.length > 0 && "Alle Seiten sind scharf genug."}
          </p>
        </div>
        <button type="button" onClick={onSchliessen} aria-label="Schließen" className="p-1 text-muted-foreground hover:text-foreground"><X size={18} /></button>
      </div>
      {unscharf.length > 0 && (
        <ul className="grid grid-cols-4 sm:grid-cols-6 lg:grid-cols-8 gap-2 max-h-80 overflow-y-auto">
          {unscharf.map((x) => (
            <li key={x.bildId}>
              <button type="button" onClick={() => onZeigen(x.aufnahmeId)} className="w-full text-xs hover:underline">
                <span className="block aspect-[3/4] rounded bg-muted overflow-hidden ring-1 ring-amber-500">
                  {bilder.has(x.bildId) && <img src={bilder.get(x.bildId)} alt="" loading="lazy" className="w-full h-full object-contain" />}
                </span>
                S. {x.nummer}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
