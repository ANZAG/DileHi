import { useCallback, useState } from "react";
import { cn } from "@/lib/utils";

/** So lange schließt sich die Lücke; kurz genug, dass niemand wartet. */
const KLAPPDAUER_MS = 200;

function bewegungReduziert(): boolean {
  return typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
}

/**
 * Merkt sich, welche Einträge einer Liste gerade gelöscht werden.
 *
 * Nach dem Löschen `wegklappen(id, neuLaden)` aufrufen: Erst schließt sich
 * die Lücke sichtbar, dann lädt `neuLaden` die Liste, in der der Eintrag nicht
 * mehr steht. Bis dahin bleibt er zugeklappt, damit er nicht kurz wieder
 * aufspringt; danach vergisst die Liste ihn, falls er je zurückkommt (eine
 * erledigte Frist, die wieder offen ist).
 */
export function useWegklappen() {
  const [weg, setWeg] = useState<ReadonlySet<string>>(() => new Set());

  const wegklappen = useCallback(async (id: string, neuLaden: () => unknown) => {
    setWeg((alt) => new Set(alt).add(id));
    if (!bewegungReduziert()) await new Promise((fertig) => setTimeout(fertig, KLAPPDAUER_MS));
    try {
      await neuLaden();
    } finally {
      setWeg((alt) => {
        const neu = new Set(alt);
        neu.delete(id);
        return neu;
      });
    }
  }, []);

  const istWeg = useCallback((id: string) => weg.has(id), [weg]);

  return { wegklappen, istWeg };
}

interface WegklappenProps {
  /** Gesetzt, sobald der Eintrag gelöscht ist; dann schließt sich seine Lücke. */
  weg: boolean;
  /** `li` in Aufzählungen, damit die Liste gültig bleibt. */
  als?: "div" | "li";
  className?: string;
  children: React.ReactNode;
}

/**
 * Hülle um einen Listeneintrag, die beim Löschen auf Höhe null zusammenfällt.
 *
 * Ohne sie springt die Liste beim Löschen einfach um, und man sieht nicht, ob
 * wirklich etwas weg ist oder nur neu sortiert wurde.
 */
export function Wegklappen({ weg, als: Element = "div", className, children }: WegklappenProps) {
  return (
    <Element
      aria-hidden={weg || undefined}
      className={cn(
        "grid transition-[grid-template-rows,opacity,margin] duration-200 ease-out motion-reduce:transition-none",
        // Der Abstand aus `space-y-*` der Liste muss mit zusammenfallen,
        // sonst springt sie am Ende doch noch um ihn.
        weg ? "grid-rows-[0fr] opacity-0 !mt-0" : "grid-rows-[1fr]",
        className,
      )}
    >
      {/* Abschneiden erst beim Zuklappen: sonst fehlten Schatten und Fokusrahmen. */}
      <div className={cn("min-h-0", weg && "overflow-hidden")}>{children}</div>
    </Element>
  );
}
