import { useSprache } from "@/hooks/useSprache";
import { NassauKarte, type Zeitpunkt } from "./NassauKarte";

function Legende({ zeit }: { zeit: Zeitpunkt }) {
  const { t } = useSprache();
  const k = t.lagekarte[zeit];
  return (
    <ul className="flex flex-wrap gap-x-4 gap-y-1 text-[11px] leading-tight text-karte-schrift/75">
      <li className="flex items-center gap-1.5">
        <span className="h-2 w-3 shrink-0 rounded-[2px] bg-karte-nassau/85" aria-hidden />
        {k.nassau}
      </li>
      {k.geteilt && (
        <li className="flex items-center gap-1.5">
          <span
            className="h-2 w-3 shrink-0 rounded-[2px] border border-karte-nassau bg-[repeating-linear-gradient(45deg,hsl(var(--karte-nassau))_0_1.5px,transparent_1.5px_3px)]"
            aria-hidden
          />
          {k.geteilt}
        </li>
      )}
      {k.rahmen && (
        <li className="flex items-center gap-1.5">
          <span className="h-2 w-3 shrink-0 rounded-[2px] border border-dashed border-karte-grenze/60 bg-primary/10" aria-hidden />
          {k.rahmen}
        </li>
      )}
      <li className="flex items-center gap-1.5">
        <span className="h-2 w-3 shrink-0 rounded-[2px] border border-dashed border-karte-schrift/40" aria-hidden />
        {t.lagekarte.hessenHeute}
      </li>
    </ul>
  );
}

/**
 * Die Lagekarte: der Ausschnitt um Rhein, Main und Lahn, dazu die Übersicht
 * Mitteleuropas und die Legende.
 *
 * Eigene Datei, damit Zeitstrahl und Kartenbaustein sie nachladen: Die
 * Kartendaten sind gut 190 KB groß und gehören nur auf Seiten, die eine Karte
 * zeigen.
 *
 * @param legendeDarunter Ohne Angabe füllt die Karte die umgebende Fläche:
 *   oben stehen Raum und Zeit, rechts die Übersicht, unten die Legende. Mit
 *   Angabe ist die Karte quadratisch, die Übersicht steht oben links und die
 *   Legende darunter, damit sie bei schmaler Karte keine Orte verdeckt.
 */
export default function Lagekarte({ zeit, legendeDarunter = false }: { zeit: Zeitpunkt; legendeDarunter?: boolean }) {
  const { t } = useSprache();
  const uebersicht = (lage: string) => (
    <div className={`absolute ${lage} w-[30%] max-w-[9rem] overflow-hidden rounded-md border border-karte-grenze/25 bg-karte-land shadow-sm`}>
      <NassauKarte ansicht="uebersicht" zeit={zeit} className="rounded-none border-0" />
    </div>
  );
  const ausschnitt = <NassauKarte ansicht="ausschnitt" zeit={zeit} fuellen className="absolute inset-0" />;

  if (legendeDarunter) {
    return (
      <>
        <div className="relative aspect-square bg-karte-land">
          {ausschnitt}
          {uebersicht("left-3 top-3")}
        </div>
        <div className="border-t bg-karte-land px-4 py-2">
          <Legende zeit={zeit} />
        </div>
      </>
    );
  }
  return (
    <div className="absolute inset-0 flex flex-col bg-karte-land">
      <div className="relative min-h-0 flex-1">
        {ausschnitt}
        {/* Raum und Zeit statt eines Kartentitels: Die Karte erklärt das Bild
            daneben, sie ist kein eigenes Werkzeug. Endet vor der Übersicht
            und bricht auf schmalen Karten lieber um. */}
        <p className="absolute left-5 right-[36%] top-4 text-[11px] font-semibold uppercase leading-snug tracking-[0.14em] text-karte-grenze">
          {t.lagekarte[zeit].raum}
        </p>
        {uebersicht("right-3 top-3")}
      </div>
      {/* Auf dem Handy unter der Karte, damit sie keine Orte verdeckt; auf
          breiten Karten liegt sie auf dem unteren Rand. */}
      <div className="px-5 pb-3 pt-2 md:absolute md:inset-x-0 md:bottom-0 md:bg-gradient-to-t md:from-karte-land md:via-karte-land/90 md:to-transparent md:pt-6">
        <Legende zeit={zeit} />
      </div>
    </div>
  );
}
