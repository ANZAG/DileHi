import { useEffect, useId, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { useBranding } from "@/hooks/useBranding";
import { useSprache } from "@/hooks/useSprache";
import { ladeOeffentlicheTermine, veranstaltungSchluessel } from "@/daten/veranstaltungen";
import { sicheresZiel } from "@/lib/linkziel";
import { alsSkriptText, termineAlsDaten } from "@/lib/termineDaten";
import { Absaetze, Aufruf, Bild, Verweis } from "../teile";
import type {
  DreiZeitenAngaben, KlammerAngaben, UnterwegsAngaben, VorstellungAngaben, WappenstartAngaben, ZweiWegeAngaben,
} from "../typen";
import { alsZeitraum, kommendeTermine } from "./termine";

/* Die Abschnitte der Startseite. */

/** Der Einstieg: Überschrift zwischen zwei Wappen. */
export function Wappenstart({ ueberschrift, hervorgehoben, inhalt, knopf, ziel, wappen }: WappenstartAngaben) {
  const [region, verein] = wappen ?? [];
  return (
    <section className="wappenstart breit">
      {region && <Bild schluessel={region.bildSchluessel} vorrang klasse="nassau" sizes="(max-width: 760px) 46vw, 280px" />}
      <div>
        <h1>{ueberschrift}{hervorgehoben && <> <span>{hervorgehoben}</span></>}</h1>
        <Absaetze inhalt={inhalt} />
        <Aufruf text={knopf} ziel={ziel} art="knopf" />
      </div>
      {verein && <Bild schluessel={verein.bildSchluessel} vorrang klasse="verein" sizes="(max-width: 760px) 46vw, 280px" />}
    </section>
  );
}

/** Foto und kurzer Text über den Verein, darunter einige Eckdaten. */
export function Vorstellung({
  bildSchluessel, ausschnitt, ueberschrift, inhalt, eckdaten, knopf, ziel,
}: VorstellungAngaben) {
  return (
    <section className="wer breit mitfoto">
      <div className="foto"><Bild schluessel={bildSchluessel} ausschnitt={ausschnitt} /></div>
      <div>
        <h2>{ueberschrift}</h2>
        <Absaetze inhalt={inhalt} />
        {eckdaten?.length > 0 && (
          <dl className="eckdaten">
            {eckdaten.map((e, i) => <div key={i}><dt>{e.titel}</dt><dd>{e.wert}</dd></div>)}
          </dl>
        )}
        <Aufruf text={knopf} ziel={ziel} />
      </div>
    </section>
  );
}

/** So lange fährt eine Zeit aus; erst danach steht fest, wo sie auf der Seite liegt. */
const AUSGEFAHREN = 660;

/**
 * Die Darstellungen nebeneinander: Eine steht groß, die anderen schmal
 * daneben. Ein Klick auf ein schmales Bild fährt es aus, das große führt auf
 * seine Seite.
 */
export function DreiZeiten({ ueberschrift, zeiten }: DreiZeitenAngaben) {
  const [auf, setAuf] = useState(0);
  const gewechselt = useRef(false);
  const offene = useRef<HTMLDivElement>(null);
  const kennung = useId();
  const gehe = useNavigate();

  // Untereinander auf dem Handy rutscht die gewählte Zeit nach oben, weil die vorige darüber einfährt.
  useEffect(() => {
    if (!gewechselt.current) return;
    const warte = window.setTimeout(() => offene.current?.scrollIntoView({
      block: "nearest",
      behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth",
    }), AUSGEFAHREN);
    return () => window.clearTimeout(warte);
  }, [auf]);

  const waehle = (i: number) => { gewechselt.current = true; setAuf(i); };

  return (
    <section className="zeiten breit" id="zeiten">
      <h2>{ueberschrift}</h2>
      <div className="zeittueren"><div>
        {(zeiten ?? []).map((z, i) => {
          const offen = i === auf;
          const ziel = sicheresZiel(z.ziel);
          return (
            <div key={i} ref={offen ? offene : undefined} className={`tuer${offen ? " auf" : ""}`} style={{ "--blick": `${z.blick ?? 50}%` } as React.CSSProperties}>
              {/* Der Knopf in der Überschrift und der Verweis darunter tun dasselbe; für Tastatur und Vorlesen genügt das Bild als Zugabe. */}
              <a
                className="foto"
                href={ziel ?? undefined}
                tabIndex={-1}
                onClick={(e) => {
                  if (e.metaKey || e.ctrlKey || e.shiftKey) return;
                  e.preventDefault();
                  if (!offen) waehle(i);
                  else if (ziel) gehe(ziel);
                }}
              >
                <Bild schluessel={z.bildSchluessel} ausschnitt={z.ausschnitt} />
                <i aria-hidden="true" />
              </a>
              <h3>
                <button type="button" aria-expanded={offen} aria-controls={`${kennung}${i}`} onClick={() => !offen && waehle(i)}>
                  {z.titel}
                </button>
              </h3>
              <small>{z.jahre}</small>
              <div className="dazu" id={`${kennung}${i}`}>
                <div><p>{z.text}</p><Aufruf text={z.knopf} ziel={z.ziel} /></div>
              </div>
            </div>
          );
        })}
      </div></div>
    </section>
  );
}

/** Was die Zeiten verbindet: ein Absatz und daneben ein rundes Bild, etwa eine Karte. */
export function Klammer({ ueberschrift, text, knopf, ziel, bildSchluessel, ausschnitt }: KlammerAngaben) {
  return (
    <section className="region klammer breit">
      <div>
        <h2>{ueberschrift}</h2>
        <p>{text}</p>
        <Aufruf text={knopf} ziel={ziel} />
      </div>
      <Verweis ziel={ziel} className="kartenbild" tabIndex={-1} aria-hidden>
        <Bild schluessel={bildSchluessel} ausschnitt={ausschnitt} schmuck />
      </Verweis>
    </section>
  );
}

/** Kommende öffentliche Termine aus dem Kalender; steht nichts an, fehlt der ganze Abschnitt. */
export function Unterwegs({ ueberschrift, text }: UnterwegsAngaben) {
  const { sprache } = useSprache();
  const verein = useBranding();
  const jahr = new Date().getFullYear();
  const { data: termine = [] } = useQuery({
    queryKey: veranstaltungSchluessel.oeffentliche(jahr, 0),
    queryFn: () => ladeOeffentlicheTermine(jahr, 0),
  });
  const kommende = kommendeTermine(termine);
  if (kommende.length === 0) return null;
  const daten = termineAlsDaten(kommende, verein, `${window.location.origin}${window.location.pathname}`);
  return (
    <section className="termine breit" id="termine">
      <div className="kopfzeile">
        <h2>{ueberschrift}</h2>
        {text && <p>{text}</p>}
      </div>
      <ol className="liste">
        {kommende.map((t) => (
          <li key={t.id}><span className="wann">{alsZeitraum(t, sprache)}</span><b>{t.title}</b><span>{t.location}</span></li>
        ))}
      </ol>
      {daten && <script type="application/ld+json">{alsSkriptText(daten)}</script>}
    </section>
  );
}

/** Zwei große Verweise nebeneinander, etwa für Veranstalter und für neue Mitglieder. */
export function ZweiWege({ wege }: ZweiWegeAngaben) {
  return (
    <section className="wege breit">
      {(wege ?? []).map((w, i) => (
        <Verweis key={i} ziel={w.ziel}>
          <span className="foto"><Bild schluessel={w.bildSchluessel} ausschnitt={w.ausschnitt} /></span>
          <h2>{w.titel}</h2>
          <p>{w.text}</p>
          <span className="mehr">{w.knopf}</span>
        </Verweis>
      ))}
    </section>
  );
}
