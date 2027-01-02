import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { RotateCw } from "lucide-react";
import { BildAnsicht, Text } from "@/components/bibliothek/Bausteine";
import { useBildAdresse, useModelldatei } from "@/hooks/useBibliothek";
import {
  URTEIL, anfangsformen, formenFuer, getrageneStuecke, schalterFuer, urteilFuer, type Ausfuehrung, type Figurdaten, type Figurstueck, type Figurwahl,
} from "@/lib/bibliothekKapitel";
import type { Figuransicht, Figurszene } from "@/lib/figurszene";
import { gleitend, useNaehe } from "@/neu/hooks/useNaehe";
import { Griffe } from "./Griffe";
import { setzeSchilder } from "./schilder";

/** Wohin die Figur springen soll: ein Stück oder `wahl`. Ein neues Objekt löst den Sprung erneut aus. */
export interface Figurziel {
  stueck: string;
}

/** Ab hier gilt die Figur als zerlegt und trägt Schilder. */
const ZERLEGT = 0.3;
const MIT_SCHILDERN = 0.6;
const GANZ = -1;
/** So weit vor dem Fenster beginnt die Figur zu laden. */
const VORLAUF = 1200;

const schalterAnfang = (wahl: Figurwahl | undefined) =>
  Object.fromEntries((wahl?.plaetze ?? []).flatMap((p) => p.arten.flatMap((a) => (a.schalter ?? []).map((s) => [s.id, true]))));

/**
 * Die Figur, die man Stück für Stück anzieht, und danach die Auswahl „Was geht
 * noch?“. Bis das Modell geladen ist, steht dort ein Standbild; geladen wird es,
 * wenn es in die Nähe kommt oder jemand es antippt.
 */
