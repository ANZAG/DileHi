import * as React from "react";
import { Button } from "@/components/ui/button";
import HalteKnopf from "@/components/ui/HalteKnopf";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { NEUE_ANSICHT } from "@/lib/neueAnsicht";
import { cn } from "@/lib/utils";

/**
 * Legt den Fokus beim Öffnen auf `ziel` und gibt ihn beim Schließen an das
 * Element zurück, das ihn vorher hatte – sofern es noch da ist und der Fokus
 * nicht inzwischen woanders steht.
 */
function useFokusLeihen(ziel: React.RefObject<HTMLElement>) {
  React.useEffect(() => {
    const vorher = document.activeElement instanceof HTMLElement && document.activeElement !== document.body
      ? document.activeElement
      : null;
    ziel.current?.focus();
    return () => {
      // Erst nach dem Abbau prüfen: Beim Bestätigen verschwindet oft die ganze
      // Zeile samt Auslöser, und dann soll der Fokus nicht ins Leere springen.
      setTimeout(() => {
        const jetzt = document.activeElement;
        if (vorher?.isConnected && (!jetzt || jetzt === document.body)) vorher.focus();
      }, 0);
    };
  }, [ziel]);
}

export interface RueckfrageProps {
  /** Die Frage selbst; sie nennt den betroffenen Eintrag, etwa „Seite „Start“ löschen?“. */
  frage: React.ReactNode;
  /** Was außerdem passiert, etwa was mit verschwindet oder erhalten bleibt. */
  hinweis?: React.ReactNode;
  /** Beschriftung des Knopfs, der die Aktion ausführt. */
  bestaetigen?: string;
  abbrechen?: string;
  /** Rot für Löschen und Ähnliches; für harmlose Rückfragen `false`. */
  gefaehrlich?: boolean;
  /** Sperrt beide Knöpfe, solange die Aktion läuft. */
  beschaeftigt?: boolean;
  onBestaetigen: () => void;
  onAbbrechen: () => void;
  className?: string;
}

/**
 * Rückfrage in der Zeile des betroffenen Eintrags – statt `window.confirm`,
 * das sich nicht gestalten lässt, die Seite blockiert und auf Mobilgeräten
 * vom Browser teils unterdrückt wird.
 *
 * Der Fokus springt beim Öffnen auf „Abbrechen“, damit ein versehentliches
 * Enter nichts löscht; Escape bricht ab.
 */
export function Rueckfrage({
  frage,
  hinweis,
  bestaetigen = "Ja, löschen",
  abbrechen = "Abbrechen",
  gefaehrlich = true,
  beschaeftigt = false,
  onBestaetigen,
  onAbbrechen,
  className,
}: RueckfrageProps) {
  const frageId = React.useId();
  const hinweisId = React.useId();
  const abbrechenRef = React.useRef<HTMLButtonElement>(null);
  useFokusLeihen(abbrechenRef);

  return (
    <div
      role="group"
      aria-labelledby={frageId}
      aria-describedby={hinweis ? hinweisId : undefined}
      onKeyDown={(e) => {
        if (e.key !== "Escape") return;
        e.stopPropagation();
        onAbbrechen();
      }}
      className={cn("space-y-2", className)}
    >
      <p id={frageId} className={cn("text-sm font-medium", gefaehrlich && "text-destructive")}>{frage}</p>
      {hinweis && <p id={hinweisId} className="text-xs text-muted-foreground">{hinweis}</p>}
      <div className="flex flex-wrap gap-2">
        {gefaehrlich && NEUE_ANSICHT ? (
          <HalteKnopf was={bestaetigen} disabled={beschaeftigt} onGehalten={onBestaetigen} />
        ) : (
          <Button
            type="button"
            size="sm"
            variant={gefaehrlich ? "destructive" : "default"}
            disabled={beschaeftigt}
            onClick={onBestaetigen}
          >
            {bestaetigen}
          </Button>
        )}
        <Button ref={abbrechenRef} type="button" size="sm" variant="outline" disabled={beschaeftigt} onClick={onAbbrechen}>
          {abbrechen}
        </Button>
      </div>
    </div>
  );
}

export interface RueckfrageMitGrundProps {
  /** Beschriftung des Textfelds, etwa „Warum abgelehnt?“. */
  frage: React.ReactNode;
  /** Wer den Text zu sehen bekommt oder was danach passiert. */
  hinweis?: React.ReactNode;
  bestaetigen: string;
  abbrechen?: string;
  /** Ohne Begründung lässt sich nicht bestätigen. */
  pflicht?: boolean;
  gefaehrlich?: boolean;
  beschaeftigt?: boolean;
  /** Bekommt die Begründung ohne Leerraum am Rand. */
  onBestaetigen: (grund: string) => void;
  onAbbrechen: () => void;
  className?: string;
}

/**
 * Kleines Formular in der Zeile, das eine Begründung erfragt – statt
 * `window.prompt`.
 *
 * Escape bricht ab. Steht schon Text im Feld, braucht es ein zweites Escape;
 * beim ersten erscheint der Hinweis, dass der Text dann verworfen wird.
 */
export function RueckfrageMitGrund({
  frage,
  hinweis,
  bestaetigen,
  abbrechen = "Abbrechen",
  pflicht = false,
  gefaehrlich = true,
  beschaeftigt = false,
  onBestaetigen,
  onAbbrechen,
  className,
}: RueckfrageMitGrundProps) {
  const feldId = React.useId();
  const hinweisId = React.useId();
  const warnungId = React.useId();
  const feldRef = React.useRef<HTMLTextAreaElement>(null);
  const [grund, setGrund] = React.useState("");
  const [verwerfenGewarnt, setVerwerfenGewarnt] = React.useState(false);
  useFokusLeihen(feldRef);

  const fehlt = pflicht && !grund.trim();
  const beschreibung = [hinweis ? hinweisId : null, verwerfenGewarnt ? warnungId : null].filter(Boolean).join(" ");

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (fehlt || beschaeftigt) return;
        onBestaetigen(grund.trim());
      }}
      onKeyDown={(e) => {
        if (e.key !== "Escape") return;
        e.stopPropagation();
        if (grund.trim() && !verwerfenGewarnt) {
          setVerwerfenGewarnt(true);
          return;
        }
        onAbbrechen();
      }}
      className={cn("space-y-2", className)}
    >
      <Label htmlFor={feldId} className={cn(gefaehrlich && "text-destructive")}>{frage}</Label>
      {hinweis && <p id={hinweisId} className="text-xs text-muted-foreground">{hinweis}</p>}
      <Textarea
        id={feldId}
        ref={feldRef}
        rows={2}
        value={grund}
        required={pflicht}
        aria-describedby={beschreibung || undefined}
        onChange={(e) => {
          setGrund(e.target.value);
          setVerwerfenGewarnt(false);
        }}
        className="min-h-[60px]"
      />
      {verwerfenGewarnt && (
        <p id={warnungId} role="status" className="text-xs text-muted-foreground">
          Noch einmal Escape verwirft den Text.
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        <Button type="submit" size="sm" variant={gefaehrlich ? "destructive" : "default"} disabled={beschaeftigt || fehlt}>
          {bestaetigen}
        </Button>
        <Button type="button" size="sm" variant="outline" disabled={beschaeftigt} onClick={onAbbrechen}>
          {abbrechen}
        </Button>
      </div>
    </form>
  );
}
