import DOMPurify from "dompurify";
import { lazy, Suspense, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, Calendar, Users, MapPin, Star } from "lucide-react";
import { useSiteImage } from "@/hooks/useSiteImage";
import { SpeicherBild } from "@/components/SpeicherBild";
import { useBranding } from "@/hooks/useBranding";
import { useSprache } from "@/hooks/useSprache";
import { cn } from "@/lib/utils";
import { FARBGRUND, abstandKlasse, flaechenKlasse, type Abstand, type Hintergrund } from "./gestaltung";
import type { Zeitpunkt } from "./lagekarte/NassauKarte";
import { kartenQuelle } from "./lagekarte/quelle";
import { istFremdeAdresse, sicheresZiel } from "@/lib/linkziel";

const Lagekarte = lazy(() => import("./lagekarte/Lagekarte"));

/*
 * Bausteine für den üblichen Aufbau einer Startseite: Willkommensbereich,
 * Eckdaten, Zeitstrahl, Aktionskästen.
 */

interface Grund {
  hintergrund?: Hintergrund;
  abstandOben?: Abstand;
  abstandUnten?: Abstand;
  abstand?: Abstand;
}

/** Ein Knopf, wie er im Willkommensbereich und in den Aktionskästen steht. */
function Aktionsknopf({ beschriftung, ziel, klasse }: {
  beschriftung: string; ziel?: string; klasse: string;
}) {
  const { t } = useSprache();
  const k = `inline-flex items-center px-6 py-3 rounded-md font-medium transition-colors ${klasse}`;
  // Ohne Ziel kein Knopf: Etwas, das wie ein Knopf aussieht und nichts tut,
  // lässt Besucher an der Seite zweifeln.
  const sicher = sicheresZiel(ziel);
  if (!sicher) return null;
  return istFremdeAdresse(sicher)
    ? <a href={sicher} target="_blank" rel="noreferrer" className={k}>{beschriftung}<span className="sr-only"> {t.neuesFenster}</span></a>
    : <Link to={sicher} className={k}>{beschriftung}</Link>;
}

/**
 * Der Willkommensbereich: Bild im Hintergrund, Text mittig, zwei Knöpfe.
 *
 * Anders als das Titelbild eine Einladung mit Handlungsaufforderung statt
 * eines blossen Titels.
 */
