import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { RotateCw } from "lucide-react";
import { Text } from "@/components/bibliothek/Bausteine";
import { useBildAdresse, useModelldatei } from "@/hooks/useBibliothek";
import { fassungenVon, zurWahl, type Angabe, type Modellblick, type Modellschau as Schau, type Modellteil, type Schaustueck, type Schauwahl } from "@/lib/bibliothekKapitel";
import type { Schauszene } from "@/lib/schauszene";
import { useNaehe } from "@/neu/hooks/useNaehe";
import { Griffe } from "./Griffe";
import { setzeSchilder } from "./schilder";

type Nummern = ReadonlyMap<string, number>;

/** So weit vor dem Fenster beginnt das erste Modell zu laden. */
const VORLAUF = 700;

const vonVorn = (stueck: Schaustueck): Schauwahl => ({ stueck, ansicht: stueck?.ansichten[0]?.name });

/** Stichworte mit ihrem Text, nebeneinander, wo Platz ist. */
export function Angaben({ angaben, nummern }: { angaben: Angabe[]; nummern: Nummern }) {
  return <dl className="angaben">{angaben.map((a) => <div key={a.name}><dt>{a.name}</dt><dd><Text inhalt={a.text} lesetext nummern={nummern} /></dd></div>)}</dl>;
}

/** Eine Reihe von Knöpfen, von denen einer gedrückt ist. */
export function Auswahl<T>({ name, eintraege, gewaehlt, waehle, className }: {
  name: string;
  eintraege: { wert: T; text: React.ReactNode }[];
  gewaehlt: T;
  waehle: (wert: T) => void;
  className: string;
}) {
  return (
    <div className={className} role="group" aria-label={name}>
      {eintraege.map((e, i) => <button key={i} type="button" aria-pressed={e.wert === gewaehlt} onClick={() => waehle(e.wert)}>{e.text}</button>)}
    </div>
  );
}

/**
 * Geräte oder Gewänder zum Aussuchen und Drehen. Das erste Modell lädt, wenn es
 * in die Nähe kommt, bis dahin steht dort ein Standbild; jedes weitere erst,
 * wenn es gewählt ist. Gewänder einer Gruppe lassen sich durchschalten, ohne dass
 * Ansicht und Länge verloren gehen; Geräte beginnen immer mit ihrer ersten Ansicht.
 *
 * @param gruppe Die Gruppe, auf die ein Verweis im Text gezeigt hat.
 */
