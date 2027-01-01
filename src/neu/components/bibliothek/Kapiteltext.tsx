import { Fragment, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { Text } from "@/components/bibliothek/Bausteine";
import { useBilder } from "@/hooks/useBibliothek";
import { useMerker } from "@/hooks/useMerker";
import { FIGUR_ANKER, absatzweise, kapitelbloecke, type Kapitelblock, type Kapiteltext as Kapitel } from "@/lib/bibliothekKapitel";
import { belegeIn, belegnummern, useKurzbeleg } from "@/neu/hooks/useKapiteltext";
import { Ankleiden, type Figurziel } from "./Ankleiden";
import { Auslage, Packliste, type Haken } from "./Auslage";
import { Textbild, useBildpfad } from "./Textbild";
import { Vergleich } from "./Vergleich";

type Nummern = ReadonlyMap<string, number>;
type Randbilder = Extract<Kapitelblock, { art: "bilder" }>["bilder"];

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
  const { figur: figurdaten, auslage, liste } = kapitel.data;
  const zeigeAmModell = figurdaten && ((stueck: string) => {
    setZiel({ stueck });
    figur.current?.scrollIntoView();
  });
  const ankerId = (anker: string) => `kapitel-${kapitel.chapter}-${anker}`;

  const ausgabe: React.ReactNode[] = [];
  let amRand: Randbilder = [];
  const setze = (i: number, element: React.ReactElement) =>
    ausgabe.push(umBlock ? <Fragment key={i}>{umBlock(bloecke[i], element)}</Fragment> : element);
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
        else if (b.weise === "frei") setze(i, <Freigestellt key={i} bilder={b.bilder} />);
        else setze(i, <Bilderreihe key={i} weise={b.weise} bilder={b.bilder} nummern={nummern} />);
        break;
      case "zeitleiste":
      case "meldungen":
        setze(i,
          <ol key={i} className={b.art}>
            {b.zeilen.map((z, n) => <li key={n}><b>{z.wann}</b><Text inhalt={z.text} lesetext nummern={nummern} /></li>)}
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
      case "liste":
        if (liste) setze(i, <Packliste key={i} liste={liste} haken={haken} zeigeAmModell={zeigeAmModell} />);
        break;
    }
  });
  return <div className="lesetext">{ausgabe}</div>;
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

/** Mehrere Bilder nebeneinander, am Rechner alle gleich hoch. */
function Bilderreihe({ weise, bilder, nummern }: { weise: string; bilder: Randbilder; nummern: Nummern }) {
  const spalten = useSpalten(bilder);
  return (
    <div className={`bilderreihe ${weise}`} style={{ "--spalten": spalten, "--anzahl": bilder.length } as React.CSSProperties}>
      {bilder.map((b) => <Textbild key={b.bild} bild={b} nummern={nummern} />)}
    </div>
  );
}

/** Spaltenbreiten im Verhältnis der Bilder; bei mehr als drei Bildern bricht die Reihe gleichmäßig um. */
function useSpalten(bilder: Randbilder): string {
  const { data: verzeichnis } = useBilder();
  const erstes = useBildpfad(bilder[0]?.bild ?? "");
  const zweites = useBildpfad(bilder[1]?.bild ?? "");
  const drittes = useBildpfad(bilder[2]?.bild ?? "");
  if (bilder.length > 3) return "repeat(auto-fit, minmax(210px, 1fr))";
  return [erstes, zweites, drittes].slice(0, bilder.length).map((pfad) => {
    const groesse = pfad ? verzeichnis?.get(pfad) : undefined;
    const form = groesse?.width && groesse.height ? groesse.width / groesse.height : 1;
    // Neben einem langen Messer behielte ein hoher Spaten sonst keinen Platz für seine Unterschrift.
    return `minmax(0, ${Math.min(2, Math.max(0.5, form)).toFixed(3)}fr)`;
  }).join(" ");
}

/** Freigestellte Figuren ohne Rahmen, die zusammen ein Bild ergeben. */
function Freigestellt({ bilder }: { bilder: Randbilder }) {
  return <div className="freigestellt">{bilder.map((b) => <Textbild key={b.bild} bild={b} nummern={new Map()} />)}</div>;
}
