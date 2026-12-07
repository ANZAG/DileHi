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
 * Die Lagekarte: der Ausschnitt um Rhein, Main und Lahn, oben links die
 * Übersicht Mitteleuropas, dazu die Legende.
 *
 * Eigene Datei, damit Zeitstrahl und Kartenbaustein sie nachladen: Die
 * Kartendaten sind gut 190 KB groß und gehören nur auf Seiten, die eine Karte
 * zeigen.
 *
 * @param legendeDarunter Ohne Angabe füllt die Karte die umgebende Fläche und
 *   die Legende liegt unten auf ihr. Mit Angabe ist die Karte quadratisch und
 *   die Legende steht darunter, damit sie bei schmaler Karte keine Orte verdeckt.
 */
export default function Lagekarte({ zeit, legendeDarunter = false }: { zeit: Zeitpunkt; legendeDarunter?: boolean }) {
  const karte = (
    <>
      <NassauKarte ansicht="ausschnitt" zeit={zeit} fuellen className="absolute inset-0" />
      <div className="absolute left-3 top-3 w-[32%] max-w-[10rem] overflow-hidden rounded-md border border-foreground/20 bg-card shadow-sm">
        <NassauKarte ansicht="uebersicht" zeit={zeit} className="rounded-none border-0" />
      </div>
    </>
  );
  if (legendeDarunter) {
    return (
      <>
        <div className="relative aspect-square">{karte}</div>
        <div className="border-t px-4 py-2">
          <Legende zeit={zeit} />
        </div>
      </>
    );
  }
  return (
    <>
      {karte}
      <div className="absolute inset-x-0 bottom-0 bg-card/85 px-4 py-2 backdrop-blur-sm">
        <Legende zeit={zeit} />
      </div>
    </>
  );
}
