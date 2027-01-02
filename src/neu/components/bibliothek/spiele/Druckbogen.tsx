import { useMemo } from "react";
import { Text } from "@/components/bibliothek/Bausteine";
import { useBildAdresse } from "@/hooks/useBibliothek";
import { useBranding } from "@/hooks/useBranding";
import { ohneBelege } from "@/lib/bibliothek";
import { BRETTSPIELE, istBrettspiel } from "@/lib/spiele";
import { bilderfolge, brettZu, loesungsbilder, stellungLesen, type Spielanleitung, type Spielbild } from "@/lib/spiele/anleitung";
import { brettVon, istFlaeche, istSchachbrett, type Brettart } from "@/lib/spiele/bretter";
import { liegtDaneben, steinlagen } from "@/lib/spiele/lage";
import { NAME, SEITEN, spielerVon, type Stein } from "@/lib/spiele/typen";
import { useBildpfad } from "../Textbild";
import { Brett, Steinbild, istHasenjagd } from "./Brett";
import { Brettgrund } from "./Brettgrund";
import { Wuerfel } from "./Wuerfel";

/** Was sich zu einem Spiel drucken lässt. */
export type Blattart = "anleitung" | "figuren" | "raetsel" | "leitung" | "brett" | "gross" | "steine";

export const BLATTNAME: Record<Blattart, string> = {
  anleitung: "Anleitung für Gäste", figuren: "So ziehen die Figuren", raetsel: "Rätsel mit Lösung", leitung: "Blatt für die Spielleitung",
  brett: "Brett auf einem Blatt", gross: "Großes Brett auf vier Blättern", steine: "Steine zum Ausschneiden",
};

/** Das Brett, das man zum Spielen braucht; eine freie Fläche druckt niemand aus. */
function spielbrettZu(spiel: Spielanleitung) {
  const brett = brettZu(spiel);
  return brett && !istFlaeche(brett) ? brett : undefined;
}

/** Der bedruckte Teil eines Blatts, in Millimetern. */
const BLATT = { schmal: 190, lang: 277 };
/** Wie stark sich eine Zeichnung vergrößern lässt, bis das Blatt voll ist. */
const vergroesserung = (breite: number, hoehe: number) => Math.min(BLATT.schmal / Math.min(breite, hoehe), BLATT.lang / Math.max(breite, hoehe));
/** Passt das Brett in wahrer Größe auf ein Blatt? Nur dann passen auch die Steine zum Ausschneiden. */
const passtAufEinBlatt = (art: Brettart) => { const { breite, hoehe } = brettVon(art); return vergroesserung(breite, hoehe) >= 1; };

/** Welche Blätter es zu einem Spiel gibt. */
export function blaetterZu(spiel: Spielanleitung): Blattart[] {
  const brett = spielbrettZu(spiel);
  return [
    "anleitung", ...(spiel.figuren?.length ? ["figuren" as const] : []), ...(spiel.aufgaben?.length ? ["raetsel" as const] : []), "leitung",
    ...(brett ? [...(passtAufEinBlatt(brett) ? ["brett" as const] : []), "gross" as const, "steine" as const] : []),
  ];
}

interface Bogenprops {
  spiel: Spielanleitung;
  blaetter: readonly Blattart[];
  /** Steht in der Fußzeile, solange niemand die Texte freigegeben hat. */
  entwurf: boolean;
  className?: string;
}

/** Die gewählten Blätter eines Spiels hintereinander, jedes Blatt genau eine Seite A4. */
export function Druckbogen({ spiel, blaetter, entwurf, className = "" }: Bogenprops) {
  const brett = spielbrettZu(spiel);
  const fuss = <Fusszeile entwurf={entwurf} />;
  const hat = (art: Blattart) => blaetter.includes(art);
  return (
    <div className={`druckbogen ${className}`}>
      {hat("anleitung") && <Anleitungsblatt spiel={spiel} fuss={fuss} />}
      {hat("figuren") && <Figurenblatt spiel={spiel} fuss={fuss} />}
      {hat("raetsel") && <Raetselblatt spiel={spiel} fuss={fuss} />}
      {hat("leitung") && <Leitungsblatt spiel={spiel} fuss={fuss} />}
      {brett && hat("brett") && <article className="blatt-a4"><Spielplan art={brett} /></article>}
      {brett && hat("gross") && [0, 1, 2, 3].map((teil) => <article key={teil} className="blatt-a4"><Spielplan art={brett} teil={teil} /></article>)}
      {brett && hat("steine") && <Steinblatt spiel={spiel} brett={brett} fuss={fuss} />}
    </div>
  );
}

