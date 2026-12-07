import DOMPurify from "dompurify";
import { useSprache } from "@/hooks/useSprache";
import { Link } from "react-router-dom";
import { BookOpen, Info, Lightbulb, Users, Star, ShieldCheck } from "lucide-react";
import { abstandKlasse, breitenKlasse, type Abstand, type Breite } from "./gestaltung";
import { istFremdeAdresse, sicheresZiel } from "@/lib/linkziel";

const SYMBOLE = {
  keins: null,
  buch: BookOpen,
  info: Info,
  gluehbirne: Lightbulb,
  leute: Users,
  stern: Star,
  schild: ShieldCheck,
};

export type KastenSymbol = keyof typeof SYMBOLE;

/**
 * Ein hervorgehobener Kasten: Symbol, Überschrift, Text, optional ein Knopf.
 *
 * Der Knopf gehört in den Kasten und ist kein eigener Baustein: Ein Knopf,
 * der darunter herausrutscht, sieht aus wie ein Fehler.
 */
export function Hinweiskasten({
  symbol, stil, ebene, ueberschrift, inhalt, knopf, ziel,
  betont, breite, abstandOben, abstandUnten, abstand,
}: {
  symbol: KastenSymbol;
  stil?: "hinweis" | "notiz" | "abschnitt";
  /**
   * Rangstufe der Ueberschrift: h3, wenn der Kasten einen Abschnitt nur
   * erlaeutert und kein neues Thema beginnt – fuer Vorleseprogramme und
   * Suchmaschinen der Unterschied zwischen Kapitel und Einschub.
   */
  ebene?: "h2" | "h3";
  ueberschrift?: string;
  inhalt: unknown;
  knopf?: string;
  ziel?: string;
  betont?: boolean;
  breite?: Breite;
  abstandOben?: Abstand;
  abstandUnten?: Abstand;
  abstand?: Abstand;
}) {
  const { t } = useSprache();
  const Symbol = SYMBOLE[symbol] ?? null;

  // „hinweis“   – der grosse Kasten mit Symbol
  // „notiz“     – die schmale Randbemerkung ohne Symbol, Überschrift in der Vereinsfarbe
  // „abschnitt“ – nimmt einen ganzen Seitenabschnitt mit mehreren Untertiteln auf
  const notiz = stil === "notiz";
  const abschnitt = stil === "abschnitt";
  const Titel = ebene === "h3" ? "h3" : "h2";
  const sicher = sicheresZiel(ziel);

  // Die Abstände brauchen „!“: Der Reihenabstand von `space-y-3` heisst bei
  // Tailwind `> :not([hidden]) ~ :not([hidden])` und wiegt schwerer als ein
  // schlichtes `.klasse h3`. Ohne „!“ bliebe es bei 12 px.
  const untertitel =
    "[&_h3]:font-semibold [&_h3]:text-foreground [&_h3]:text-base [&_h3]:!mt-6 [&_h3]:mb-2 " +
    "[&_h3:first-child]:!mt-0 [&_h3+*]:!mt-0";

  const textKlassen = notiz
    // Die Randbemerkung ist enger gesetzt als der grosse Kasten.
    ? "space-y-2 text-sm text-foreground/80 leading-relaxed [&_strong]:text-foreground"
    : "space-y-3 text-muted-foreground leading-relaxed [&_strong]:text-foreground " +
      "[&_ul]:list-disc [&_ul]:list-inside [&_ul]:pl-2 [&_ul]:space-y-1 " + untertitel;

  const text = typeof inhalt === "string"
    ? <div className={textKlassen} dangerouslySetInnerHTML={{ __html: DOMPurify.sanitize(inhalt) }} />
    : <div className={textKlassen}>{(inhalt as React.ReactNode) ?? null}</div>;

  return (
    <section className={`${breitenKlasse(breite)} ${abstandKlasse(abstandOben, abstandUnten, abstand ?? "klein")}`}>
      <div
        className={`rounded-xl border ${notiz ? "p-8" : "p-6 md:p-8"} ${
          betont ? "bg-primary/10 border-primary/25" : "bg-primary/5 border-primary/20"
        }`}
      >
        <div className="flex items-start gap-4">
          {Symbol && !notiz && !abschnitt && (
            // Auf dem Handy weggelassen: Das Symbol nimmt dort Platz, den der
            // Text besser gebrauchen kann.
            <div className="bg-primary/10 p-3 rounded-full hidden sm:block mt-1 shrink-0">
              <Symbol className="w-6 h-6 text-primary" />
            </div>
          )}
          <div className="min-w-0">
            {ueberschrift && (
              <Titel
                className={`font-serif font-semibold ${
                  abschnitt ? "text-2xl text-foreground mb-6"
                  : notiz ? "text-lg text-primary mb-3"
                  : "text-xl text-foreground mb-3"
                }`}
              >
                {ueberschrift}
              </Titel>
            )}
            {text}
            {knopf && (
              <p className="mt-4">
                {sicher && istFremdeAdresse(sicher) ? (
                  <a
                    href={sicher} target="_blank" rel="noreferrer"
                    className="inline-flex items-center gap-2 bg-primary text-primary-foreground px-5 py-2.5 rounded-lg font-medium hover:opacity-90 transition-opacity text-sm"
                  >
                    {knopf}<span className="sr-only"> {t.neuesFenster}</span>
                  </a>
                ) : (
                  <Link
                    to={sicher ?? "/"}
                    className="inline-flex items-center gap-2 bg-primary text-primary-foreground px-5 py-2.5 rounded-lg font-medium hover:opacity-90 transition-opacity text-sm"
                  >
                    {knopf}
                  </Link>
                )}
              </p>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}

export const KASTEN_STILE: { label: string; value: "hinweis" | "notiz" | "abschnitt" }[] = [
  { label: "Hinweis (groß, mit Symbol)", value: "hinweis" },
  { label: "Randbemerkung (schmal, ohne Symbol)", value: "notiz" },
  { label: "Ganzer Abschnitt (mit Untertiteln)", value: "abschnitt" },
];

export const KASTEN_SYMBOLE: { label: string; value: KastenSymbol }[] = [
  { label: "Ohne Symbol", value: "keins" },
  { label: "Buch", value: "buch" },
  { label: "Info", value: "info" },
  { label: "Glühbirne", value: "gluehbirne" },
  { label: "Personen", value: "leute" },
  { label: "Stern", value: "stern" },
  { label: "Schild", value: "schild" },
];
