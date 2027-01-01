import { useCallback, useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { ChevronLeft, ChevronRight, Pause, Play, RotateCcw } from "lucide-react";
import { Text } from "@/components/bibliothek/Bausteine";
import { useBildAdresse, useModelldatei } from "@/hooks/useBibliothek";
import type { Ablaufszene, Blickrichtung } from "@/lib/ablaufszene";
import { lageInWorten, standBei, type Uebung, type Uebungsbuch as Buch, type Uebungsstand } from "@/lib/uebungen";
import { useNaehe } from "@/neu/hooks/useNaehe";
import { Griffe } from "./Griffe";
import { Angaben, Auswahl } from "./Modellschau";

type Nummern = ReadonlyMap<string, number>;

const VORLAUF = 500;
const TEMPI = [{ wert: 1, text: "Normal" }, { wert: 0.5, text: "Langsam" }, { wert: 0.25, text: "Ganz langsam" }];
const BLICKE: { wert: Blickrichtung; text: string }[] = [
  { wert: "schraeg", text: "Schräg" }, { wert: "vorn", text: "Vorn" }, { wert: "links", text: "Links" },
  { wert: "rechts", text: "Rechts" }, { wert: "hinten", text: "Hinten" }, { wert: "oben", text: "Oben" },
];
/** So kurz vor dem nächsten Kommando hält ein einzeln gezeigtes an; genau auf der Grenze gälte schon das nächste. */
const DAVOR = 0.03;

/**
 * Übungen zum Aussuchen: Eine Figur oder eine Gruppe macht sie in 3D vor, auf
 * Wunsch Kommando für Kommando oder langsam.
 *
 * @param gruppe Die Gruppe, auf die ein Verweis im Text gezeigt hat.
 */
export function Uebungsbuch({ buch, gruppe: gezeigteGruppe, nummern }: { buch: Buch; gruppe: { id: string } | null; nummern: Nummern }) {
  const [gruppe, setGruppe] = useState(buch.gruppen[0]);
  const [uebung, setUebung] = useState(buch.gruppen[0]?.uebungen[0]);
  const [verlangt, setVerlangt] = useState(false);

  const waehleGruppe = useCallback((neu: Buch["gruppen"][number]) => {
    setGruppe(neu);
    setUebung(neu.uebungen[0]);
  }, []);
  useEffect(() => {
    const neu = buch.gruppen.find((g) => g.id === gezeigteGruppe?.id);
    if (neu) waehleGruppe(neu);
  }, [gezeigteGruppe, buch, waehleGruppe]);
  if (!gruppe || !uebung) return null;

  return (
    <section className="schau uebungsbuch" aria-label={buch.titel ?? "Übungen"}>
      {buch.titel && <h3>{buch.titel}</h3>}
      <Text inhalt={buch.text} lesetext nummern={nummern} className="vorspann" />
      {buch.gruppen.length > 1 && <Auswahl name="Gruppe" className="pillen" eintraege={buch.gruppen.map((g) => ({ wert: g, text: g.name }))} gewaehlt={gruppe} waehle={(g) => { setVerlangt(true); waehleGruppe(g); }} />}
      <Auswahl name={gruppe.name} className="wahlband" eintraege={gruppe.uebungen.map((u) => ({ wert: u, text: u.name }))} gewaehlt={uebung} waehle={(u) => { setVerlangt(true); setUebung(u); }} />
      <Vormachen buch={buch} uebung={uebung} standbild={uebung === buch.gruppen[0].uebungen[0] ? buch.standbild : undefined} verlangt={verlangt} verlange={() => setVerlangt(true)} nummern={nummern} />
      {gruppe.text && <Text inhalt={gruppe.text} lesetext nummern={nummern} className="vorspann" />}
      {buch.hinweise && <div className="spielmehr"><details><summary>Was belegt ist und was wir angenommen haben</summary><Angaben angaben={buch.hinweise} nummern={nummern} /></details></div>}
    </section>
  );
}

const OHNE_KOMMANDO = "Ohne Kommando";
const ANFANG: Uebungsstand = { schritt: -1, bewegung: -1, lage: "anfang" };

/** Die Bühne mit ihrer Bedienung und daneben die Kommandos. */
function Vormachen({ buch, uebung, standbild, verlangt, verlange, nummern }: {
  buch: Buch;
  uebung: Uebung;
  standbild: string | undefined;
  /** Jemand hat etwas angetippt; dann geht es nach dem Laden von selbst los. */
  verlangt: boolean;
  verlange: () => void;
  nummern: Nummern;
}) {
  const rahmen = useRef<HTMLDivElement>(null);
  const regler = useRef<HTMLInputElement>(null);
  const nah = useNaehe(rahmen, VORLAUF);
  const bild = useBildAdresse(standbild ?? null);
  const [szene, setSzene] = useState<Ablaufszene | null>(null);
  const [steht, setSteht] = useState<Uebung | null>(null);
  const [gemeldet, setGemeldet] = useState({ uebung, stand: ANFANG });
  const [laeuft, setLaeuft] = useState(false);
  const [amEnde, setAmEnde] = useState(false);
  const [tempo, setTempo] = useState(1);
  const [blick, setBlick] = useState<Blickrichtung | null>("schraeg");
  const bereit = steht === uebung && szene ? szene : null;
  // Beim Wechsel gilt der Stand noch der alten Übung, und die hatte vielleicht mehr Kommandos.
  const stand = gemeldet.uebung === uebung ? gemeldet.stand : ANFANG;

  // Die Szene meldet jedes Bild. Neu gezeichnet wird die Seite nur, wenn sich am Text etwas ändert.
  const beiZeit = useRef<(zeit: number, spielt: boolean) => void>(() => {});
  beiZeit.current = (zeit, spielt) => {
    if (!bereit) return;
    if (regler.current) regler.current.value = String(zeit);
    const neu = standBei(uebung, zeit);
    setGemeldet((alt) => (alt.uebung === uebung && alt.stand.schritt === neu.schritt && alt.stand.bewegung === neu.bewegung && alt.stand.lage === neu.lage ? alt : { uebung, stand: neu }));
    setLaeuft(spielt);
    setAmEnde(!spielt && zeit >= bereit.dauer() - DAVOR * 2);
  };

  const zeigeSchritt = (nr: number, bewegung?: number) => {
    const schritt = uebung.schritte[nr];
    if (!bereit || !schritt) return;
    const { von, bis } = schritt.bewegungen?.[bewegung ?? -1] ?? { von: schritt.von, bis: schritt.bis - DAVOR };
    bereit.springe(von);
    bereit.spiele(bis);
  };
  const abspielen = () => {
    if (!bereit) return verlange();
    if (laeuft) return bereit.halte();
    if (amEnde) bereit.springe(0);
    bereit.spiele(bereit.dauer());
  };

  const nr = Math.max(0, stand.schritt);
  const schritt = uebung.schritte[nr];
  const src = bild?.full ?? bild?.preview;
  return (
    <>
      <div className="vormachen">
        <div>
          <div className="buehne" ref={rahmen}>
            {!steht && src && <img src={src} alt={uebung.name} loading="lazy" />}
            {(nah || verlangt) && (
              <Buehne uebung={uebung} still={!verlangt} beiZeit={beiZeit} setzeSzene={setSzene} steht={(s) => {
                setSteht(uebung);
                setBlick((b) => b ?? "schraeg");
                s.tempo(tempo);
                if (verlangt) s.spiele(s.dauer());
              }} />
            )}
            {stand.schritt >= 0 && bereit && schritt.kommando && <p className={`zuruf ${stand.lage === "ruf" ? "laut" : ""}`} aria-hidden>{schritt.kommando}</p>}
            {bereit && <Griffe szene={{ ...bereit, drehe: (um) => { setBlick(null); bereit.drehe(um); } }} />}
          </div>
          <div className="steuerung">
            <button type="button" className="knopf" onClick={abspielen} disabled={verlangt && !bereit}>
              {laeuft ? <><Pause aria-hidden /> Anhalten</> : amEnde ? <><RotateCcw aria-hidden /> Noch einmal</> : <><Play aria-hidden /> Abspielen</>}
            </button>
            <input ref={regler} type="range" aria-label="Stelle in der Übung" min={0} max={uebung.schritte[uebung.schritte.length - 1].bis} step={0.02} defaultValue={0} disabled={!bereit} onChange={(e) => bereit?.springe(Number(e.target.value))} />
          </div>
          <p className="lage">{lageInWorten(buch, uebung, stand)}</p>
          <div className="regieplatz">
            <Auswahl name="Tempo" className="pillen" eintraege={TEMPI} gewaehlt={tempo} waehle={(t) => { setTempo(t); szene?.tempo(t); }} />
            <Auswahl name="Blick" className="pillen" eintraege={BLICKE} gewaehlt={blick} waehle={(b) => { if (b) { setBlick(b); szene?.blicke(b); } }} />
          </div>
        </div>
        <div className="kommando">
          <p className="wieweit">Kommando {nr + 1} von {uebung.schritte.length}</p>
          <h4>{schritt.kommando || OHNE_KOMMANDO}</h4>
          {schritt.franzoesisch && <p className="franzoesisch" lang="fr">{schritt.franzoesisch}</p>}
          <Text inhalt={schritt.text} lesetext nummern={nummern} />
          {schritt.teile && (
            <ol className="bewegungen">
              {schritt.teile.map((teil, i) => <li key={i}><button type="button" aria-current={i === stand.bewegung ? "step" : undefined} disabled={!bereit} onClick={() => zeigeSchritt(nr, i)}>{teil}</button></li>)}
            </ol>
          )}
          <div className="blaettern-schritte">
            <button type="button" className="knopf still" disabled={!bereit || nr === 0} onClick={() => zeigeSchritt(nr - 1)}><ChevronLeft aria-hidden /> Zurück</button>
            <button type="button" className="knopf" disabled={!bereit || nr === uebung.schritte.length - 1} onClick={() => zeigeSchritt(nr + 1)}>Weiter <ChevronRight aria-hidden /></button>
          </div>
          {uebung.schritte.length > 1 && (
            <ol className="schrittpunkte" aria-label="Alle Kommandos">
              {uebung.schritte.map((s, i) => <li key={i}><button type="button" aria-current={i === nr ? "step" : undefined} disabled={!bereit} onClick={() => zeigeSchritt(i)}><i>{i + 1}</i><span>{s.kommando || OHNE_KOMMANDO}</span></button></li>)}
            </ol>
          )}
        </div>
      </div>
      <div className="unterschrift">
        <Text inhalt={uebung.text} lesetext nummern={nummern} />
        {uebung.luecke && <p>{uebung.luecke}</p>}
        {uebung.quelle && <p className="woher">{uebung.quelle}</p>}
        {uebung.tafel && <Link className="bildquelle" to={`/intern/bibliothek/tafel/${uebung.tafel}`}>Zeichnung und Quellen</Link>}
      </div>
    </>
  );
}

function Buehne({ uebung, still, beiZeit, setzeSzene, steht }: {
  uebung: Uebung;
  /** Es lädt von selbst, niemand wartet darauf; dann steht auch keine Meldung da. */
  still: boolean;
  beiZeit: React.MutableRefObject<(zeit: number, spielt: boolean) => void>;
  setzeSzene: (szene: Ablaufszene | null) => void;
  steht: (szene: Ablaufszene) => void;
}) {
  const { data: datei, isError } = useModelldatei(uebung.modell);
  const flaeche = useRef<HTMLDivElement>(null);
  const [szene, setSzene] = useState<Ablaufszene | null>(null);
  const [fertig, setFertig] = useState<Uebung | null>(null);
  const [gescheitert, setGescheitert] = useState(false);
  const aktuell = useRef(steht);
  aktuell.current = steht;

  useEffect(() => {
    const rahmen = flaeche.current;
    if (!rahmen) return;
    let weg = false;
    let offen: Ablaufszene | null = null;
    import("@/lib/ablaufszene")
      .then(({ richteAblaufEin }) => {
        if (weg) return;
        offen = richteAblaufEin(rahmen, (zeit, spielt) => beiZeit.current(zeit, spielt));
        setSzene(offen);
        setzeSzene(offen);
      })
      .catch(() => { if (!weg) setGescheitert(true); });
    return () => {
      weg = true;
      offen?.schliessen();
      setSzene(null);
      setzeSzene(null);
    };
  }, [beiZeit, setzeSzene]);

  const bewegung = uebung.animation ?? uebung.id;
  useEffect(() => {
    if (!szene || !datei) return;
    let weg = false;
    szene.zeige(bewegung, datei)
      .then(() => {
        if (weg) return;
        setFertig(uebung);
        aktuell.current(szene);
      })
      .catch(() => { if (!weg) setGescheitert(true); });
    return () => { weg = true; };
  }, [szene, datei, uebung, bewegung]);

  return (
    <>
      <div ref={flaeche} className="leinwand" role="img" aria-label={`Drehbares Modell: ${uebung.name}`} />
      {!still && (fertig !== uebung || gescheitert || isError) && (
        <p className="laedt" role="status">{isError || gescheitert ? "Dieses Modell lässt sich auf deinem Gerät gerade nicht zeigen." : "Das Modell wird geladen …"}</p>
      )}
    </>
  );
}