const Druck = ({ text }: { text: string }) => <Text inhalt={ohneBelege(text)} lesetext />;

function Fusszeile({ entwurf }: { entwurf: boolean }) {
  const { org_name, org_claim, org_tagline, website_url } = useBranding();
  const absender = [org_name, org_claim || org_tagline, website_url?.replace(/^https?:\/\/(www\.)?|\/+$/g, "")];
  return <footer><span>{absender.filter(Boolean).join(" · ")}</span>{entwurf && <span>Entwurf, noch nicht freigegeben</span>}</footer>;
}

/** Mehr Bilder auf einem Blatt wären am Spieltisch nicht mehr zu lesen. */
const SCHRITTE_JE_BLATT = 6;

/** Die Anleitung für Gäste: ein Blatt, bei vielen Schritten Vorder- und Rückseite. */
function Anleitungsblatt({ spiel, fuss }: { spiel: Spielanleitung; fuss: React.ReactNode }) {
  const brett = brettZu(spiel);
  const folgen = useMemo(() => bilderfolge(spiel.schritte, brett), [spiel, brett]);
  const bilder = [...new Set([spiel.bild, ...spiel.schritte.map((s) => s.bild)])].filter((b): b is string => !!b);
  const nurText = !brett && !folgen.some((f) => f.some((b) => b.wurf));
  const anzahl = spiel.schritte.length;
  const vorn = !brett || anzahl <= SCHRITTE_JE_BLATT ? anzahl : Math.min(SCHRITTE_JE_BLATT, Math.ceil(anzahl / 2));
  const seiten = vorn < anzahl ? [[0, vorn], [vorn, anzahl]] : [[0, anzahl]];
  return seiten.map(([von, bis], seite) => (
    <article key={von} className="blatt-a4">
      <header>
        <h1>{spiel.name}</h1>
        {seite === 0 && <Druck text={spiel.text} />}
        {seite === 0 && spiel.angaben && <dl>{spiel.angaben.map((a) => <div key={a.name}><dt>{a.name}:</dt><dd><Druck text={a.text} /></dd></div>)}</dl>}
      </header>
      {seite === 0 && bilder.length > 0 && <div className="druckbilder">{bilder.map((b) => <Druckbild key={b} bild={b} />)}</div>}
      <ol className={`schrittbilder ${bis - von <= 4 || !brett ? "zwei" : ""} ${nurText ? "nur-text" : ""} ${!brett && !bilder.length ? "grosse-schrift" : ""}`}>
        {spiel.schritte.slice(von, bis).map((s, i) => (
          <li key={s.titel}>
            {!nurText && <Schrittbild folge={folgen[von + i]} brett={brett} regeln={spiel.regeln} boden={spiel.boden} name={s.titel} />}
            <h3><b>{von + i + 1}</b> {s.titel}</h3>
            <Druck text={s.text} />
          </li>
        ))}
      </ol>
      {bis < anzahl && <p className="weiter">Weiter auf der Rückseite</p>}
      {bis === anzahl && spiel.ziel && <p className="ziel"><b>So gewinnst du:</b> {spiel.ziel}</p>}
      {fuss}
    </article>
  ));
}

function Druckbild({ bild }: { bild: string }) {
  // Nie die Vorschau: Sie ist für Papier zu klein.
  const src = useBildAdresse(useBildpfad(bild))?.full;
  return src ? <img src={src} alt="" /> : <span data-laedt />;
}

