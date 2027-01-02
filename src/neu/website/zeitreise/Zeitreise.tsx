import { useEffect, useId, useRef, useState, type CSSProperties } from "react";
import { Link } from "react-router-dom";
import { useSprache } from "@/hooks/useSprache";
import { sicheresZiel } from "@/lib/linkziel";
import { Aufruf, Bild, Pfeil, rolleZu } from "../teile";
import type { ZeitreiseAngaben } from "../typen";
import { ANFANG, PLATZ, SCHILDER, STATIONEN } from "./fahrplan";
import { Karte } from "./karte";
import { LEGENDE } from "./legende";
import { KARTENNAMEN } from "./namen";
import { anteil, jahrZu, mische, platzZu, ruhepunkt, stationZu } from "./rechnen";

const HOCHKANT = "(max-width:760px),(max-aspect-ratio:17/20)";
/** So schnell zieht die Karte dem Bildlauf nach, je Millisekunde. */
const FEDER = 0.02;

/**
 * Eine Karte, die beim Scrollen durch sieben Jahrhunderte führt: Sie fährt von
 * Station zu Station, daneben steht, was dort geschah.
 */
export default function Zeitreise({ ueberschrift, stationen, bildSchluessel }: ZeitreiseAngaben) {
  const { sprache, t } = useSprache();
  const reise = useRef<HTMLElement>(null);
  const namen = KARTENNAMEN[sprache];
  const texte = new Map((stationen ?? []).map((s) => [s.station, s]));
  const gehe = useReise(reise);

  return (
    <section ref={reise} className="reise" aria-label={ueberschrift}>
      <div className="kartenbuehne">
        <canvas className="land" role="img" aria-label={ueberschrift} />
        <div className="orte" aria-hidden="true">
          {SCHILDER.map((s) => (
            <span key={s.name} className={[s.klasse, s.links && "l"].filter(Boolean).join(" ") || undefined} style={{ opacity: 0 }}>
              {namen[s.name] ?? s.name}
            </span>
          ))}
        </div>
        <div className="nadel"><Bild schluessel={bildSchluessel} schmuck vorrang sizes="40px" /></div>
        <div className="uhr" aria-hidden="true">{STATIONEN[0].jahr}</div>
        {STATIONEN.map((s) => {
          const text = texte.get(s.name);
          const ziel = sicheresZiel(text?.ziel);
          return (
            <article key={s.name} className={`halt${s.kurz ? " kurz" : ""}`}>
              <h2>{text?.titel}</h2>
              <p className="ort">{text?.unterzeile}</p>
              <p className="t">{text?.text}</p>
              {text?.bildSchluessel && ziel
                ? <Link className="tor" to={ziel}><Bild schluessel={text.bildSchluessel} ausschnitt={text.ausschnitt} schmuck klasse="rund" sizes="84px" /><span>{text.knopf}</span></Link>
                : <Aufruf text={text?.knopf} ziel={text?.ziel} />}
            </article>
          );
        })}
        <div className="strahl" role="group" aria-label={t.zeitWaehlen}>
          <i /><b />
          {STATIONEN.map((s, i) => (
            <button
              key={s.name} type="button" className={s.kurz ? "zw" : undefined} aria-current={i === 0}
              style={{ left: `${PLATZ[i] * 100}%` } as CSSProperties} onClick={() => gehe.zu(i)}
            >
              <Strahlname name={s.name} titel={texte.get(s.name)?.titel} heute={t.heute} />
            </button>
          ))}
        </div>
        <div className="reisekopf"><h1>{ueberschrift}</h1><Legende /></div>
        <div className="reisepfeile">
          <button type="button" data-reise="ende" onClick={gehe.ansEnde}>{t.ueberspringen}</button>
          <button type="button" aria-label={t.vorigeStation} onClick={() => gehe.weiter(-1)}><Pfeil nach="links" /></button>
          <button type="button" onClick={() => gehe.weiter(1)}>{t.weiter} <Pfeil nach="rechts" /></button>
        </div>
      </div>
    </section>
  );
}

/** Die Farben der Karte zum Einblenden. Was an der gezeigten Station nicht vorkommt, stellt `useReise` blass. */
function Legende() {
  const { sprache, t } = useSprache();
  const [offen, setOffen] = useState(false);
  const kennung = useId();
  return (
    <div className="legende" onKeyDown={(e) => e.key === "Escape" && setOffen(false)}>
      <button type="button" aria-expanded={offen} aria-controls={kennung} onClick={() => setOffen(!offen)}>
        <span aria-hidden="true" />{t.legende}
      </button>
      <ul id={kennung} hidden={!offen}>
        {LEGENDE.map((e) => (
          <li key={e.zeichen}>
            <LegendenZeichen zeichen={e.zeichen} />{e.text[sprache]}
          </li>
        ))}
      </ul>
    </div>
  );
}

function LegendenZeichen({ zeichen }: { zeichen: string }) {
  if (zeichen === "strich") return <i className="strich" aria-hidden="true" />;
  if (zeichen === "pfeil") return <i className="pfeil" aria-hidden="true"><Pfeil nach="runter" /></i>;
  return <i style={{ background: zeichen }} aria-hidden="true" />;
}

/** Der Name auf dem Zeitstrahl. „1916/17“ wird am Handy zu „1916“. */
function Strahlname({ name, titel, heute }: { name: string; titel?: string; heute: string }) {
  if (name === "heute") return heute;
  const [jahr, rest] = (titel ?? name).split("/");
  return <>{jahr}{rest && <small>/{rest}</small>}</>;
}

