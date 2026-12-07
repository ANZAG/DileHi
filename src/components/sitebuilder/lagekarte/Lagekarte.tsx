import { useSprache } from "@/hooks/useSprache";
import { NassauKarte, type Zeitpunkt } from "./NassauKarte";

function Legende({ zeit }: { zeit: Zeitpunkt }) {
  const { t } = useSprache();
  const k = t.lagekarte[zeit];
  return (
    <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
      <li className="flex items-center gap-1.5">
        <span className="h-2.5 w-3.5 shrink-0 rounded-[2px] bg-red-800/85" aria-hidden />
        {k.nassau}
      </li>
      {k.geteilt && (
        <li className="flex items-center gap-1.5">
          <span
            className="h-2.5 w-3.5 shrink-0 rounded-[2px] border border-red-900 bg-[repeating-linear-gradient(45deg,theme(colors.red.800)_0_1.5px,transparent_1.5px_3px)]"
            aria-hidden
          />
          {k.geteilt}
        </li>
      )}
      {k.rahmen && (
        <li className="flex items-center gap-1.5">
          <span className="h-2.5 w-3.5 shrink-0 rounded-[2px] border border-primary/60 bg-primary/15" aria-hidden />
          {k.rahmen}
        </li>
      )}
      <li className="flex items-center gap-1.5">
        <span className="h-2.5 w-3.5 shrink-0 rounded-[2px] border border-dashed border-foreground/60 bg-foreground/[0.06]" aria-hidden />
        {t.lagekarte.hessenHeute}
      </li>
    </ul>
  );
}

/**
 * Die Kartenhälfte des Zeitstrahls: der Ausschnitt um Rhein, Main und Lahn,
 * oben links die Übersicht Mitteleuropas, unten die Legende.
 *
 * Eigene Datei, damit der Zeitstrahl sie nachlädt: Die Kartendaten sind gut
 * 190 KB groß und gehören nur auf Seiten, die eine Karte zeigen.
 */
export default function Lagekarte({ zeit }: { zeit: Zeitpunkt }) {
  return (
    <>
      <NassauKarte ansicht="ausschnitt" zeit={zeit} fuellen className="absolute inset-0" />
      <div className="absolute left-3 top-3 w-[32%] max-w-[10rem] overflow-hidden rounded-md border border-foreground/20 bg-card shadow-sm">
        <NassauKarte ansicht="uebersicht" zeit={zeit} className="rounded-none border-0" />
      </div>
      <div className="absolute inset-x-0 bottom-0 bg-card/85 px-4 py-2 backdrop-blur-sm">
        <Legende zeit={zeit} />
      </div>
    </>
  );
}
