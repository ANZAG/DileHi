import { useCallback, useEffect, useMemo, useState } from "react";
import { RotateCcw, Undo2 } from "lucide-react";
import { brettVon } from "@/lib/spiele/bretter";
import { brettaussicht } from "@/lib/spiele/einsatz";
import { rechnerzug } from "@/lib/spiele/rechner";
import { HAND, NAME, SEITEN, WARTET, ZIEL, andere, aufBrett, spielerVon, type Ausgang, type Brettspiel, type Farbe, type Lage, type Seite, type Zug } from "@/lib/spiele/typen";
import { Auswahl } from "../Modellschau";
import { Muenztisch, Muenzwahl } from "./Muenzen";
import { Spielbrett } from "./Spielbrett";
import { Wuerfel } from "./Wuerfel";
import { useEinsatz } from "./useEinsatz";

/** So lange überlegt der Gegner sichtbar, damit man seinen Zug verfolgen kann; zu mehreren geht es flotter reihum. */
const BEDENKZEIT_MS = { zuZweit: 750, reihum: 420 };

const wuerfle = ({ wuerfel = 1, flaechen = 6 }: Brettspiel) => Array.from({ length: wuerfel }, () => 1 + Math.floor(Math.random() * flaechen));

/** Alle an einem Gerät, oder du führst eine Farbe und das Gerät die übrigen. */
type Gegner = "zusammen" | Farbe;

interface Partieprops {
  spiel: Brettspiel;
  regeln?: string;
  name: string;
  /** Die Farbe, die das Gerät führt, ohne dass man wählen kann; so verteidigt es bei Aufgaben. */
  verteidigt?: Farbe;
  /** Spielt am Ende mit: Nach so vielen Zügen ist eine Aufgabe nicht gelöst. */
  urteil?: (lage: Lage, zuege: number) => Ausgang | null;
  /** Steht unter dem Brett, etwa wie viele Züge noch bleiben. */
  zusatz?: (zuege: number) => string;
}