export function Modellschau({ schau, gruppe: gezeigteGruppe, nummern }: { schau: Schau; gruppe: { id: string } | null; nummern: Nummern }) {
  const [gruppe, setGruppe] = useState(schau.gruppen[0]);
  const [wahl, setWahl] = useState(() => vonVorn(schau.gruppen[0]?.stuecke[0]));
  const [teilname, setTeilname] = useState<string | null>(null);
  const [verlangt, setVerlangt] = useState(false);
  const [steht, setSteht] = useState(false);
  const rahmen = useRef<HTMLDivElement>(null);
  const nah = useNaehe(rahmen, VORLAUF);
  const in3d = nah || verlangt;
  const mehrereGruppen = schau.gruppen.length > 1;

  const waehleStueck = useCallback((neu: Schaustueck) => {
    setWahl((vorher) => (mehrereGruppen ? vonVorn(neu) : { ...vorher, stueck: neu }));
    setTeilname(null);
  }, [mehrereGruppen]);
  const waehleGruppe = useCallback((neu: Schau["gruppen"][number]) => {
    setGruppe(neu);
    waehleStueck(neu.stuecke[0]);
  }, [waehleStueck]);
  useEffect(() => {
    const neu = schau.gruppen.find((g) => g.id === gezeigteGruppe?.id);
    if (neu) waehleGruppe(neu);
  }, [gezeigteGruppe, schau, waehleGruppe]);

  const gezeigt = gruppe && wahl.stueck ? zurWahl(gruppe.stuecke, wahl) : null;
  const stueck = gezeigt?.stueck;
  const blick = gezeigt?.ansicht;
  const teile = useMemo(() => stueck?.teile ?? [], [stueck]);
  if (!gruppe || !stueck || !blick) return null;
  const teil = teile.find((t) => t.name === teilname) ?? null;
  const reiter = (s: Schaustueck) => fassungenVon(gruppe.stuecke, s)[0];
  const stuecke = gruppe.stuecke.filter((s) => reiter(s) === s).map((s) => ({ wert: s, text: s.name }));
  const alleFassungen = fassungenVon(gruppe.stuecke, stueck);
  const ansichten = [...new Set(alleFassungen.flatMap((s) => s.ansichten.map((a) => a.name)))];
  const fassungen = alleFassungen.filter((s) => s.ansichten.some((a) => a.name === blick.name));
  const waehle = (neu: Partial<Schauwahl>) => { setVerlangt(true); setWahl((vorher) => ({ ...vorher, ...neu })); };
  const oeffneStueck = (neu: Schaustueck) => { setVerlangt(true); waehleStueck(neu); };
  // Hier stehen nur die Teile mit Maßen zur Wahl; am Modell lässt sich auch anderes treffen.
  const tippe = (knoten: string | null) => {
    const neu = teile.find((t) => knoten && t.knoten.includes(knoten));
    setTeilname((vorher) => (neu && neu.name !== vorher ? neu.name : null));
  };

  return (
    <section className="schau" aria-label={schau.titel ?? "Modelle"}>
      {schau.titel && <h3>{schau.titel}</h3>}
      <Text inhalt={schau.text} lesetext nummern={nummern} className="vorspann" />
      {mehrereGruppen && <Auswahl name="Auswahl" className="pillen" eintraege={schau.gruppen.map((g) => ({ wert: g, text: g.name }))} gewaehlt={gruppe} waehle={waehleGruppe} />}
      {!mehrereGruppen && stuecke.length > 1 && <Auswahl name="Auswahl" className="wahlband" eintraege={stuecke} gewaehlt={reiter(stueck)} waehle={oeffneStueck} />}
      <div className={`stand3d ${mehrereGruppen || teile.length ? "zu-zweit" : ""}`}>
        <div>
          <div className="buehne" ref={rahmen}>
            {!steht && <Standbild pfad={stueck === schau.gruppen[0].stuecke[0] ? schau.standbild : undefined} name={stueck.name} oeffne={verlangt ? undefined : () => setVerlangt(true)} />}
            {in3d && <Drehbar ansicht={blick} name={stueck.name} teile={teile} teil={teil} tippen={tippe} still={!verlangt} bereit={() => setSteht(true)} />}
          </div>
          {ansichten.length > 1 && (
            <Auswahl name="Ansicht" className="pillen ansichten" eintraege={ansichten.map((name) => ({ wert: name, text: name }))} gewaehlt={blick.name} waehle={(ansicht) => waehle({ ansicht })} />
          )}
          {fassungen.length > 1 && (
            <Auswahl name={gruppe.fassungen ?? "Fassung"} className="pillen fassungen" eintraege={fassungen.map((s) => ({ wert: s.fassung, text: s.fassung }))} gewaehlt={stueck.fassung} waehle={(fassung) => waehle({ fassung })} />
          )}
        </div>
        {mehrereGruppen
          ? <Auswahl name={gruppe.name} className="geraete" eintraege={stuecke} gewaehlt={reiter(stueck)} waehle={oeffneStueck} />
          : teile.length > 0 && <div><Text inhalt={stueck.text} lesetext nummern={nummern} /><Teileliste teile={teile} gewaehlt={teil} waehle={(t) => { setVerlangt(true); setTeilname(t === teil ? null : t.name); }} /></div>}
      </div>
      <div className="unterschrift" aria-live="polite">
        {mehrereGruppen && <h4>{stueck.name}</h4>}
        {(mehrereGruppen || !teile.length) && <Text inhalt={stueck.text} lesetext nummern={nummern} />}
        <Text inhalt={blick.text} lesetext nummern={nummern} />
        {stueck.angaben && <Angaben angaben={stueck.angaben} nummern={nummern} />}
        {stueck.tafel && <Link className="bildquelle" to={`/intern/bibliothek/tafel/${stueck.tafel}`}>Zeichnung und Quellen</Link>}
      </div>
    </section>
  );
}

/** Die Teile eines Gewands mit Maßen; Antippen zeigt, wo das Teil sitzt. */
function Teileliste({ teile, gewaehlt, waehle }: { teile: Modellteil[]; gewaehlt: Modellteil | null; waehle: (teil: Modellteil) => void }) {
  return (
    <ul className="teile">
      {teile.map((t) => (
        <li key={t.name}>
          <button type="button" aria-pressed={t === gewaehlt} onClick={() => waehle(t)}>
            {t.anzahl && <span>{t.anzahl} ×</span>}<b>{t.name}</b>{t.mass && <span>{t.mass}</span>}{t.herkunft && <small>{t.herkunft}</small>}
          </button>
        </li>
      ))}
    </ul>
  );
}

/** Was zu sehen ist, bis das Modell steht; ohne `oeffne` ist es schon unterwegs. */
function Standbild({ pfad, name, oeffne }: { pfad: string | undefined; name: string; oeffne: (() => void) | undefined }) {
  const adresse = useBildAdresse(pfad ?? null);
  const src = adresse?.full ?? adresse?.preview;
  return (
    <>
      {src && <img src={src} alt={name} loading="lazy" />}
      {oeffne && <button type="button" className="oeffnen" aria-label={`${name} in 3D öffnen`} onClick={oeffne}><RotateCw aria-hidden strokeWidth={1.7} /><span>In 3D drehen</span></button>}
    </>
  );
}