/** Mehr Pfeile verwirren auf einem kleinen Bild nur. */
const HOECHSTENS_PFEILE = 3;

/** Ein Schritt auf einen Blick: wie es danach steht, mit Pfeilen von dort, wo die Steine herkamen. */
function Schrittbild({ folge, brett, regeln, boden, name }: { folge: Spielbild[]; brett: Brettart | undefined; name: string } & Pick<Spielanleitung, "regeln" | "boden">) {
  const ende = folge[folge.length - 1];
  const wurf = [...folge].reverse().find((b) => b.wurf)?.wurf;
  if (!brett) return <div className="schrittwurf">{wurf ? <Wuerfel augen={wurf} /> : null}</div>;
  const zeige = [...folge].reverse().find((b) => b.zeige.length)?.zeige ?? [];
  const ablage = folge.some((b) => b.steine.some(liegtDaneben));
  const wege = folge.slice(1).flatMap((b, i) => {
    const vorher = steinlagen(brett, folge[i].steine, regeln === "doblet");
    const nachher = steinlagen(brett, b.steine, regeln === "doblet");
    return b.steine.filter((s) => { const a = folge[i].steine.find((x) => x.id === s.id); return a && a.ort !== s.ort && !liegtDaneben(s) && !liegtDaneben(a); }).map((s) => [vorher.get(s.id)!, nachher.get(s.id)!]);
  });
  return <Brett art={brett} regeln={regeln} boden={boden} steine={ende.steine} zeige={zeige} ablage={ablage} pfeile={wege.length <= HOECHSTENS_PFEILE ? wege : []} beschreibung={name} />;
}

function Figurenblatt({ spiel, fuss }: { spiel: Spielanleitung; fuss: React.ReactNode }) {
  return (
    <article className="blatt-a4">
      <header><h1>So ziehen die Figuren um 1300</h1><Druck text="Die goldenen Punkte zeigen, wohin eine Figur darf. Die hellen Punkte gelten nur bei ihrem allerersten Zug." /></header>
      <ol className="schrittbilder figurenblatt">
        {(spiel.figuren ?? []).map((f) => {
          const stein: Stein = { id: "figur", farbe: "hell", art: f.art, ort: f.feld };
          return <li key={f.art}><Brett art="schach" steine={[stein]} gang={stein} beschreibung={f.art} /><h3>{f.art}</h3><Druck text={f.text} /></li>;
        })}
      </ol>
      {fuss}
    </article>
  );
}

function Raetselblatt({ spiel, fuss }: { spiel: Spielanleitung; fuss: React.ReactNode }) {
  return (
    <article className="blatt-a4">
      <header><h1>Schachrätsel aus dem Mittelalter</h1><Druck text="Stellt die Figuren auf wie im Bild. Einer greift an, einer verteidigt. Die Lösungen stehen unten: Faltet das Blatt vorher um." /></header>
      <ol className="schrittbilder zwei">
        {(spiel.aufgaben ?? []).map((a) => <li key={a.id}><Brett art="schach" steine={stellungLesen(a.stellung, "schach")} beschreibung={a.name} /><h3>{a.name}</h3><Druck text={`${a.text}${a.tipp ? ` Tipp: ${a.tipp}` : ""}`} /></li>)}
      </ol>
      <div className="loesungen">
        {(spiel.aufgaben ?? []).map((a) => <p key={a.id}><b>{a.name}:</b> {loesungsbilder(a).slice(1).map((b) => b.text).filter(Boolean).join(" ")}</p>)}
      </div>
      {fuss}
    </article>
  );
}

