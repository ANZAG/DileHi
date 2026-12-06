import { useQuery } from "@tanstack/react-query";
import { useEinblenden } from "@/lib/einblenden";
import { supabase } from "@/integrations/supabase/client";
import { darstellungSchluessel, ladeOeffentlicheSteckbriefe, type OeffentlicherSteckbrief } from "@/daten/darstellungen";

type PublicPersona = OeffentlicherSteckbrief;

/** Der Einleitungssatz, wenn keiner eingetragen ist; der Baukasten nutzt denselben. */
export const DARSTELLUNGEN_EINLEITUNG =
  "Welche Epochen und Handwerke wir zeigen können, nach Zeitstellung geordnet. " +
  "Sprechen Sie uns gern an, wenn Sie etwas Bestimmtes suchen.";

/**
 * Welche Darstellungen der Verein anbietet, nach Zeitstellung gruppiert.
 * Nutzerkennungen gibt get_public_personas nicht heraus, Namen nur mit
 * Zustimmung der Person. Freigegeben wird je Darstellung durch den Herold.
 *
 * Derselbe Abschnitt dient als Baustein im Seiteneditor; daher sind
 * Überschrift, Einleitung und Rahmen einstellbar.
 */
export default function PublicPersonasSection({
  ueberschrift = "Unsere Darstellungen",
  einleitung = DARSTELLUNGEN_EINLEITUNG,
  kategorie,
  rahmen,
  namenZeigen,
}: {
  ueberschrift?: string;
  einleitung?: string;
  /** Leer heißt alle Zeitstellungen. */
  kategorie?: string;
  /** Klassen für den umgebenden Abschnitt, etwa Breite und Abstand aus dem Baustein. */
  rahmen?: string;
  /** Namen zeigen, sofern die jeweilige Person zugestimmt hat. */
  namenZeigen?: boolean;
} = {}) {
  const { data: personas = [] } = useQuery({
    queryKey: darstellungSchluessel.oeffentlich(),
    // Auf der öffentlichen Seite fehlt der Abschnitt lieber, als dass er einen Fehler zeigt.
    queryFn: () => ladeOeffentlicheSteckbriefe().catch((): PublicPersona[] => []),
    staleTime: 1000 * 60 * 10,
  });

  // Vor dem frühen Rückgabewert: Hooks stehen immer in derselben Reihenfolge.
  const [einblenden, einblendKlasse] = useEinblenden<HTMLDivElement>();
  const gefiltert = kategorie ? personas.filter((p) => p.period === kategorie) : personas;

  if (gefiltert.length === 0) return null;

  const byPeriod = gefiltert.reduce<Record<string, PublicPersona[]>>((acc, p) => {
    const key = p.period?.trim() || "Weitere Darstellungen";
    (acc[key] ??= []).push(p);
    return acc;
  }, {});

  const imageUrl = (path: string) =>
    supabase.storage.from("gallery").getPublicUrl(path).data.publicUrl;

  return (
    <section className={rahmen ?? "container mx-auto py-16 md:py-24 max-w-4xl"}>
      <div ref={einblenden} className={einblendKlasse}>
        {ueberschrift && (
          <h2 className="font-serif text-2xl md:text-3xl font-bold mb-2">{ueberschrift}</h2>
        )}
        {einleitung && <p className="text-muted-foreground mb-10 max-w-2xl">{einleitung}</p>}

        <div className="space-y-10">
          {Object.entries(byPeriod).map(([period, entries]) => (
            <div key={period}>
              <h3 className="font-serif text-lg font-semibold text-primary mb-4">{period}</h3>
              <div className="grid sm:grid-cols-2 gap-4">
                {entries.map((p, i) => (
                  <article key={`${period}-${i}`} className="rounded-lg border bg-card overflow-hidden">
                    {p.images?.[0] && (
                      <img
                        src={imageUrl(p.images[0])}
                        alt={`Darstellung: ${p.portrayal}`}
                        loading="lazy"
                        className="w-full h-44 object-cover"
                      />
                    )}
                    <div className="p-4">
                      {/* Der Name braucht beides: die Zustimmung der Person und
                          den Schalter des Vereins für diese Seite. */}
                      {namenZeigen && p.name && (
                        <p className="text-sm font-medium text-primary">{p.name}</p>
                      )}
                      <h4 className="font-semibold">{p.portrayal}</h4>
                      {p.expertise && (
                        <p className="text-sm text-muted-foreground mt-1.5 whitespace-pre-line">
                          {p.expertise}
                        </p>
                      )}
                    </div>
                  </article>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