export function Willkommen({
  bildSchluessel, ueberschrift, text, knopf1, ziel1, knopf2, ziel2, hoehe,
}: {
  bildSchluessel: string;
  ueberschrift: string;
  text?: string;
  knopf1?: string; ziel1?: string;
  knopf2?: string; ziel2?: string;
  hoehe: "klein" | "mittel" | "gross";
}) {
  const bild = useSiteImage(bildSchluessel ?? "");
  const marke = useBranding();
  const polster = { klein: "py-10", mittel: "py-16 md:py-20", gross: "py-24 md:py-32" };

  // Ohne hinterlegtes Bild der Farbverlauf: Ein <img> ohne Adresse zeigte ein
  // zerbrochenes Symbol.
  const hatBild = Boolean(bildSchluessel && bild.src);

  // Ohne Überschrift der Vereinsname: Eine leere Zeile an dieser Stelle sieht
  // nach Fehler aus, und den Namen kennt die Installation ohnehin.
  const titel = ueberschrift?.trim() || marke.org_name;

  const einleitung = text?.trim() || marke.org_tagline || "";

  return (
    <section className={`relative flex items-center justify-center overflow-hidden ${polster[hoehe] ?? polster.mittel}`}>
      {hatBild ? (
        <>
          {/* Das fertige HTML lädt dieses Bild vor (scripts/vorabzug.mjs) –
              mit denselben Fassungen und `sizes` wie hier, sonst lüde der
              Browser es zweimal. */}
          <SpeicherBild bild={bild} className="absolute inset-0 w-full h-full object-cover" vorrang />
          <div className="absolute inset-0 bg-gradient-to-t from-background via-background/60 to-background/30" />
        </>
      ) : (
        <div aria-hidden className={`absolute inset-0 ${FARBGRUND}`} />
      )}
      <div className="relative z-10 container flex items-center justify-center px-4">
        <div className="text-center max-w-2xl animate-in fade-in slide-in-from-bottom-[30px] [animation-duration:800ms] fill-mode-both motion-reduce:animate-none">
          <h1 className="font-serif text-3xl md:text-5xl lg:text-6xl font-bold mb-4 drop-shadow-lg leading-tight">
            {titel}
          </h1>
          {einleitung && (
            <div
              className="text-sm md:text-base text-foreground/80 leading-relaxed max-w-2xl mx-auto
                [&>p]:mt-2 [&>p:first-child]:mt-0"
              dangerouslySetInnerHTML={{ __html: DOMPurify.sanitize(einleitung) }}
            />
          )}
          {(knopf1 || knopf2) && (
            <div className="flex flex-col sm:flex-row items-center justify-center gap-3 mt-6">
              {knopf1 && (
                <Aktionsknopf
                  beschriftung={knopf1}
                  ziel={ziel1}
                  klasse="bg-primary text-primary-foreground hover:opacity-90"
                />
              )}
              {knopf2 && (
                <Aktionsknopf
                  beschriftung={knopf2}
                  ziel={ziel2}
                  klasse="border border-foreground/30 hover:bg-foreground/10"
                />
              )}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}

const SYMBOLE = { kalender: Calendar, leute: Users, ort: MapPin, stern: Star };
export type EckdatenSymbol = keyof typeof SYMBOLE;

/** Die schmale Leiste mit Eckdaten: seit wann, wie viele, wo. */
export function Eckdaten({
  eintraege, abstandOben, abstandUnten, abstand,
}: Grund & { eintraege: { symbol: EckdatenSymbol; text: string; hervorgehoben?: string }[] }) {
  const liste = eintraege ?? [];
  if (liste.length === 0) return null;

  return (
    // bg-muted/30 statt bg-muted: sonst wird aus dem dezenten Band ein grauer Streifen.
    <section
      className={`border-b bg-muted/30 ${abstandKlasse(abstandOben, abstandUnten, abstand ?? "klein")}`}
    >
      <div className="container">
        <div className="flex flex-wrap items-center justify-center gap-6 md:gap-12 text-sm text-muted-foreground">
          {liste.map((e, i) => {
            const Symbol = SYMBOLE[e.symbol] ?? Star;
            return (
              <div key={i} className="flex items-center gap-2">
                <Symbol className="w-4 h-4 text-primary shrink-0" />
                <span>
                  {e.text}
                  {e.hervorgehoben && <strong className="text-foreground"> {e.hervorgehoben}</strong>}
                </span>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}

interface Punkt {
  titel: string;
  jahre: string;
  untertitel: string;
  bildSchluessel: string;
  ziel?: string;
  /** Kurzer Text unter dem Titel. */
  text?: string;
  /** Welche Lagekarte neben dem Bild steht; ohne Karte nimmt das Bild die ganze Breite. */
  karte?: Zeitpunkt | "";
}

/**
 * Mehrere Darstellungszeiten mit Bild, auf Wunsch mit Lagekarte daneben, und
 * einer Zeitleiste darunter, die beides umschaltet.
 *
 * Bild, Karte und Zeitleiste stehen in einer gemeinsamen Kachel, damit sie als
 * ein Ganzes gelesen werden: Zeit wählen, Darstellung sehen, Raum verstehen.
 * Das Bild bekommt etwas mehr Breite als die Karte, weil die Darstellung das
 * Angebot ist und die Karte sie nur einordnet.
 */
export function Zeitstrahl({
  ueberschrift, punkte, hintergrund, abstandOben, abstandUnten, abstand,
}: Grund & { ueberschrift?: string; punkte: Punkt[] }) {
  const [aktiv, setAktiv] = useState(0);
  const { t } = useSprache();
  const liste = punkte ?? [];
  if (liste.length === 0) return null;
  const nr = Math.min(aktiv, liste.length - 1);
  const gewaehlt = liste[nr];
  const karte = gewaehlt.karte || null;
  const mitKarte = liste.some((p) => p.karte);
  const quelle = karte ? kartenQuelle(t, karte) : "";

  return (
    <section className={`${flaechenKlasse(hintergrund ?? "karte")} ${abstandKlasse(abstandOben, abstandUnten, abstand ?? "weit")}`}>
      <div className="container">
        {ueberschrift && (
          <h2 className="font-serif text-2xl md:text-3xl font-semibold text-center mb-12">{ueberschrift}</h2>
        )}
        <div className="max-w-5xl mx-auto">
          <div className="overflow-hidden rounded-xl border bg-background shadow-sm">
            <div className={cn(
              "grid md:aspect-[2/1]",
              karte ? "md:grid-cols-[11fr_9fr]" : "aspect-[4/3]",
            )}>
              <Bildhaelfte punkte={liste} aktiv={nr} mitKarte={Boolean(karte)} />
              {karte && (
                <div className="relative aspect-square border-t md:aspect-auto md:border-l md:border-t-0">
                  <Suspense fallback={<div className="absolute inset-0 bg-karte-land" />}>
                    <Lagekarte zeit={karte} />
                  </Suspense>
                </div>
              )}
            </div>

            {liste.length > 1 && (
              <Zeitleiste
                punkte={liste}
                aktiv={nr}
                waehlen={setAktiv}
                // Ohne Karte gehört die Leiste unter das Bild; mit Karte
                // trennt eine Ockerlinie sie von beidem.
                className={mitKarte ? "border-t border-primary/50" : "border-t"}
              />
            )}
          </div>

          {quelle && (
            <p className="mt-4 text-center text-[11px] leading-relaxed text-muted-foreground">{quelle}</p>
          )}
        </div>
      </div>
    </section>
  );
}

/**
 * Die Leiste mit den Jahreszahlen. Die Linie füllt sich bis zur gewählten
 * Zeit, damit sichtbar ist, wo man in der Geschichte steht.
 */
function Zeitleiste({ punkte, aktiv, waehlen, className }: {
  punkte: Punkt[]; aktiv: number; waehlen: (i: number) => void; className?: string;
}) {
  const n = punkte.length;
  // Die Linie läuft von der Mitte der ersten bis zur Mitte der letzten Spalte.
  const rand = `${50 / n}%`;
  const gefuellt = `calc((100% - ${100 / n}%) * ${aktiv / (n - 1)})`;
  return (
    <div className={cn("relative bg-card px-2 pb-4 pt-5 sm:px-6", className)}>
      <div className="relative">
        <div aria-hidden className="absolute top-[0.4rem] h-px bg-border" style={{ left: rand, right: rand }} />
        <div
          aria-hidden
          className="absolute top-[0.4rem] h-px bg-primary transition-[width] duration-500 ease-out motion-reduce:transition-none"
          style={{ left: rand, width: gefuellt }}
        />
        <div className="relative grid" style={{ gridTemplateColumns: `repeat(${n}, minmax(0, 1fr))` }}>
          {punkte.map((p, i) => (
            <button
              key={i}
              type="button"
              onClick={() => waehlen(i)}
              // Sichtbar steht nur die Jahreszahl; welche Darstellung
              // dahinter liegt, sagt das Bild – für den Screenreader
              // steht es hier.
              aria-pressed={i === aktiv}
              className="group flex min-h-11 cursor-pointer flex-col items-center rounded-md px-1 text-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <span className="sr-only">{p.titel}, </span>
              <span
                aria-hidden="true"
                className={cn(
                  "mb-2.5 block h-3.5 w-3.5 rounded-full border-2 transition-all duration-300 motion-reduce:transition-none",
                  i === aktiv
                    ? "border-primary bg-primary shadow-[0_0_0_4px_hsl(var(--primary)/0.18)]"
                    : i < aktiv
                      ? "border-primary bg-card"
                      : "border-muted-foreground/40 bg-card group-hover:border-primary",
                )}
              />
              <span className={cn(
                "font-serif text-sm font-semibold transition-colors md:text-lg",
                i === aktiv ? "text-primary" : "text-muted-foreground group-hover:text-foreground",
              )}>
                {p.jahre}
              </span>
              <span className={cn(
                "mt-0.5 text-xs transition-colors md:text-sm",
                i === aktiv ? "text-foreground" : "text-muted-foreground/70 group-hover:text-muted-foreground",
              )}>
                {p.untertitel}
              </span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

/**
 * Die Bilder aller Darstellungen übereinander; das gewählte wird eingeblendet.
 * Ein harter Tausch wirkte beim Umschalten abrupt, und so liegen die anderen
 * Bilder schon bereit.
 */
function Bildhaelfte({ punkte, aktiv, mitKarte }: { punkte: Punkt[]; aktiv: number; mitKarte: boolean }) {
  const punkt = punkte[aktiv];
  const { t } = useSprache();
  return (
    // Auf dem Handy stehen Bild und Karte untereinander; die Mindesthöhe
    // lässt dem Text über dem Bild genug Raum.
    <div className={cn("relative overflow-hidden bg-foreground", mitKarte && "min-h-[24rem] md:min-h-0")}>
      {punkte.map((p, i) => (
        <Ebenenbild key={i} schluessel={p.bildSchluessel} sichtbar={i === aktiv} mitKarte={mitKarte} />
      ))}
      <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/40 to-transparent" />
      {/* Neu gesetzt bei jedem Wechsel, damit der Text mit dem Bild kommt. */}
      <div
        key={aktiv}
        className="absolute bottom-0 left-0 right-0 p-6 md:p-8 animate-in fade-in slide-in-from-bottom-2 duration-500 motion-reduce:animate-none"
      >
        {/* Die Vereinsfarbe selbst, nicht ihre Schriftfarbe: Die ist für
            hellen Grund gewählt und wäre auf dem dunklen Verlauf schlecht
            lesbar. */}
        <p className="text-xs text-[hsl(var(--primary))] font-medium uppercase tracking-wider mb-1 drop-shadow-md">
          {[punkt.untertitel, punkt.jahre].filter(Boolean).join(" · ")}
        </p>
        <h3 className="font-serif font-bold text-white drop-shadow-lg text-2xl md:text-4xl">{punkt.titel}</h3>
        {punkt.text && <p className="mt-2 max-w-md text-sm leading-relaxed text-white/85">{punkt.text}</p>}
        {punkt.ziel && (
          <Link
            to={punkt.ziel}
            className="group mt-3 inline-flex items-center gap-1 text-sm font-medium text-white underline-offset-4 hover:underline"
          >
            {t.zurDarstellung}
            <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" aria-hidden />
          </Link>
        )}
      </div>
    </div>
  );
}

function Ebenenbild({ schluessel, sichtbar, mitKarte }: { schluessel: string; sichtbar: boolean; mitKarte: boolean }) {
  const bild = useSiteImage(schluessel);
  return (
    // Leerer Alternativtext: Der Titel steht als Überschrift darüber.
    <SpeicherBild
      bild={bild}
      alt=""
      loading="lazy"
      sizes={mitKarte ? "auto, (min-width: 768px) 560px, 100vw" : "auto, (min-width: 1024px) 1024px, 100vw"}
      aria-hidden={!sichtbar}
      className={cn(
        "absolute inset-0 h-full w-full object-cover transition-[opacity,transform] duration-700 ease-out motion-reduce:transition-none",
        sichtbar ? "scale-100 opacity-100" : "scale-[1.03] opacity-0",
      )}
    />
  );
}

/** Kästen mit Titel, Text und Knopf – meist der Abschluss einer Seite. */
export function Aktionskaesten({
  kaesten, hintergrund, abstandOben, abstandUnten, abstand,
}: Grund & { kaesten: { titel: string; text: string; knopf: string; ziel: string; betont?: boolean }[] }) {
  const liste = kaesten ?? [];
  if (liste.length === 0) return null;

  return (
    <section className={`${flaechenKlasse(hintergrund ?? "karte")} ${abstandKlasse(abstandOben, abstandUnten, abstand ?? "weit")}`}>
      <div className="container max-w-4xl mx-auto">
        <div className={`grid grid-cols-1 gap-8 ${liste.length >= 3 ? "md:grid-cols-3" : "md:grid-cols-2"}`}>
          {liste.map((k, i) => (
            <div key={i} className="text-center p-8 rounded-lg border bg-background">
              <h3 className="font-serif text-xl font-semibold mb-3">{k.titel}</h3>
              {k.text && <p className="text-sm text-muted-foreground mb-6">{k.text}</p>}
              {k.knopf && (
                <Aktionsknopf
                  beschriftung={k.knopf}
                  ziel={k.ziel}
                  klasse={k.betont
                    ? "bg-primary text-primary-foreground hover:opacity-90"
                    : "border hover:bg-muted"}
                />
              )}
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