export function Ankleiden({ figur, ziel, nummern }: { figur: Figurdaten; ziel: Figurziel | null; nummern: ReadonlyMap<string, number> }) {
  const { stuecke, wahl: auswahl } = figur;
  const [schritt, setSchritt] = useState(GANZ);
  const [verlangt, setVerlangt] = useState(false);
  const [wahl, setWahl] = useState(() => anfangsformen(figur));
  const [anlass, setAnlass] = useState(auswahl?.anlaesse?.[0]?.id ?? "");
  const [schalter, setSchalter] = useState<Record<string, boolean>>(() => schalterAnfang(auswahl));
  const [zerlegt, setZerlegt] = useState(0);
  const [gezeigt, setGezeigt] = useState<string | null>(null);
  const reiter = useRef<HTMLDivElement>(null);
  const rahmen = useRef<HTMLElement>(null);
  const nah = useNaehe(rahmen, VORLAUF);

  const letzter = auswahl ? stuecke.length : stuecke.length - 1;
  const frei = schritt >= stuecke.length;

  const geheZu = useCallback((n: number) => {
    setVerlangt(true);
    setSchritt(n);
    setGezeigt(null);
    // Wer im Text weiter unten steht, beginnt den neuen Schritt wieder oben.
    if (rahmen.current && rahmen.current.getBoundingClientRect().top < -80) rahmen.current.scrollIntoView({ behavior: gleitend() });
  }, []);
  const geheZuStueck = useCallback((id: string) => {
    const n = id === "wahl" ? stuecke.length : stuecke.findIndex((s) => s.id === id);
    if (n >= 0) geheZu(n);
  }, [stuecke, geheZu]);
  useEffect(() => { if (ziel) geheZuStueck(ziel.stueck); }, [ziel, geheZuStueck]);
  useEffect(() => {
    const leiste = reiter.current;
    const knopf = leiste?.querySelector<HTMLElement>("[aria-selected=true]");
    if (leiste && knopf) leiste.scrollTo({ left: knopf.offsetLeft - (leiste.clientWidth - knopf.offsetWidth) / 2, behavior: gleitend() });
  }, [schritt]);

  const ansicht = useMemo((): Figuransicht => {
    const alle = stuecke.map((s) => s.id);
    const getragen = schritt === GANZ || frei ? alle : alle.slice(0, schritt + 1);
    const auseinander = frei ? zerlegt : 0;
    const zustand = {
      getragen, anlass: frei ? anlass : "", zerlegt: auseinander > ZERLEGT,
      wahl: frei ? wahl : anfangsformen(figur), schalter: frei ? schalter : {},
    };
    const stueck = frei ? stuecke.find((s) => s.id === gezeigt) : stuecke[schritt];
    return { getragen: getrageneStuecke(figur, zustand), formen: formenFuer(figur, zustand), zerlegt: auseinander, blick: stueck?.blick ?? (auseinander > 0.05 ? figur.blicke.zerlegt : figur.blicke.ganz) };
  }, [figur, stuecke, schritt, frei, wahl, anlass, schalter, zerlegt, gezeigt]);

  const tippen = (id: string) => {
    if (!frei) return geheZuStueck(id);
    const neu = gezeigt === id ? null : id;
    setGezeigt(neu);
    if (neu) rahmen.current?.querySelector(`[data-platz="${CSS.escape(neu)}"]`)?.scrollIntoView({ block: "nearest", behavior: gleitend() });
  };
  const waehle = (stueck: string, form: string) => {
    const art = auswahl?.plaetze.find((p) => p.stueck === stueck)?.arten.find((a) => a.form === form);
    setWahl({ ...wahl, ...art?.setzt, [stueck]: form });
    setGezeigt(zerlegt > 0.05 ? null : stueck);
  };
  const waehleAnlass = (neu: string) => {
    setAnlass(neu);
    setGezeigt(null);
    // Was zum neuen Anlass nicht passt, weicht der Ausführung, die passt.
    setWahl((vorher) => Object.fromEntries(Object.entries(vorher).map(([id, form]) => {
      const arten = auswahl?.plaetze.find((p) => p.stueck === id)?.arten ?? [];
      const jetzt = arten.find((a) => a.form === form);
      const passend = arten.find((a) => a.urteil[neu]?.urteil === "passt");
      return [id, jetzt?.urteil[neu] && passend ? passend.form : form];
    })));
  };
  const tasten = (e: React.KeyboardEvent) => {
    const neu = { ArrowRight: schritt < letzter ? schritt + 1 : GANZ, ArrowLeft: schritt > GANZ ? schritt - 1 : letzter, Home: GANZ, End: letzter }[e.key];
    if (neu === undefined) return;
    e.preventDefault();
    geheZu(neu);
    requestAnimationFrame(() => reiter.current?.querySelector<HTMLElement>("[aria-selected=true]")?.focus({ preventScroll: true }));
  };

  const schilder = useMemo(() => (frei && zerlegt > MIT_SCHILDERN && !gezeigt ? stuecke : [])
    .filter((s) => ansicht.getragen.includes(s.id))
    .map((s) => ({ id: s.id, text: auswahl?.plaetze.find((p) => p.stueck === s.id)?.arten.find((a) => a.form === wahl[s.id])?.schild ?? s.schild ?? s.name })),
  [frei, zerlegt, gezeigt, stuecke, ansicht, auswahl, wahl]);

  const namen = ["Ganz", ...stuecke.map((s) => s.name), ...(auswahl ? [auswahl.titel ?? "Was geht noch?"] : [])];
  return (
    <section className="ankleiden" ref={rahmen} aria-label="Ankleiden">
      <div className="reiter" role="tablist" aria-label="Schritte des Ankleidens" ref={reiter} onKeyDown={tasten}>
        {namen.map((name, i) => (
          <button key={name} type="button" role="tab" aria-selected={i - 1 === schritt} tabIndex={i - 1 === schritt ? 0 : -1} onClick={() => geheZu(i - 1)}>{name}</button>
        ))}
      </div>
      <div className="buehne">
        <Buehne figur={figur} in3d={nah || verlangt} verlangt={verlangt} ansicht={ansicht} tippen={tippen} schilder={schilder} oeffne={() => setVerlangt(true)} />
        <div className="takt">
          {schritt > GANZ && <button type="button" onClick={() => geheZu(schritt - 1)}>Zurück</button>}
          {schritt < letzter && <button type="button" onClick={() => geheZu(schritt + 1)}>{schritt === GANZ ? "Anziehen" : `Weiter: ${namen[schritt + 2]}`}</button>}
        </div>
      </div>
      <div className="schritte" role="tabpanel" aria-label={namen[schritt + 1]}>
        {schritt === GANZ && <div key="ganz"><h3>{figur.titel}</h3><Text inhalt={figur.text} lesetext nummern={nummern} /></div>}
        {schritt > GANZ && !frei && <Schritt key={schritt} stueck={stuecke[schritt]} nummern={nummern} geheZu={geheZuStueck} />}
        {frei && auswahl && (
          <div key="wahl">
            <h3>{auswahl.titel ?? "Was geht noch?"}</h3>
            <Text inhalt={auswahl.text} lesetext nummern={nummern} />
            {(auswahl.anlaesse?.length ?? 0) > 1 && (
              <div className="anlass" role="group" aria-label="Anlass">
                {auswahl.anlaesse?.map((a) => <button key={a.id} type="button" aria-pressed={a.id === anlass} onClick={() => waehleAnlass(a.id)}>{a.name}</button>)}
              </div>
            )}
            {auswahl.plaetze.map((p) => (
              <Platz
                key={p.stueck} platz={p} anlass={anlass} gewaehlt={wahl[p.stueck]} nummern={nummern} schalter={schalter}
                waehle={(form) => waehle(p.stueck, form)}
                schalte={(id, an) => { setSchalter({ ...schalter, [id]: an }); setGezeigt(zerlegt > 0.05 ? null : p.stueck); }}
              />
            ))}
            <label className="zerlegen">Zerlegen<input type="range" min={0} max={100} value={zerlegt * 100} onChange={(e) => { setZerlegt(Number(e.target.value) / 100); setGezeigt(null); }} /></label>
          </div>
        )}
      </div>
    </section>
  );
}