/** Eine Partie zum Mitspielen: Stein antippen, dann den Punkt, auf den er soll. */
export function Partie({ spiel, regeln, name, verteidigt, urteil, zusatz }: Partieprops) {
  const farben = spielerVon(spiel);
  const zuZweit = farben.length === 2;
  const [verlauf, setVerlauf] = useState<Lage[]>(() => [spiel.anfang()]);
  const [gewaehlt, setGewaehlt] = useState<string>();
  const [wahl, setWahl] = useState<Gegner>(zuZweit ? "zusammen" : farben[0]);
  const ich = verteidigt ? andere(verteidigt) : wahl;
  const geraetFuehrt = (farbe: Farbe) => ich !== "zusammen" && farbe !== ich;
  const lage = verlauf[verlauf.length - 1];
  // Ein Zug ist fertig, sobald der andere dran ist; Sprünge und weggenommene Steine gehören dazu.
  const zuege = verlauf.filter((l, i) => i > 0 && verlauf[i - 1].dran !== l.dran && l.dran === (verteidigt ?? "dunkel")).length;
  const amBrett = spiel.ausgang(lage) ?? urteil?.(lage, zuege) ?? null;
  const moeglich = useMemo(() => (amBrett ? [] : spiel.zuege(lage)), [spiel, lage, amBrett]);
  const mussWerfen = !amBrett && !!spiel.wuerfel && !moeglich.length;
  const einsatz = useEinsatz<Seite>({
    spieler: SEITEN, geraet: SEITEN.find(geraetFuehrt) ?? null, dran: lage.dran as Seite, stand: verlauf.length, amAnfang: verlauf.length === 1,
    darfNachsetzen: !amBrett && verlauf.length > 2 && (spiel.wuerfel ? mussWerfen : !lage.springt && !lage.nimmt),
    sieger: amBrett ? (amBrett.sieger as Seite | null) : undefined,
    aussicht: (wer) => brettaussicht(spiel, lage, wer),
  });
  const umMuenzen = zuZweit && !verteidigt && einsatz.an;
  const ausgang: Ausgang | null = umMuenzen && einsatz.aufgegeben ? { sieger: andere(einsatz.aufgegeben), grund: `${NAME[einsatz.aufgegeben]} geht nicht mit und gibt das Spiel auf.` } : amBrett;
  const ruht = umMuenzen && einsatz.ruht;
  const geraetDran = !ausgang && geraetFuehrt(lage.dran);
  const weiter = useCallback((neu: Lage) => { setVerlauf((v) => [...v, neu]); setGewaehlt(undefined); }, []);
  const { geraetSetztNach } = einsatz;

  useEffect(() => {
    if (!geraetDran || ruht) return;
    const uhr = setTimeout(() => {
      if (umMuenzen && geraetSetztNach()) return;
      weiter(mussWerfen ? spiel.wirf!(lage, wuerfle(spiel)) : rechnerzug(spiel, lage));
    }, zuZweit ? BEDENKZEIT_MS.zuZweit : BEDENKZEIT_MS.reihum);
    return () => clearTimeout(uhr);
    // Ob das Gerät nachsetzt, entscheidet es erst, wenn die Zeit um ist.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [geraetDran, ruht, umMuenzen, mussWerfen, lage, spiel, zuZweit, weiter]);

  const punkte = brettVon(spiel.brett).punkte;
  const steinAuf = aufBrett(lage.steine);
  const obenAuf = (ort: string) => steinAuf.get(ort) ?? steinAuf.get(`${ort}+`);
  const gesperrt = geraetDran || ruht || !!ausgang;
  const ortVon = (id: string) => lage.steine.find((s) => s.id === id)?.ort;
  // Was in der Hand ist oder auf den Wiedereinstieg wartet, muss niemand erst antippen.
  const ausHand = moeglich.find((z) => { const ort = ortVon(z.stein); return ort === HAND || ort === WARTET; })?.stein;
  const stein = gewaehlt ?? ausHand ?? lage.springt;
  const meine = gesperrt ? [] : moeglich.filter((z) => z.stein === stein);
  const waehlbar = gesperrt ? [] : [...punkte.keys()].filter((ort) => moeglich.some((z) => z.stein === obenAuf(ort)?.id));
  const ziele = meine.map((z) => z.nach);

  const tippe = (ort: string) => {
    const zug = meine.find((z) => z.nach === ort);
    if (zug) return weiter(spiel.ziehe(lage, zug));
    const dort = obenAuf(ort);
    const wege = moeglich.filter((z) => z.stein === dort?.id);
    // Gibt es für den Stein nur ein Ziel neben dem Brett, genügt ein Antippen.
    if (wege.length && new Set(wege.map((z) => z.nach)).size === 1 && !punkte.has(wege[0].nach)) return weiter(spiel.ziehe(lage, wege[0]));
    setGewaehlt(wege.length && dort?.id !== gewaehlt ? dort?.id : undefined);
  };
  const neu = () => { setVerlauf([spiel.anfang()]); setGewaehlt(undefined); einsatz.raeume(); };
  // Zurück bis dorthin, wo man selbst zuletzt entscheiden konnte.
  const zurueck = () => {
    setGewaehlt(undefined);
    setVerlauf((v) => {
      let bis = v.length - 1;
      while (bis > 1 && (geraetFuehrt(v[bis - 1].dran) || (spiel.wuerfel && !v[bis - 1].wuerfel))) bis--;
      return v.slice(0, Math.max(1, bis));
    });
  };
  const wurf = verlauf.filter((l, i) => l.wuerfel && l.wuerfel !== verlauf[i - 1]?.wuerfel).length;
  const figur = lage.steine.find((s) => s.id === gewaehlt)?.art;
  const wasZuTun = mussWerfen || gesperrt ? "" : stein ? "Tippe auf einen goldenen Punkt." : lage.nimmt ? "Tippe auf den Stein." : "Tippe auf einen Stein.";

  return (
    <div className="spielfeld">
      <div className="tischplatte">
        <Spielbrett art={spiel.brett} regeln={regeln} wuerfel={lage.wuerfel} wurf={wurf} steine={lage.steine} ablage zeige={ziele} gewaehlt={gesperrt ? undefined : stein} tippbar={new Set([...waehlbar, ...ziele])} tippe={tippe} beschreibung={`${name}, Spielbrett`} />
      </div>
      <div className="spielschritt partie">
        {!verteidigt && (
          <div className="partiewahl">
            <Auswahl name="Gegner" className="pillen" gewaehlt={wahl} waehle={(g) => { setWahl(g); neu(); }} eintraege={zuZweit
              ? [{ wert: "zusammen" as Gegner, text: "Zu zweit" }, { wert: "hell" as Gegner, text: "Gegen das Gerät" }, ...(regeln?.startsWith("hasenjagd") ? [{ wert: "dunkel" as Gegner, text: "Du jagst" }] : [])]
              : [{ wert: farben[0] as Gegner, text: `Du bist ${NAME[farben[0]]}` }, { wert: "zusammen" as Gegner, text: "Alle an einem Gerät" }]} />
            {zuZweit && <Muenzwahl einsatz={einsatz} neu={neu} />}
          </div>
        )}
        {umMuenzen && <Muenztisch einsatz={einsatz} spieler={SEITEN} geraet={SEITEN.find(geraetFuehrt) ?? null} dran={lage.dran as Seite} name={(f) => NAME[f]} />}
        {lage.marken && <Markenstand lage={lage} farben={farben} was={spiel.marken ?? "Marken"} ich={ich} />}
        {!ruht && (
          <div aria-live="polite">
            {lage.meldung && !ausgang && <p className="meldung">{lage.meldung}</p>}
            <h4>{ausgang ? (ausgang.sieger ? `${NAME[ausgang.sieger]} gewinnt` : "Zu Ende") : geraetDran ? `${NAME[lage.dran]} überlegt …` : spiel.ansage(lage)}</h4>
            {ausgang ? <p>{ausgang.grund}</p> : <p>{figur ? `${figur}: Die goldenen Punkte zeigen, wohin.` : zusatz?.(zuege) ?? wasZuTun}</p>}
          </div>
        )}
        {lage.wuerfel && <Wuerfel augen={lage.wuerfel} wurf={wurf} offen={lage.offen} />}
        {mussWerfen && !gesperrt && <button type="button" className="knopf" onClick={() => weiter(spiel.wirf!(lage, wuerfle(spiel)))}>Würfeln</button>}
        {spiel.brett === "sphaeren" && meine.length > 0 && <Felderwahl meine={meine} ziehe={(z) => weiter(spiel.ziehe(lage, z))} />}
        {ziele.includes(ZIEL) && <button type="button" className="knopf" onClick={() => tippe(ZIEL)}>Stein hinausnehmen</button>}
        {lage.springt && !gesperrt && <button type="button" className="knopf still" onClick={() => weiter(spiel.aufhoeren!(lage))}>Hier aufhören</button>}
        <div className="partieknoepfe">
          {/* Was gesetzt ist, gilt: Um Münzen nimmt niemand einen Zug zurück. */}
          {!umMuenzen && <button type="button" className="abspielen" disabled={verlauf.length < 2} onClick={zurueck}><Undo2 aria-hidden /> Zug zurück</button>}
          <button type="button" className="abspielen" disabled={verlauf.length < 2} onClick={neu}><RotateCcw aria-hidden /> {umMuenzen && ausgang ? "Noch ein Spiel" : "Neu anfangen"}</button>
        </div>
      </div>
    </div>
  );
}

/** Wie viele Nüsse oder Marken jeder hat. */
function Markenstand({ lage, farben, was, ich }: { lage: Lage; farben: readonly Farbe[]; was: string; ich: Gegner }) {
  return (
    <ul className="markenstand" aria-label={was}>
      {farben.map((f) => (
        <li key={f} className={lage.aus?.includes(f) ? "aus" : lage.dran === f ? "dran" : undefined}>
          <i className={`farbpunkt ${f}`} aria-hidden />{NAME[f]}{f === ich && " (du)"}<b>{lage.marken![f] ?? 0}</b>
        </li>
      ))}
      {lage.mitte !== undefined && <li><i aria-hidden />In der Mitte<b>{lage.mitte}</b></li>}
    </ul>
  );
}

/** Auf den Kreisen der Planeten liegen die Felder zu eng für einen Finger; Knöpfe sagen, wie weit. */
function Felderwahl({ meine, ziehe }: { meine: readonly Zug[]; ziehe: (zug: Zug) => void }) {
  return <div className="felderwahl" role="group" aria-label="Wie viele Felder?">{meine.map((z, i) => <button key={z.nach} type="button" onClick={() => ziehe(z)}>{i + 1}</button>)}<span>Felder weiter</span></div>;
}
