import { Fragment, useMemo, useRef, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { Text } from "@/components/bibliothek/Bausteine";
import { useBilder } from "@/hooks/useBibliothek";
import { useMerker } from "@/hooks/useMerker";
import { BLAETTER_ANKER, FIGUR_ANKER, FREIER_PLATZ, MODELLE_ANKER, UEBUNGEN_ANKER, absatzweise, kapitelbloecke, type Kapitelblock, type Kapiteltext as Kapitel, type Linienbild, type Modellschau as Schau } from "@/lib/bibliothekKapitel";
import { gleitend } from "@/neu/hooks/useNaehe";
import { belegeIn, belegnummern, useKurzbeleg } from "@/neu/hooks/useKapiteltext";
import { Ankleiden, type Figurziel } from "./Ankleiden";
import { Auslage, Packliste, type Haken } from "./Auslage";
import { Modellschau } from "./Modellschau";
import { Spielbuch } from "./spiele/Spielbuch";
import { Stellenbild } from "./Stellenbild";
import { Handybilder, Textbild, useBildpfad } from "./Textbild";
import { Uebungsbuch } from "./Uebungsbuch";
import { Wendebild } from "./Wendebild";
import { Vergleich } from "./Vergleich";
import { Zeichenblaetter } from "./Zeichenblaetter";

type Nummern = ReadonlyMap<string, number>;
type Randbilder = Extract<Kapitelblock, { art: "bilder" }>["bilder"];

/** Die Gruppe von Modellen, auf die die Adresse zeigt; jeder neue Sprung gibt ein neues Objekt. */
function useVerlangteGruppe(anker: string) {
  const { hash, key } = useLocation();
  return useMemo(() => {
    const ziel = decodeURIComponent(hash.slice(1));
    return ziel.startsWith(`${anker}-`) ? { id: ziel.slice(anker.length + 1), sprung: key } : null;
  }, [hash, key, anker]);
}

/** Nur die genannten Gruppen einer Modellschau; ohne Namen alle. */
const auswahlAus = (schau: Schau, namen: string[]): Schau => {
  if (!namen.length) return schau;
  const gruppen = schau.gruppen.filter((g) => namen.includes(g.id));
  return { gruppen, standbild: gruppen[0]?.standbild };
};

/** Die abgehakten Zeilen der Liste eines Bandes, gemerkt auf diesem Gerät. */
function useHaken(band: string): Haken {
  const [wert, setze] = useMerker(`bibliothek-habe-${band}`);
  const namen = useMemo(() => new Set((wert ?? "").split("\n").filter(Boolean)), [wert]);
  return {
    hat: (name) => namen.has(name),
    setze: (name, an) => {
      const neu = new Set(namen);
      if (an) neu.add(name);
      else neu.delete(name);
      setze([...neu].join("\n") || null);
    },
    vergiss: () => setze(null),
  };
}

/** Ab hier treten die Striche einer Anzahl zurück, damit die kleinen Zahlen daneben noch auffallen. */
const VIELE = 20;

const OHNE_HANDYBILDER: Record<string, string> = {};

/** Diese Bilder stehen neben der Überschrift und dem Text unmittelbar über ihnen. */
const MIT_TEXT: readonly string[] = ["karte", "stueck", "schnitt"];

/** Neben einem Bild stehen die Listen, die ihm folgen, mit ihren kleinen Überschriften. */
const gehoertDaneben = (b: Kapitelblock | undefined, danach: Kapitelblock | undefined) =>
  b?.art === "zeitleiste" || (b?.art === "text" && /^####[^\n]*$/.test(b.text.trim()) && danach?.art === "zeitleiste");

/**
 * Ein ausgearbeitetes Kapitel: Lesetext mit seinen Quellen am Rand, dazwischen
 * Bilder, Zeitleisten und, wo es sie gibt, die Figur zum Ankleiden und die
 * Auslage.
 *
 * @param umBlock Legt etwas um jeden Absatz und jeden Block außer den Überschriften, etwa die Anmerkungen beim Prüfen.
 */
export function Kapiteltext({ kapitel, umBlock }: { kapitel: Kapitel; umBlock?: (block: Kapitelblock, inhalt: React.ReactElement) => React.ReactNode }) {
  const einzeln = !!umBlock;
  const bloecke = useMemo(() => {
    const alle = kapitelbloecke(kapitel.body);
    return einzeln ? absatzweise(alle) : alle;
  }, [kapitel.body, einzeln]);
  const nummern = useMemo(() => belegnummern(bloecke, kapitel.data), [bloecke, kapitel.data]);
  const haken = useHaken(kapitel.presentation_id);
  const [ziel, setZiel] = useState<Figurziel | null>(null);
  const figur = useRef<HTMLDivElement>(null);
  const { figur: figurdaten, auslage, liste, modelle, blaetter, spiele, uebungen, linien, handybilder = OHNE_HANDYBILDER } = kapitel.data;
  const zeigeAmModell = figurdaten && ((stueck: string) => {
    setZiel({ stueck });
    figur.current?.scrollIntoView({ behavior: gleitend() });
  });
  const ankerId = (anker: string) => `kapitel-${kapitel.chapter}-${anker}`;

  const modellgruppe = useVerlangteGruppe(ankerId(MODELLE_ANKER));
  const uebungsgruppe = useVerlangteGruppe(ankerId(UEBUNGEN_ANKER));

  const erstesModell = bloecke.findIndex((b) => b.art === "modelle");
  const schauen = useMemo(() => bloecke.map((b) => (b.art === "modelle" && modelle ? auswahlAus(modelle, b.gruppen) : null)), [bloecke, modelle]);

  const ausgabe: React.ReactNode[] = [];
  let amRand: Randbilder = [];
  const setze = (i: number, element: React.ReactElement) =>
    ausgabe.push(umBlock ? <Fragment key={i}>{umBlock(bloecke[i], element)}</Fragment> : element);
  let neben: { ab: number; karte: React.ReactNode } | null = null;
  /** Nimmt die Absätze unmittelbar über einem Block und ihre Überschrift aus der Ausgabe, damit sie neben ihm stehen können. */
  const nimmTextDarueber = (i: number) => {
    let ab = i;
    while (bloecke[ab - 1]?.art === "text") ab--;
    if (bloecke[ab - 1]?.art === "ueberschrift") ab--;
    return ausgabe.splice(ausgabe.length - (i - ab));
  };
  bloecke.forEach((b, i) => {
    switch (b.art) {
      case "ueberschrift":
        ausgabe.push(<h3 key={i} id={ankerId(b.anker)}>{b.text}</h3>);
        break;
      case "text":
        setze(i, <Absatz key={i} text={b.text} nummern={nummern} bilder={amRand} />);
        amRand = [];
        break;
      case "bilder":
        if (b.weise === "rand") amRand = [...amRand, ...b.bilder];
        else if (MIT_TEXT.includes(b.weise)) {
          const text = nimmTextDarueber(i);
          setze(i, <div key={i} className={`landkarte ${b.weise}`}><div>{text}</div>{b.bilder.map((x) => <Textbild key={x.bild} bild={x} nummern={nummern} linien={linien?.find((l) => l.bild === x.bild)} />)}</div>);
        } else if (b.weise === "neben") {
          neben = { ab: ausgabe.length, karte: b.bilder.map((x) => <Textbild key={x.bild} bild={x} nummern={nummern} linien={linien?.find((l) => l.bild === x.bild)} />) };
        } else if (b.weise === "erkennen") {
          const titel = bloecke[i - 1]?.art === "ueberschrift" ? ausgabe.pop() : null;
          setze(i, <div key={i} className="bilderreihe erkennen">{titel}{b.bilder.map((x) => <Textbild key={x.bild} bild={x} nummern={nummern} />)}</div>);
        } else if (b.weise === "frei") setze(i, <Freigestellt key={i} bilder={b.bilder} text={nimmTextDarueber(i)} />);
        else setze(i, <Bilderreihe key={i} weise={b.zeilen ? `${b.weise} zeilen` : b.weise} bilder={b.bilder} nummern={nummern} linien={linien} />);
        break;
      case "meldungen":
        setze(i,
          <section key={i} className="meldungen">
            {bloecke[i - 1]?.art === "ueberschrift" && ausgabe.pop()}
            <ol>{b.zeilen.map((z, n) => <li key={n}><b>{z.wann}</b><Text inhalt={z.text} lesetext nummern={nummern} /></li>)}</ol>
          </section>,
        );
        break;
      case "zeitleiste":
        setze(i,
          <ol key={i} className="zeitleiste">
            {b.zeilen.map((z, n) => <li key={n} className={z.wann.startsWith("**") ? "hervor" : undefined}><b>{z.wann.replace(/\*\*/g, "")}</b><Text inhalt={z.text} lesetext nummern={nummern} /></li>)}
          </ol>,
        );
        break;
      case "vergleich":
        setze(i, <Vergleich key={i} titel={bloecke[i - 1]?.art === "ueberschrift" ? ausgabe.pop() : undefined} seiten={b.seiten} nummern={nummern} />);
        break;
      case "figur":
        if (figurdaten) setze(i, <div key={i} id={ankerId(FIGUR_ANKER)} ref={figur}><Ankleiden figur={figurdaten} ziel={ziel} nummern={nummern} /></div>);
        break;
      case "auslage":
        if (auslage) setze(i, <Auslage key={i} auslage={auslage} liste={liste ?? []} haken={haken} nummern={nummern} zeigeAmModell={zeigeAmModell} />);
        break;
      case "modelle": {
        const schau = schauen[i];
        if (schau) {
          setze(i,
            <div key={i} id={i === erstesModell ? ankerId(MODELLE_ANKER) : undefined} className="ziele">
              {schau.gruppen.map((g) => <span key={g.id} id={`${ankerId(MODELLE_ANKER)}-${g.id}`} />)}
              <Modellschau schau={schau} gruppe={modellgruppe} nummern={nummern} />
            </div>,
          );
        }
        break;
      }
      case "blaetter":
        if (blaetter) setze(i, <div key={i} id={ankerId(BLAETTER_ANKER)}><Zeichenblaetter buch={blaetter} nummern={nummern} /></div>);
        break;
      case "uebungen":
        if (uebungen) {
          setze(i,
            <div key={i} id={ankerId(UEBUNGEN_ANKER)} className="ziele">
              {uebungen.gruppen.map((g) => <span key={g.id} id={`${ankerId(UEBUNGEN_ANKER)}-${g.id}`} />)}
              <Uebungsbuch buch={uebungen} gruppe={uebungsgruppe} nummern={nummern} />
            </div>,
          );
        }
        break;
      case "spiel": {
        const gezeigt = (spiele ?? []).filter((s) => b.spiele.includes(s.id));
        if (gezeigt.length) setze(i, <Spielbuch key={i} spiele={gezeigt} kapitel={kapitel.id} nummern={nummern} />);
        break;
      }
      case "stellen":
        setze(i, <Stellenbild key={i} block={b} nummern={nummern} />);
        break;
      case "stufen":
        setze(i,
          <ol key={i} className="stufen">
            {b.stufen.map((stufe, n) => (
              <li key={n} style={{ "--anzahl": stufe.length } as React.CSSProperties}>
                <ul>{stufe.map((s) => <li key={s.name} className={s.hervor ? "hervor" : s.name === FREIER_PLATZ ? "leer" : undefined} aria-hidden={s.name === FREIER_PLATZ || undefined}><b>{s.name}</b>{s.text && <small>{s.text}</small>}</li>)}</ul>
              </li>
            ))}
          </ol>,
        );
        break;
      case "anzahl":
        setze(i,
          <dl key={i} className="anzahl">
            {b.zeilen.map((z) => <div key={z.name} className={z.zahl > VIELE ? "viele" : undefined}><dt>{z.name}</dt><dd><b>{z.zahl}</b><span aria-hidden>{Array.from({ length: z.zahl }, (_, n) => <i key={n} />)}</span></dd></div>)}
          </dl>,
        );
        break;
      case "hinweis":
        setze(i, <Text key={i} inhalt={b.text} lesetext nummern={nummern} className="hinweis" />);
        break;
      case "spalten":
        setze(i, <div key={i} className="spalten" data-anzahl={b.spalten.length}>{b.spalten.map((s, n) => <Text key={n} inhalt={s} lesetext nummern={nummern} />)}</div>);
        break;
      case "kette":
        setze(i, <Kette key={i} glieder={b.glieder} />);
        break;
      case "liste":
        if (liste) setze(i, <Packliste key={i} liste={liste} haken={haken} zeigeAmModell={zeigeAmModell} />);
        break;
    }
    if (neben && !gehoertDaneben(bloecke[i + 1], bloecke[i + 2])) {
      ausgabe.push(<div key={`neben-${i}`} className="daneben">{neben.karte}<div>{ausgabe.splice(neben.ab)}</div></div>);
      neben = null;
    }
  });
  return <Handybilder.Provider value={handybilder}><div className="lesetext">{ausgabe}</div></Handybilder.Provider>;
}

/** Ein Stück Text; daneben stehen, wo Platz ist, sein Bild und seine Quellen. */
function Absatz({ text, nummern, bilder }: { text: string; nummern: Nummern; bilder: Randbilder }) {
  const kurzbeleg = useKurzbeleg();
  const belege = belegeIn(text).flatMap((id) => {
    const kurz = kurzbeleg(id);
    return kurz ? [{ id, kurz }] : [];
  });
  return (
    <div className={`absatz ${bilder.length ? "mit-bild" : ""}`}>
      <Text inhalt={text} lesetext nummern={nummern} />
      {(belege.length > 0 || bilder.length > 0) && (
        <aside>
          {bilder.map((b) => <Textbild key={b.bild} bild={b} nummern={nummern} />)}
          {belege.length > 0 && (
            <ul aria-label="Quellen zu diesem Absatz">
              {belege.map(({ id, kurz }) => (
                <li key={id}><b>{nummern.get(id)}</b> <Link to={`/intern/bibliothek/${/-T\d+$/.test(id) ? "tafel" : "karte"}/${id}`}>{kurz}</Link></li>
              ))}
            </ul>
          )}
        </aside>
      )}
    </div>
  );
}

/** Glieder vom Großen ins Kleine; der Keil darunter zeigt, welcher Teil im nächsten Glied steht. */
function Kette({ glieder }: { glieder: Extract<Kapitelblock, { art: "kette" }>["glieder"] }) {
  return (
    <ol className="kette">
      {glieder.map((g) => {
        if (!g.teile.length) return <li key={g.name} className="am-ziel"><b>{g.name}</b><span>{g.text}</span></li>;
        const stelle = g.teile.findIndex((t) => t.hervor);
        const summe = (teile: typeof g.teile) => teile.reduce((s, t) => s + t.breite, 0);
        const anteil = (bis: number) => `${(summe(g.teile.slice(0, bis)) / summe(g.teile)) * 100}%`;
        return (
          <li key={g.name}>
            <p><b>{g.name}</b> {g.text}</p>
            <div className="teile" style={{ gridTemplateColumns: g.teile.map((t) => `minmax(0,${t.breite}fr)`).join(" ") }}>
              {g.teile.map((t, n) => <span key={n} className={t.hervor ? "hervor" : undefined}>{t.name}</span>)}
            </div>
            <div className="keil" style={{ "--l": anteil(stelle), "--r": anteil(stelle + 1) } as React.CSSProperties} aria-hidden />
          </li>
        );
      })}
    </ol>
  );
}

/** Aus „**Name** eins / zwei“ wird der Name mit einer Liste seiner Merkmale. */
const alsMerkmale = (text: string) => {
  const [, name, merkmale] = text.match(/^(\*\*[^*]+\*\*)\s*(.+)$/s) ?? [];
  return name ? `${name}\n\n${merkmale.split(/\s+\/\s+/).map((m) => `- ${m}`).join("\n")}` : text;
};

/** Mehrere Bilder nebeneinander, am Rechner alle gleich hoch. */
function Bilderreihe({ weise, bilder, nummern, linien }: { weise: string; bilder: Randbilder; nummern: Nummern; linien?: Linienbild[] }) {
  const spalten = useSpalten(bilder);
  return (
    <div className={`bilderreihe ${weise}`} style={{ "--spalten": spalten, "--anzahl": bilder.length } as React.CSSProperties}>
      {bilder.map((b) => (b.rueckseite
        ? <Wendebild key={b.bild} bild={b} nummern={nummern} />
        : <Textbild key={b.bild} bild={weise.startsWith("figuren") ? { ...b, text: alsMerkmale(b.text) } : b} nummern={nummern} linien={linien?.find((l) => l.bild === b.bild)} />))}
    </div>
  );
}

/** Spaltenbreiten im Verhältnis der Bilder; bei mehr als drei Bildern bricht die Reihe gleichmäßig um. */
function useSpalten(bilder: Randbilder): string {
  const { data: verzeichnis } = useBilder();
  const erstes = useBildpfad(bilder[0]?.bild ?? "");
  const zweites = useBildpfad(bilder[1]?.bild ?? "");
  const drittes = useBildpfad(bilder[2]?.bild ?? "");
  if (bilder.length > 3) return `repeat(auto-fit, minmax(${bilder.length === 5 ? 190 : 210}px, 1fr))`;
  return [erstes, zweites, drittes].slice(0, bilder.length).map((pfad) => {
    const groesse = pfad ? verzeichnis?.get(pfad) : undefined;
    const form = groesse?.width && groesse.height ? groesse.width / groesse.height : 1;
    // Neben einem langen Messer behielte ein hoher Spaten sonst keinen Platz für seine Unterschrift.
    return `minmax(0, ${Math.min(2, Math.max(0.5, form)).toFixed(3)}fr)`;
  }).join(" ");
}

/** Freigestellte Figuren ohne Rahmen, die zusammen ein Bild ergeben, daneben ihr Text. */
function Freigestellt({ bilder, text }: { bilder: Randbilder; text: React.ReactNode[] }) {
  return <div className="freigestellt">{text.length > 0 && <div>{text}</div>}{bilder.map((b) => <Textbild key={b.bild} bild={b} nummern={new Map()} />)}</div>;
}