function Schritt({ stueck, nummern, geheZu }: { stueck: Figurstueck; nummern: ReadonlyMap<string, number>; geheZu: (id: string) => void }) {
  return (
    <div>
      <h3>{stueck.titel}</h3>
      <Text inhalt={stueck.text} lesetext nummern={nummern} />
      {stueck.listen && (
        <div className="packen">
          {stueck.listen.map((l) => <div key={l.titel}><b>{l.titel}</b><ul>{l.punkte.map((p) => <li key={p}><Text inhalt={p} lesetext nummern={nummern} /></li>)}</ul></div>)}
        </div>
      )}
      {stueck.foto && (
        <figure className="unser">
          <BildAnsicht pfad={stueck.foto.bild} vorschau alt={stueck.foto.text ?? stueck.name} beschriftung={stueck.foto.text} />
          <figcaption>{stueck.foto.text}</figcaption>
        </figure>
      )}
      {stueck.links && <p className="auch">{stueck.links.map((l) => <Weg key={l.text} {...l} geheZu={geheZu} />)}</p>}
    </div>
  );
}

function Weg({ text, ziel, geheZu }: { text: string; ziel: string; geheZu: (id: string) => void }) {
  if (ziel === "#wahl") return <button type="button" className="weg" onClick={() => geheZu("wahl")}>{text}</button>;
  if (/^[#/]/.test(ziel)) return <Link to={ziel} className="weg">{text}</Link>;
  return <a href={ziel} target="_blank" rel="noopener noreferrer" className="weg">{text}</a>;
}

/** Ein Platz an der Figur mit seinen Ausführungen und dem Urteil über die gewählte. */
function Platz({ platz, anlass, gewaehlt, nummern, schalter, waehle, schalte }: {
  platz: Figurwahl["plaetze"][number];
  anlass: string;
  gewaehlt: string;
  nummern: ReadonlyMap<string, number>;
  schalter: Record<string, boolean>;
  waehle: (form: string) => void;
  schalte: (id: string, an: boolean) => void;
}) {
  const jetzt = platz.arten.find((a) => a.form === gewaehlt) ?? platz.arten[0];
  const urteil = (a: Ausfuehrung) => urteilFuer(a, anlass)?.urteil ?? "noch offen";
  return (
    <div className="platz" data-platz={platz.stueck}>
      <h4>{platz.name}</h4>
      <div className="ausfuehrungen">
        {platz.arten.map((a) => (
          <button key={a.form} type="button" data-urteil={urteil(a)} aria-pressed={a === jetzt} aria-label={`${a.name}: ${URTEIL[urteil(a)]}`} onClick={() => waehle(a.form)}>
            <i className="zeichen" aria-hidden />{a.name}
          </button>
        ))}
      </div>
      <div className="urteil" data-urteil={urteil(jetzt)}>
        <Text inhalt={`**${URTEIL[urteil(jetzt)]}.** ${jetzt.auch ? `Auch „${jetzt.auch}“ genannt. ` : ""}${urteilFuer(jetzt, anlass)?.text ?? ""}`} lesetext nummern={nummern} />
      </div>
      {schalterFuer(jetzt, anlass).map((s) => (
        <div key={s.id} className="schalter" role="group" aria-label={s.name}>
          <span>{s.name}</span>
          <button type="button" aria-pressed={schalter[s.id]} onClick={() => schalte(s.id, true)}>{s.an}</button>
          <button type="button" aria-pressed={!schalter[s.id]} onClick={() => schalte(s.id, false)}>{s.aus}</button>
        </div>
      ))}
      <Text inhalt={jetzt.mehr} lesetext nummern={nummern} className="mehr" />
    </div>
  );
}

interface BuehneProps {
  figur: Figurdaten;
  in3d: boolean;
  /** Jemand hat die Figur angetippt und wartet auf sie. */
  verlangt: boolean;
  ansicht: Figuransicht;
  tippen: (stueck: string) => void;
  /** Stücke, die gerade ein Schild tragen. */
  schilder: { id: string; text: string }[];
  oeffne: () => void;
}

/** Standbild oder drehbare Figur. */
function Buehne({ figur, in3d, verlangt, oeffne, ...rest }: BuehneProps) {
  const adresse = useBildAdresse(figur.standbild);
  const standbild = adresse?.full ?? adresse?.preview;
  const [steht, setSteht] = useState(false);
  return (
    <>
      {standbild && !steht && <img src={standbild} alt={figur.beschreibung ?? "Die ganze Figur"} />}
      {in3d && <Drehbar figur={figur} verlangt={verlangt} bereit={() => setSteht(true)} {...rest} />}
      {!steht && !verlangt && <button type="button" className="oeffnen" aria-label="Figur in 3D öffnen" onClick={oeffne}><RotateCw aria-hidden strokeWidth={1.7} /><span>In 3D drehen</span></button>}
    </>
  );
}

function Drehbar({ figur, verlangt, ansicht, tippen, schilder, bereit }: Omit<BuehneProps, "in3d" | "oeffne"> & { bereit: () => void }) {
  const { data: datei, isError } = useModelldatei(figur.modell);
  const flaeche = useRef<HTMLDivElement>(null);
  const schildflaeche = useRef<HTMLDivElement>(null);
  const [szene, setSzene] = useState<Figurszene | null>(null);
  const [gescheitert, setGescheitert] = useState(false);
  // Die Szene lebt länger als ein Zeichnen von React und ruft immer die letzte Fassung.
  const aktuell = useRef({ ansicht, tippen, bereit });
  aktuell.current = { ansicht, tippen, bereit };

  const beschrifte = useCallback((s: Figurszene | null) => {
    if (!s) return;
    const schilder = [...(schildflaeche.current?.querySelectorAll<HTMLElement>("[data-stueck]") ?? [])];
    setzeSchilder(flaeche.current?.clientWidth ?? 0, schilder.map((schild) => ({ schild, stelle: s.stelle(schild.dataset.stueck ?? "") })));
  }, []);

  useEffect(() => {
    const rahmen = flaeche.current;
    if (!datei || !rahmen) return;
    let weg = false;
    let offen: Figurszene | null = null;
    import("@/lib/figurszene")
      .then(({ stelleFigurAuf }) => stelleFigurAuf(rahmen, datei, figur, aktuell.current.ansicht, {
        tippen: (id) => aktuell.current.tippen(id),
        nachBild: () => beschrifte(offen),
      }))
      .then((s) => {
        if (weg) return s.schliessen();
        offen = s;
        s.zeige(aktuell.current.ansicht);
        setSzene(s);
        aktuell.current.bereit();
      })
      .catch(() => { if (!weg) setGescheitert(true); });
    return () => {
      weg = true;
      offen?.schliessen();
      setSzene(null);
    };
  }, [datei, figur, beschrifte]);

  useEffect(() => { szene?.zeige(ansicht); }, [szene, ansicht]);
  useEffect(() => { beschrifte(szene); }, [szene, schilder, beschrifte]);

  return (
    <>
      <div ref={flaeche} className="leinwand" role="img" aria-label={figur.beschreibung ?? "Drehbare Figur"} />
      <div ref={schildflaeche} className="stueckschilder">
        {szene && schilder.map((s) => <button key={s.id} type="button" data-stueck={s.id} onClick={() => tippen(s.id)}>{s.text}</button>)}
      </div>
      {!szene && verlangt && <p className="laedt" role="status">{isError || gescheitert ? "Die Figur lässt sich auf diesem Gerät nicht drehen. Die Texte kannst du trotzdem durchgehen." : "Die Figur wird geladen …"}</p>}
      {szene && <Griffe szene={szene} />}
    </>
  );
}