/** Abstand vom oberen Fensterrand, in dem ein haftendes Element stehen bleibt. */
const haftet = (element: Element) => parseFloat(getComputedStyle(element).top) || 0;

/** Bewegt Karte, Texte und Zeitstrahl mit dem Bildlauf und gibt die Sprünge dazu zurück. */
function useReise(wurzel: React.RefObject<HTMLElement>) {
  const station = useRef(0);

  useEffect(() => {
    const feld = wurzel.current!;
    const $ = <E extends HTMLElement>(wahl: string) => feld.querySelector<E>(wahl)!;
    const ruhig = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const hochkant = window.matchMedia(HOCHKANT);
    const buehne = $(".kartenbuehne"), nadel = $(".nadel"), uhr = $(".uhr"), strahl = $(".strahl"), marke = $(".strahl b");
    const halte = [...feld.querySelectorAll<HTMLElement>(".halt")];
    const knoepfe = [...strahl.querySelectorAll("button")];
    const farben = [...feld.querySelectorAll(".legende li")];
    const karte = new Karte($("canvas") as unknown as HTMLCanvasElement, [...feld.querySelectorAll<HTMLElement>(".orte span")], ruhig);
    // Über der Bühne kann ein Hinweisstreifen stehen; dann haftet sie darunter.
    const oben = haftet(buehne);
    let hoehe = 1, strahlbreite = 0, stand = 0, tempo = 0, zuletzt = 0, bild = 0;

    const ziel = () => Math.min(99, Math.max(0, ANFANG - (feld.getBoundingClientRect().top - oben) / hoehe));
    const blende = (el: HTMLElement, deckend: number) => {
      el.style.opacity = String(deckend);
      el.style.visibility = deckend > 0 ? "visible" : "hidden";
    };

    const zeichne = () => {
      const t = stand;
      const { x, y, naehe } = karte.zeige(t);
      const groesse = nadel.offsetWidth || 40;
      nadel.style.opacity = "1";
      nadel.style.transform = `translate(${x - groesse / 2}px,${y - groesse * 0.62}px) scale(${mische(0.62, 1, anteil(naehe, 2, 2.9))})`;
      let deutlichste = 0;
      halte.forEach((h, i) => {
        const s = STATIONEN[i];
        const deckend = anteil(t, s.ankunft - 0.06, s.ankunft + 0.1)
          * (i < STATIONEN.length - 1 ? 1 - anteil(t, s.abfahrt, s.abfahrt + 0.08) : 1);
        deutlichste = Math.max(deutlichste, deckend);
        blende(h, deckend);
      });
      const jahr = jahrZu(t);
      uhr.style.opacity = String(t > STATIONEN[0].abfahrt ? 1 - Math.min(1, deutlichste * 1.6) : 0);
      uhr.textContent = String(Math.round(jahr));
      blende(strahl, 1);
      marke.style.transform = `translateX(${platzZu(jahr) * strahlbreite}px)`;
      station.current = stationZu(t);
      knoepfe.forEach((k, i) => k.setAttribute("aria-current", String(i === station.current)));
      farben.forEach((f, i) => f.classList.toggle("fern", LEGENDE[i].wann[station.current] !== "1"));
    };

    // Gedämpfte Feder: Die Bewegung setzt weich ein und läuft weich aus, unabhängig von der Bildrate.
    const takt = (jetzt: number) => {
      const dauer = Math.min(50, jetzt - zuletzt || 16), ende = ziel();
      zuletzt = jetzt;
      const abstand = stand - ende, zug = (tempo + FEDER * abstand) * dauer, schwund = Math.exp(-FEDER * dauer);
      tempo = (tempo - FEDER * zug) * schwund;
      stand = ende + (abstand + zug) * schwund;
      if (ruhig || (Math.abs(ende - stand) < 0.0006 && Math.abs(tempo) < 0.00001)) { stand = ende; tempo = 0; }
      zeichne();
      if (stand !== ende) bild = requestAnimationFrame(takt);
      else bild = zuletzt = 0;
    };
    const los = () => { bild ||= requestAnimationFrame(takt); };
    const miss = () => {
      hoehe = buehne.clientHeight;
      strahlbreite = strahl.clientWidth;
      karte.miss(buehne.clientWidth, hoehe, hochkant.matches);
      zeichne();
    };

    hoehe = buehne.clientHeight;
    stand = ziel();
    miss();
    const waechter = new ResizeObserver(miss);
    waechter.observe(buehne);
    window.addEventListener("scroll", los, { passive: true });
    return () => {
      cancelAnimationFrame(bild);
      waechter.disconnect();
      window.removeEventListener("scroll", los);
    };
  }, [wurzel]);

  const zu = (nr: number) => {
    const feld = wurzel.current!;
    const buehne = feld.querySelector(".kartenbuehne")!;
    rolleZu(feld, haftet(buehne) - (ruhepunkt(STATIONEN[nr]) - ANFANG) * buehne.clientHeight);
  };
  const ansEnde = () => {
    const danach = wurzel.current!.nextElementSibling;
    if (danach) rolleZu(danach);
  };
  return {
    zu,
    ansEnde,
    weiter: (richtung: 1 | -1) => {
      const nr = station.current + richtung;
      if (STATIONEN[nr]) zu(nr);
      else if (richtung > 0) ansEnde();
    },
  };
}