function Drehbar({ ansicht, name, teile, teil, tippen, still, bereit }: {
  ansicht: Modellblick;
  name: string;
  teile: Modellteil[];
  teil: Modellteil | null;
  tippen: (knoten: string | null) => void;
  /** Es lädt von selbst, niemand wartet darauf; dann steht auch keine Meldung da. */
  still: boolean;
  bereit: () => void;
}) {
  const { data: datei, isError } = useModelldatei(ansicht.modell);
  const flaeche = useRef<HTMLDivElement>(null);
  const schildflaeche = useRef<HTMLDivElement>(null);
  const [szene, setSzene] = useState<Schauszene | null>(null);
  const [steht, setSteht] = useState<Modellblick | null>(null);
  /** Seine Schilder bleiben stehen und blenden mit, solange dasselbe Modell nur die Gestalt wechselt. */
  const [beschriftet, setBeschriftet] = useState<Modellblick | null>(null);
  const [gescheitert, setGescheitert] = useState(false);
  // Die Szene lebt länger als ein Zeichnen von React und ruft immer die letzte Fassung.
  const aktuell = useRef({ tippen, bereit });
  aktuell.current = { tippen, bereit };

  const beschrifte = useCallback((s: Schauszene | null) => {
    const schilder = [...(schildflaeche.current?.querySelectorAll<HTMLElement>("[data-knoten]") ?? [])];
    if (!s || !schilder.length || !schildflaeche.current) return;
    const deckung = s.schilderdeckung();
    Object.assign(schildflaeche.current.style, { opacity: deckung, visibility: deckung ? "" : "hidden" });
    setzeSchilder(flaeche.current?.clientWidth ?? 0, schilder.flatMap((schild) => {
      const stelle = s.stellen(schild.dataset.knoten ?? "")[Number(schild.dataset.nr)];
      return stelle ? [{ schild, stelle }] : [];
    }));
  }, []);

  useEffect(() => {
    const rahmen = flaeche.current;
    if (!rahmen) return;
    let weg = false;
    let offen: Schauszene | null = null;
    import("@/lib/schauszene")
      .then(({ richteSchauEin }) => {
        if (weg) return;
        offen = richteSchauEin(rahmen, { tippen: (knoten) => aktuell.current.tippen(knoten), nachBild: () => beschrifte(offen) });
        setSzene(offen);
      })
      .catch(() => { if (!weg) setGescheitert(true); });
    return () => {
      weg = true;
      offen?.schliessen();
      setSzene(null);
    };
  }, [beschrifte]);

  useEffect(() => {
    if (!szene || !datei) return;
    let weg = false;
    szene.zeige(ansicht, datei)
      .then(() => {
        if (weg) return;
        setSteht(ansicht);
        setBeschriftet((vorher) => (ansicht.schilder ? ansicht : vorher?.modell === ansicht.modell ? vorher : null));
        aktuell.current.bereit();
      })
      .catch(() => { if (!weg) setGescheitert(true); });
    return () => { weg = true; };
  }, [szene, datei, ansicht]);
  useEffect(() => { szene?.hebeHervor(teil?.knoten ?? [], teile.flatMap((t) => t.knoten)); }, [szene, teil, teile, steht]);

  const schilder = szene && beschriftet?.modell === ansicht.modell
    ? teile.flatMap((t) => t.knoten.flatMap((knoten) => szene.stellen(knoten).map((_, nr) => ({ knoten, nr, teil: t }))))
    : [];
  useEffect(() => { beschrifte(szene); });

  return (
    <>
      <div ref={flaeche} className="leinwand" role="img" aria-label={`Drehbares Modell: ${name}, ${ansicht.name}`} />
      <div ref={schildflaeche} className="stueckschilder">
        {schilder.map((s) => <button key={`${s.knoten}-${s.nr}`} type="button" data-knoten={s.knoten} data-nr={s.nr} onClick={() => tippen(s.knoten)}>{s.teil.schild ?? (s.teil.knoten.length > 1 ? s.knoten : s.teil.name)}</button>)}
      </div>
      {!still && (steht !== ansicht || gescheitert || isError) && (
        <p className="laedt" role="status">{isError || gescheitert ? "Dieses Modell lässt sich auf deinem Gerät gerade nicht zeigen." : "Das Modell wird geladen …"}</p>
      )}
      {szene && steht && !steht.vorn && <Griffe szene={szene} />}
    </>
  );
}
