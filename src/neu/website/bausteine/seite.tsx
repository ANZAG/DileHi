import { useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { epochenSchluessel, ladeEpochenquellen } from "@/daten/epochen";
import { useRahmentexte, useSprache } from "@/hooks/useSprache";
import { useSiteImages } from "@/hooks/useSiteImage";
import { betonung } from "@/lib/betonung";
import { mitWerten } from "@/lib/texte";
import { useKapitel } from "../aufbau";
import { Absaetze, Bild, Pfeil, Verweis } from "../teile";
import type {
  BegruendungAngaben, BilderstreifenAngaben, FragenAngaben, KopfbildAngaben, NachweiseAngaben, NaechsteSeiteAngaben,
} from "../typen";

/* Anfang und Ende einer Unterseite: Kopf mit Bild und Kapitelleiste, Galerie, Fragen, Nachweise. */

/** Titel, Kopfbild und darunter die Leiste, die zu den Kapiteln springt. */
export function Kopfbild({ ueberschrift, unterzeile, eckzeile, bildSchluessel, ausschnitt }: KopfbildAngaben) {
  const { t } = useSprache();
  const kapitel = useKapitel();
  return (
    <>
      <header className="kopfseite breit">
        <h1>{ueberschrift}</h1>
        {unterzeile && <p className="unter">{unterzeile}</p>}
        {eckzeile?.length > 0 && <p className="eckzeile">{eckzeile.map((e, i) => <span key={i}>{e.wert}</span>)}</p>}
      </header>
      <figure className="randlos">
        <div className="rahmen"><Bild schluessel={bildSchluessel} ausschnitt={ausschnitt} vorrang /></div>
      </figure>
      {kapitel.length > 1 && (
        <nav className="inhalt breit" aria-label={t.direktZumKapitel}>
          <ol>
            {kapitel.map((k, i) => (
              <li key={k.id ?? i}>
                <a href={`#${k.anker}`}>
                  <i aria-hidden="true">{String(i + 1).padStart(2, "0")}</i>
                  <b>{k.beschriftung || k.ueberschrift}</b>
                  <Pfeil nach="runter" />
                </a>
              </li>
            ))}
          </ol>
        </nav>
      )}
    </>
  );
}

/** Ein ruhiger Absatz für sich, Überschrift links, Text rechts. */
export function Begruendung({ ueberschrift, inhalt }: BegruendungAngaben) {
  return (
    <section className="warum breit">
      <h2>{ueberschrift}</h2>
      <Absaetze inhalt={inhalt} />
    </section>
  );
}

/** Höhe des Streifens in `website.css`; aus ihr folgt die Breite jedes Bildes. */
const STREIFEN_HOEHE = 560;

/** Bilder in einem Streifen zum seitlichen Scrollen; ein Klick zeigt eines groß. */
export function Bilderstreifen({ ueberschrift, bilder }: BilderstreifenAngaben) {
  const { t } = useSprache();
  const { data: alle } = useSiteImages();
  const fenster = useRef<HTMLDialogElement>(null);
  const [gross, setGross] = useState<{ schluessel: string; titel: string } | null>(null);

  const zeige = (schluessel: string, titel: string) => {
    setGross({ schluessel, titel });
    fenster.current?.showModal();
  };
  return (
    <section className="galerie">
      <h2 className="breit">{ueberschrift}</h2>
      <div className="film" tabIndex={0} role="group" aria-label={t.galerieHinweis}>
        {(bilder ?? []).map((b, i) => {
          const bild = alle?.[b.bildSchluessel];
          const titel = b.bildunterschrift || bild?.alt || "";
          const breite = bild?.breite && bild.hoehe ? Math.round((STREIFEN_HOEHE * bild.breite) / bild.hoehe) : 800;
          return (
            <button key={i} type="button" aria-label={mitWerten(t.grossZeigen, { titel })} onClick={() => zeige(b.bildSchluessel, titel)}>
              <Bild schluessel={b.bildSchluessel} sizes={`${breite}px`} />
            </button>
          );
        })}
      </div>
      <dialog ref={fenster} aria-label={gross?.titel} onClick={() => fenster.current?.close()}>
        <button type="button" aria-label={t.schliessen}>
          {gross && <Bild schluessel={gross.schluessel} vorrang sizes="92vw" />}
        </button>
        <p>{gross?.titel}</p>
      </dialog>
    </section>
  );
}

/** Fragen und Antworten, alle offen lesbar. */
export function Fragen({ ueberschrift, fragen }: FragenAngaben) {
  return (
    <section className="fragen breit">
      <h2>{ueberschrift}</h2>
      <div className="reihen">
        {(fragen ?? []).map((f, i) => (
          <div key={i}><h3>{f.titel}</h3><div><Absaetze inhalt={f.inhalt} /></div></div>
        ))}
      </div>
    </section>
  );
}

/** Quellen und Bildnachweise zum Aufklappen. Die Quellen kommen aus der Quellenverwaltung. */
export function Nachweise({ epoche, weitereQuellen = [], bildnachweise = [] }: NachweiseAngaben) {
  const { t } = useSprache();
  const uebersetzt = useRahmentexte();
  const { data: quellen = [] } = useQuery({
    queryKey: epochenSchluessel.quellen(epoche),
    queryFn: () => ladeEpochenquellen(epoche),
    enabled: Boolean(epoche),
  });
  return (
    <section className="quellen breit">
      {quellen.length + weitereQuellen.length > 0 && (
        <details>
          <summary>{t.quellenTitel}<span aria-hidden="true" /></summary>
          <div className="quellenliste">
            <div className="leise"><p>{t.quellenEinleitung}</p><p>{t.quellenFragen}</p></div>
            <ul>
              {quellen.map((q) => (
                <li key={q.id} dangerouslySetInnerHTML={{ __html: betonung(uebersetzt[`source:${q.id}`] ?? q.text) }} />
              ))}
              {weitereQuellen.map((q, i) => <li key={i} dangerouslySetInnerHTML={{ __html: betonung(q.quelle) }} />)}
            </ul>
          </div>
        </details>
      )}
      {bildnachweise.length > 0 && (
        <details>
          <summary>{t.bildnachweise}<span aria-hidden="true" /></summary>
          <dl className="bildliste">
            {bildnachweise.map((b, i) => (
              <div key={i}>
                <dt>{b.bildSchluessel && <Bild schluessel={b.bildSchluessel} schmuck sizes="96px" />}{b.titel}</dt>
                <dd><Absaetze inhalt={b.inhalt} /></dd>
              </div>
            ))}
          </dl>
        </details>
      )}
    </section>
  );
}

/** Der große Verweis am Ende, der zur nächsten Seite führt. */
export function NaechsteSeite({ oberzeile, titel, ziel, bildSchluessel, ausschnitt }: NaechsteSeiteAngaben) {
  return (
    <Verweis ziel={ziel} className="weiter breit">
      <span className="rundbild"><Bild schluessel={bildSchluessel} ausschnitt={ausschnitt} schmuck /></span>
      <span><small>{oberzeile}</small><b>{titel}</b></span>
    </Verweis>
  );
}
