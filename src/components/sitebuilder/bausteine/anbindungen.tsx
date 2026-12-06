import { Fragment } from "react";
import DOMPurify from "dompurify";
import { useQuery } from "@tanstack/react-query";
import { Calendar as CalendarIcon, MapPin as MapPinIcon } from "lucide-react";
import { format, parseISO } from "date-fns";
import { de, enGB, fr } from "date-fns/locale";
import { useSprache } from "@/hooks/useSprache";
import { mitWerten } from "@/lib/texte";
import { ladeOeffentlicheTermine, veranstaltungSchluessel } from "@/daten/veranstaltungen";
import { useEinblenden } from "@/lib/einblenden";
import VisitorHighlight from "@/components/epochs/VisitorHighlight";
import EpochSources from "@/components/epochs/EpochSources";
import ImageCredits from "@/components/epochs/ImageCredits";
import KontaktFelder from "@/components/kontakt/KontaktFelder";
import VeranstalterFelder from "@/components/kontakt/VeranstalterFelder";
import PublicPersonasSection from "@/components/PublicPersonasSection";
import { abstandKlasse, breitenKlasse } from "../gestaltung";
import { type Gemeinsam } from "./gemeinsam";

/** Bausteine, die vorhandene Teile der Anwendung einbinden: Termine, Quellen, Formulare. */

// ── Einblenden ──────────────────────────────────────────────────────────────

/** Ein Abschnitt, der beim Hereinscrollen sanft erscheint. */
function Einblenden({ children }: { children: React.ReactNode }) {
  const [ref, klasse] = useEinblenden<HTMLDivElement>();
  return <div ref={ref} className={klasse}>{children}</div>;
}

// ── Bestehende Komponenten durchreichen ─────────────────────────────────────

export function Besucherhinweis({
  epoche, einleitung, abschluss, breite, abstandOben, abstandUnten, abstand,
}: Gemeinsam & { epoche: string; einleitung?: string; abschluss?: string }) {
  return (
    <section className={`${breitenKlasse(breite)} ${abstandKlasse(abstandOben, abstandUnten, abstand ?? "klein")}`}>
      <VisitorHighlight epoch={epoche} intro={einleitung ?? ""} outro={abschluss} />
    </section>
  );
}

export function Quellen({ epoche, breite, abstandOben, abstandUnten, abstand }: Gemeinsam & { epoche: string }) {
  return (
    <section className={`${breitenKlasse(breite)} ${abstandKlasse(abstandOben, abstandUnten, abstand ?? "klein")}`}>
      <EpochSources epoch={epoche} />
    </section>
  );
}

export function Bildnachweise({
  nachweise, breite, abstandOben, abstandUnten, abstand,
}: Gemeinsam & { nachweise: { description: string; source: string; license: string }[] }) {
  return (
    <section className={`${breitenKlasse(breite)} ${abstandKlasse(abstandOben, abstandUnten, abstand ?? "klein")}`}>
      <ImageCredits credits={nachweise ?? []} />
    </section>
  );
}

// ── Darstellungen ───────────────────────────────────────────────────────────

/**
 * Die freigegebenen Darstellungen des Vereins.
 *
 * Reicht `PublicPersonasSection` durch, statt den Abschnitt ein zweites Mal zu
 * bauen. Die frühere eigene Umsetzung sah anders aus als die Seite „Für
 * Veranstalter", auf der derselbe Abschnitt steht: drei statt zwei Spalten,
 * Hochformate statt Querformate, keine Gruppierung nach Zeitstellung und keine
 * Einleitung. Zwei Fassungen desselben Abschnitts laufen auseinander – beim
 * Terminabschnitt ist genau das schon einmal passiert.
 */
export function Darstellungen({
  kategorie, ueberschrift, einleitung, namenZeigen, breite, abstandOben, abstandUnten, abstand,
}: Gemeinsam & {
  kategorie?: string; ueberschrift?: string; einleitung?: string; namenZeigen?: boolean;
}) {
  return (
    <PublicPersonasSection
      kategorie={kategorie}
      ueberschrift={ueberschrift}
      einleitung={einleitung}
      namenZeigen={namenZeigen}
      rahmen={`${breitenKlasse(breite)} ${abstandKlasse(abstandOben, abstandUnten, abstand)}`}
    />
  );
}

// ── Nächste Veranstaltungen ─────────────────────────────────────────────────

/**
 * Die öffentlichen Termine.
 *
 * Zuerst hatte ich das nachgebaut – und dabei ein anderes Aussehen erzeugt als
 * die bestehende Fassung auf der Startseite: andere Karten, kein Datumsbereich,
 * keine Uhrzeit. Jetzt dieselbe Darstellung wie bisher, nur mit einstellbarer
 * Überschrift.
 */
