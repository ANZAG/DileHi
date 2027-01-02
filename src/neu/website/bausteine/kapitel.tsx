import { useRef } from "react";
import VeranstalterFelder from "@/components/kontakt/VeranstalterFelder";
import { useSprache } from "@/hooks/useSprache";
import { mitWerten } from "@/lib/texte";
import { NeuerText, useKapitel } from "../aufbau";
import { Absaetze, Aufruf, Bild, GekuerzterText, Pfeil, Verweis } from "../teile";
import type {
  AbschnittAngaben, AnfrageAngaben, AusruestungAngaben, BilderpaarAngaben, DarstellungslisteAngaben, KapitelAngaben,
  MitmachWegAngaben, StichworteAngaben, TextkarteAngaben, ThemaAngaben, VorfuehrungenAngaben,
} from "../typen";

/* Ein Kapitel und was darin stehen kann. */

/** Der Anfang eines Kapitels: große Ziffer, Überschrift, Vorspann. Die Nummer folgt aus der Reihenfolge. */
export function Kapitel({ id, ueberschrift, inhalt, durchsehen }: KapitelAngaben & { id?: string }) {
  const { t } = useSprache();
  const nr = useKapitel().findIndex((k) => k.id === id) + 1 || 1;
  return (
    <div className="breit auftakt">
      <b className="ziffer" aria-hidden="true">{nr}</b>
      <div>
        <h2><span className="vorlesen">{mitWerten(t.kapitel, { nr: String(nr) })} </span>{ueberschrift}<NeuerText an={durchsehen} /></h2>
        <Absaetze inhalt={inhalt} />
      </div>
    </div>
  );
}

/** Stichwort links, Erklärung rechts. */
function Punkte({ punkte }: { punkte: { titel: string; text: React.ReactNode }[] }) {
  return (
    <dl className="punkte">
      {punkte.map((p, i) => <div key={i}><dt>{p.titel}</dt><dd>{p.text}</dd></div>)}
    </dl>
  );
}

/**
 * Ein Abschnitt im Kapitel: links Überschrift oder Bild, rechts Text. Unter dem
 * Text können Stichworte oder eine Liste mit Jahren stehen.
 */
export function Abschnitt({
  ueberschrift, inhalt, bildart, bildSchluessel, ausschnitt, bildunterschrift, punkte, stationen, durchsehen,
}: AbschnittAngaben) {
  const danach = (
    <>
      {punkte?.length > 0 && <Punkte punkte={punkte} />}
      {stationen?.length > 0 && (
        <ul className="auftritte">{stationen.map((s, i) => <li key={i}><b>{s.name}</b><span>{s.jahre}</span></li>)}</ul>
      )}
    </>
  );
  const titel = <h3>{ueberschrift}<NeuerText an={durchsehen} /></h3>;
  const mitBild = bildart && bildart !== "ohne";
  const text = <GekuerzterText klasse="text" inhalt={inhalt} davor={mitBild && titel} danach={danach} />;

  if (!mitBild) return <div className="lauf breit">{titel}{text}</div>;
  const bild = <Bild schluessel={bildSchluessel} ausschnitt={ausschnitt} />;
  const unterschrift = bildunterschrift && <figcaption>{bildunterschrift}</figcaption>;
  return (
    <div className={`lauf breit mit${bildart === "foto" ? "bild" : bildart}`}>
      {bildart === "wappen" && bild}
      {bildart === "siegel" && <figure>{bild}{unterschrift}</figure>}
      {bildart === "foto" && <figure className="bild"><div className="foto">{bild}</div>{unterschrift}</figure>}
      {text}
    </div>
  );
}

/** Text links, rechts ein rundes Bild mit Unterschrift, meist eine Karte. */
export function Textkarte({ ueberschrift, inhalt, bildSchluessel, ausschnitt, bildunterschrift, durchsehen }: TextkarteAngaben) {
  return (
    <div className="region breit">
      <GekuerzterText inhalt={inhalt} davor={<h3>{ueberschrift}<NeuerText an={durchsehen} /></h3>} />
      <figure>
        <Bild schluessel={bildSchluessel} ausschnitt={ausschnitt} />
        {bildunterschrift && <figcaption>{bildunterschrift}</figcaption>}
      </figure>
    </div>
  );
}

/** Ein größeres Thema im Kapitel: breites Foto, darunter drei kurze Texte. */
export function Thema({ ueberschrift, einleitung, bildSchluessel, ausschnitt, spalten, durchsehen }: ThemaAngaben) {
  return (
    <div className="breit bauen">
      <div className="kopfzeile">
        <h3>{ueberschrift}<NeuerText an={durchsehen} /></h3>
        {einleitung && <p>{einleitung}</p>}
      </div>
      <figure className="bild"><div className="foto"><Bild schluessel={bildSchluessel} ausschnitt={ausschnitt} /></div></figure>
      <div className="drei">
        {(spalten ?? []).map((s, i) => <GekuerzterText key={i} inhalt={s.inhalt} davor={<h4>{s.titel}</h4>} />)}
      </div>
    </div>
  );
}

