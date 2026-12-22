import { useQuery } from "@tanstack/react-query";
import { useBranding } from "@/hooks/useBranding";
import { ladeAuftritte, veranstaltungSchluessel } from "@/daten/veranstaltungen";
import { useSprache } from "@/hooks/useSprache";
import { mitWerten } from "@/lib/texte";
import { alsSkriptText } from "@/lib/termineDaten";
import {
  auftritteAlsDaten, auftritteAusTerminen, auftritteZusammenfuehren, veranstalterAdresse, type Auftritt,
} from "@/lib/auftritte.mjs";
import { abstandKlasse, breitenKlasse } from "../gestaltung";
import { type Gemeinsam } from "./gemeinsam";

/**
 * Wo der Verein schon zu sehen war: je Auftritt Jahr, Veranstaltung, Ort und
 * Gastgeber mit Link.
 *
 * Für Museen und Veranstalter ist das der Beleg, dass es den Verein wirklich
 * gibt; für Suchmaschinen stehen die Auftritte zusätzlich als Events mit dem
 * Verein als Mitwirkendem in der Seite.
 *
 * Mit Kalender kommen die vergangenen Termine mit Haken „Als Auftritt zeigen“
 * dazu, neueste zuerst; Einträge im Editor mit gleichem Titel oder Ort
 * ergänzen sie um ältere Jahre und einen Satz. Ohne Kalender gilt die
 * Reihenfolge im Editor.
 */
export function Auftritte({
  ueberschrift, einleitung, ausKalender, auftritte, breite, abstandOben, abstandUnten, abstand,
}: Gemeinsam & {
  ueberschrift?: string; einleitung?: string; ausKalender?: "ja" | "nein"; auftritte: Auftritt[];
}) {
  const { t } = useSprache();
  const verein = useBranding();
  const mitKalender = ausKalender !== "nein";
  const { data: termine = [] } = useQuery({
    queryKey: veranstaltungSchluessel.auftritte(),
    queryFn: () => ladeAuftritte(),
    enabled: mitKalender,
  });
  const vonHand = auftritte ?? [];
  const liste = (mitKalender ? auftritteZusammenfuehren(auftritteAusTerminen(termine), vonHand) : vonHand)
    .filter((a) => a?.titel?.trim());
  if (liste.length === 0) return null;

  const fuerSuchmaschinen = auftritteAlsDaten(
    liste, verein, `${window.location.origin}${window.location.pathname}`,
  );

  return (
    <section className={`${breitenKlasse(breite)} ${abstandKlasse(abstandOben, abstandUnten, abstand)}`}>
      {ueberschrift?.trim() && (
        <h2 className="font-serif text-2xl md:text-3xl font-semibold mb-3">{ueberschrift}</h2>
      )}
      {einleitung?.trim() && <p className="text-muted-foreground mb-8 max-w-prose">{einleitung}</p>}

      <ol className="border-t border-border">
        {liste.map((a, i) => (
          <li key={i} className="grid grid-cols-1 sm:grid-cols-[8rem_1fr] gap-x-6 gap-y-1 py-5 border-b border-border">
            <p className="text-sm text-muted-foreground tabular-nums sm:pt-0.5">{a.jahre}</p>
            <div>
              <p className="font-serif text-lg font-semibold leading-snug">{a.titel}</p>
              <Herkunft ort={a.ort} name={a.name} ziel={a.ziel} vorsatz={t.auftrittGastgeber} />
              {a.text?.trim() && <p className="mt-2 text-sm leading-relaxed">{a.text}</p>}
            </div>
          </li>
        ))}
      </ol>

      {fuerSuchmaschinen && (
        <script type="application/ld+json">{alsSkriptText(fuerSuchmaschinen)}</script>
      )}
    </section>
  );
}

/** Ort und Gastgeber in einer Zeile, der Gastgeber mit Link, wenn es einen gibt. */
function Herkunft({ ort, name, ziel, vorsatz }: {
  ort?: string; name?: string; ziel?: string; vorsatz: string;
}) {
  const adresse = veranstalterAdresse(ziel);
  const gastgeber = name?.trim();
  if (!ort?.trim() && !gastgeber) return null;

  const [vor, nach] = mitWerten(vorsatz, { name: "\u0000" }).split("\u0000");
  return (
    <p className="text-sm text-muted-foreground">
      {ort?.trim()}
      {ort?.trim() && gastgeber && " · "}
      {gastgeber && (
        <>
          {vor}
          {adresse
            ? <a href={adresse} target="_blank" rel="noreferrer" className="underline underline-offset-2 hover:text-foreground">{gastgeber}</a>
            : gastgeber}
          {nach}
        </>
      )}
    </p>
  );
}