function Leitungsblatt({ spiel, fuss }: { spiel: Spielanleitung; fuss: React.ReactNode }) {
  return (
    <article className="blatt-a4">
      <header><h1>{spiel.name}</h1><Druck text="Für alle, die das Spiel am Stand erklären. Nicht für die Gäste gedacht." /></header>
      <div className="fuer-leitung">
        {spiel.leitung && <section><h3>So fängst du an</h3><ul>{spiel.leitung.map((l) => <li key={l}><Druck text={l} /></li>)}</ul></section>}
        {spiel.fragen && <section><h3>Was Gäste fragen</h3><dl>{spiel.fragen.map((f) => <div key={f.frage}><dt>{f.frage}</dt><dd><Druck text={f.antwort} /></dd></div>)}</dl></section>}
        {spiel.herkunft && <section><h3>Woher wir die Regeln haben</h3><dl>{spiel.herkunft.map((h) => <div key={h.name}><dt>{h.name}</dt><dd><Druck text={h.text} /></dd></div>)}</dl></section>}
        {spiel.varianten && <section><h3>Andere Fassungen</h3><dl>{spiel.varianten.map((v) => <div key={v.name}><dt>{v.name}</dt><dd><Druck text={v.text} /></dd></div>)}</dl></section>}
      </div>
      {fuss}
    </article>
  );
}

/**
 * Das leere Brett in Millimetern.
 *
 * @param teil Eines von vier Vierteln, bis zu doppelt so groß; ohne Angabe das ganze Brett.
 */
function Spielplan({ art, teil }: { art: Brettart; teil?: number }) {
  const { breite, hoehe } = brettVon(art);
  const quer = breite > hoehe;
  const viertel = teil !== undefined;
  const [b, h] = viertel ? [breite / 2, hoehe / 2] : [breite, hoehe];
  const mal = Math.min(viertel ? 2 : 1, vergroesserung(b, h));
  const [x, y] = viertel ? [(teil % 2) * b, Math.floor(teil / 2) * h] : [0, 0];
  return (
    <div className={`spielplan ${quer ? "quer" : ""}`}>
      <svg viewBox={`${x} ${y} ${b} ${h}`} style={{ "--b": `${b * mal}mm`, "--h": `${h * mal}mm` } as React.CSSProperties} role="img" aria-label="Spielbrett"><Brettgrund art={art} /></svg>
      {viertel && <span className="ausschnitt">Teil {teil + 1} von 4: {["oben links", "oben rechts", "unten links", "unten rechts"][teil]}. Am Rand abschneiden und zusammenkleben.</span>}
    </div>
  );
}

/** Steine, die beim Verlieren zur Hand sind. */
const ERSATZ = 1;

function Steinblatt({ spiel, brett, fuss }: { spiel: Spielanleitung; brett: Brettart; fuss: React.ReactNode }) {
  const regeln = istBrettspiel(spiel.regeln) ? BRETTSPIELE[spiel.regeln] : undefined;
  const steine = regeln?.anfang().steine ?? [];
  const r = brettVon(brett).stein;
  const seite = 2 * r + 2;
  return (
    <article className="blatt-a4">
      <header><h1>Steine für {spiel.name}</h1><Druck text="Klebt das Blatt auf Pappe und schneidet an den gestrichelten Linien aus. Nüsse, Knöpfe oder Bohnen in verschiedenen Farben gehen genauso." /></header>
      {(regeln ? spielerVon(regeln) : SEITEN).map((farbe) => {
        const eigene = steine.filter((s) => s.farbe === farbe);
        const ersatz = istSchachbrett(brett) || eigene.length < 2 ? [] : eigene.slice(0, ERSATZ).map((s) => ({ ...s, id: `${s.id}-ersatz` }));
        return (
          <section key={farbe}>
            <div className="steinbogen" style={{ "--d": `${seite}mm` } as React.CSSProperties} aria-label={NAME[farbe]}>
              {[...eigene, ...ersatz].map((s) => (
                <svg key={s.id} viewBox={`${-seite / 2} ${-seite / 2} ${seite} ${seite}`}>
                  <circle className="schnitt" r={seite / 2 - 0.3} />
                  <g className={`stein ${farbe}`}><Steinbild stein={s} radius={r} hase={istHasenjagd(spiel.regeln) && farbe === "hell"} /></g>
                </svg>
              ))}
            </div>
          </section>
        );
      })}
      {fuss}
    </article>
  );
}