/** Zwei Bilder nebeneinander, das zweite nach unten versetzt. */
export function Bilderpaar({ art, bilder }: BilderpaarAngaben) {
  return (
    <div className={`${art === "hochformat" ? "paar zwei" : "bildpaar"} breit`}>
      {(bilder ?? []).slice(0, 2).map((b, i) => (
        <figure key={i} className="bild">
          <div className="foto"><Bild schluessel={b.bildSchluessel} ausschnitt={b.ausschnitt} /></div>
          {b.bildunterschrift && <figcaption>{b.bildunterschrift}</figcaption>}
        </figure>
      ))}
    </div>
  );
}

/** Drei Vorführungen: links ein hohes Bild, rechts zwei breite. */
export function Vorfuehrungen({ eintraege }: VorfuehrungenAngaben) {
  return (
    <div className="arbeiten breit">
      {(eintraege ?? []).map((e, i) => (
        <figure key={i} className={`arbeit ${i === 0 ? "a1" : "a2"}`}>
          <span className="foto"><Bild schluessel={e.bildSchluessel} ausschnitt={e.ausschnitt} /></span>
          <b>{e.titel}</b>
          {e.unterzeile && <span className="u">{e.unterzeile}</span>}
          {e.jahre && <span className="z">{e.jahre}</span>}
        </figure>
      ))}
    </div>
  );
}

/** Eine Liste aus Stichwort und Erklärung über die ganze Breite. */
export function Stichworte({ eintraege }: StichworteAngaben) {
  return <div className="breit angebot"><Punkte punkte={eintraege ?? []} /></div>;
}

/** Freigestellte Stücke in einem Band, das sich seitlich scrollen lässt. */
export function Ausruestung({ ueberschrift, text, stuecke, anker }: AusruestungAngaben) {
  const { t } = useSprache();
  const band = useRef<HTMLDivElement>(null);
  const schritt = (richtung: 1 | -1) => {
    const breite = (band.current?.firstElementChild as HTMLElement | null)?.offsetWidth ?? 300;
    const ruhig = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    band.current?.scrollBy({ left: richtung * breite * 1.5, behavior: ruhig ? "auto" : "smooth" });
  };
  return (
    <div className="stuecke" id={anker || undefined}>
      <div className="kopf breit">
        <div><h3>{ueberschrift}</h3>{text && <p>{text}</p>}</div>
        <div className="pfeile">
          <button type="button" aria-label={t.zurueck} onClick={() => schritt(-1)}><Pfeil nach="links" /></button>
          <button type="button" aria-label={t.weiter} onClick={() => schritt(1)}><Pfeil nach="rechts" /></button>
        </div>
      </div>
      <div
        ref={band} className="band" tabIndex={0} role="group" aria-label={t.ausruestungHinweis}
        onKeyDown={(e) => {
          if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
          e.preventDefault();
          schritt(e.key === "ArrowRight" ? 1 : -1);
        }}
      >
        {(stuecke ?? []).map((s, i) => (
          <figure key={i}>
            <div className="stueckplatz"><Bild schluessel={s.bildSchluessel} schmuck sofort sizes="(max-width: 760px) 250px, 31vw" /></div>
            <figcaption>{s.titel}</figcaption>
          </figure>
        ))}
      </div>
    </div>
  );
}

/** Verweise auf die Darstellungen, je Zeile Bild, Name und Jahre. */
export function Darstellungsliste({ ueberschrift, eintraege }: DarstellungslisteAngaben) {
  return (
    <section className="breit darst">
      <h3>{ueberschrift}</h3>
      <div>
        {(eintraege ?? []).map((e, i) => (
          <Verweis key={i} ziel={e.ziel}>
            <Bild schluessel={e.bildSchluessel} ausschnitt={e.ausschnitt} schmuck />
            <span><b>{e.titel}</b><span>{e.text}</span></span>
            {e.jahre && <span className="z">{e.jahre}</span>}
          </Verweis>
        ))}
      </div>
    </section>
  );
}

/** Der Weg in den Verein: zwei Spalten Text, darunter die Schritte mit dem Knopf. */
export function MitmachWeg({ spalten, ueberschrift, schritte, knopf, ziel, durchsehen }: MitmachWegAngaben) {
  return (
    <div className="mitmachen breit">
      <div className="spalten">
        {(spalten ?? []).map((s, i) => <div key={i}><h3>{s.titel}</h3><Absaetze inhalt={s.inhalt} /></div>)}
      </div>
      <div className="weg">
        <h3>{ueberschrift}<NeuerText an={durchsehen} /></h3>
        <Punkte punkte={(schritte ?? []).map((s) => ({ titel: s.titel, text: <Absaetze inhalt={s.inhalt} /> }))} />
        <Aufruf text={knopf} ziel={ziel} art="knopf" />
      </div>
    </div>
  );
}

/** Das Formular für Veranstalter. */
export function Anfrage({ ueberschrift }: AnfrageAngaben) {
  return (
    <div className="lauf breit" id="anfrage">
      <div className="fest"><h3>{ueberschrift}</h3></div>
      <div className="text formular"><VeranstalterFelder /></div>
    </div>
  );
}