export function Termine({
  ueberschrift, unterzeile, anzahl, rueckschau, breite, abstandOben, abstandUnten, abstand,
}: Gemeinsam & {
  ueberschrift?: string; unterzeile?: string; anzahl: number;
  /** Wie viele Jahre zurück zusätzlich gezeigt werden. 0 = nur Kommendes. */
  rueckschau?: number;
}) {
  // Das Datum in der Schreibweise der Sprache: „3. Mai 2026", „3 May 2026",
  // „3 mai 2026". Die Titel der Termine kommen aus dem Mitgliederbereich und
  // bleiben deutsch.
  const { sprache, t: worte } = useSprache();
  const locale = { de, en: enGB, fr }[sprache];
  const tag = sprache === "de" ? "d. MMMM yyyy" : "d MMMM yyyy";
  const kurz = sprache === "de" ? "d. MMM" : "d MMM";
  const jahr = new Date().getFullYear();
  const zurueck = Math.max(0, Math.min(20, rueckschau ?? 0));

  const { data: termine = [], isLoading } = useQuery({
    queryKey: veranstaltungSchluessel.oeffentliche(jahr, zurueck),
    // Ohne Rückschau nur, was noch kommt oder noch läuft – das ist der
    // Normalfall. Mit Rückschau alles ab dem gewählten Jahr.
    queryFn: () => ladeOeffentlicheTermine(jahr, zurueck),
  });

  // Wie bisher: Steht nichts an, steht auch kein leerer Abschnitt da.
  if (isLoading || termine.length === 0) return null;

  const datum = (start: string, ende: string | null, ganztags: boolean) => {
    const a = parseISO(start);
    if (!ganztags) return `${format(a, tag, { locale })}, ${mitWerten(worte.uhrzeit, { zeit: format(a, "HH:mm") })}`;
    if (!ende) return format(a, tag, { locale });
    const b = parseISO(ende);
    return format(a, "yyyy-MM") === format(b, "yyyy-MM")
      ? `${format(a, sprache === "de" ? "d." : "d")}–${format(b, tag, { locale })}`
      : `${format(a, kurz, { locale })} – ${format(b, `${kurz} yyyy`, { locale })}`;
  };

  return (
    <section className={`${breitenKlasse(breite)} ${abstandKlasse(abstandOben, abstandUnten, abstand ?? "weit")}`}>
      <Einblenden>
        {ueberschrift && (
          <h2 className="font-serif text-2xl md:text-3xl font-semibold mb-2 text-center">
            {ueberschrift}
          </h2>
        )}
        {unterzeile && (
          <p className="text-sm text-muted-foreground text-center mb-10">{unterzeile}</p>
        )}

        {/*
          * Mit Rückschau nach Jahr gruppiert, sonst eine schlichte Liste.
          * Ohne die Gruppierung stünden vierzig Termine ungegliedert
          * untereinander, und man fände das nächste Jahr nicht.
          */}
        <div className="space-y-3">
          {termine.slice(0, anzahl || 99).map((t, i, alle) => (
            <Fragment key={t.id}>
              {zurueck > 0 &&
                (i === 0 || t.start_date.slice(0, 4) !== alle[i - 1].start_date.slice(0, 4)) && (
                  <h3 className="font-serif text-lg font-semibold text-primary pt-4 first:pt-0">
                    {t.start_date.slice(0, 4)}
                  </h3>
                )}
            <div
              className="flex items-start gap-4 p-4 rounded-lg border bg-card hover:bg-muted/30 transition-colors"
            >
              <div className="flex-shrink-0 w-12 text-center">
                <p className="text-[10px] font-semibold text-primary uppercase tracking-wider">
                  {format(parseISO(t.start_date), "MMM", { locale }).toUpperCase()}
                </p>
                <p className="font-serif text-2xl font-bold text-foreground leading-none">
                  {format(parseISO(t.start_date), "d")}
                </p>
              </div>

              <div className="flex-1 min-w-0">
                <p className="font-medium text-foreground truncate">{t.title}</p>
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 mt-1">
                  <span className="flex items-center gap-1 text-xs text-muted-foreground">
                    <CalendarIcon className="w-3 h-3" />
                    {datum(t.start_date, t.end_date, t.all_day)}
                  </span>
                  {t.location && (
                    <span className="flex items-center gap-1 text-xs text-muted-foreground">
                      <MapPinIcon className="w-3 h-3" />
                      {t.location}
                    </span>
                  )}
                </div>
              </div>
            </div>
            </Fragment>
          ))}
        </div>
      </Einblenden>
    </section>
  );
}

// ── Kontaktformular ─────────────────────────────────────────────────────────

export function Kontaktformular({
  ueberschrift, hinweis, breite, abstandOben, abstandUnten, abstand,
}: Gemeinsam & { ueberschrift?: string; hinweis?: string }) {
  return (
    <section className={`${breitenKlasse(breite)} ${abstandKlasse(abstandOben, abstandUnten, abstand)}`}>
      {ueberschrift && <h2 className="font-serif text-2xl font-semibold mb-2">{ueberschrift}</h2>}
      {hinweis && <p className="text-sm text-muted-foreground mb-6">{hinweis}</p>}
      <KontaktFelder />
    </section>
  );
}

// ── Anfrage von Veranstaltern ───────────────────────────────────────────────

/**
 * Das laengere Formular fuer Museen und Veranstalter.
 *
 * Getrennt vom Kontaktformular, weil es andere Felder hat – Termin, Ort,
 * Besucherzahl, gewuenschte Epoche. Ein Verein, der so etwas nicht braucht,
 * nimmt den Baustein einfach nicht.
 */
export function Veranstalteranfrage({
  ueberschrift, hinweis, breite, abstandOben, abstandUnten, abstand,
}: Gemeinsam & { ueberschrift?: string; hinweis?: string }) {
  return (
    <section className={`${breitenKlasse(breite)} ${abstandKlasse(abstandOben, abstandUnten, abstand)}`}>
      {ueberschrift && <h2 className="font-serif text-2xl font-semibold mb-4">{ueberschrift}</h2>}
      {hinweis && (
        <div
          className="text-muted-foreground leading-relaxed mb-6 space-y-2"
          dangerouslySetInnerHTML={{ __html: DOMPurify.sanitize(hinweis) }}
        />
      )}
      <VeranstalterFelder />
    </section>
  );
}
