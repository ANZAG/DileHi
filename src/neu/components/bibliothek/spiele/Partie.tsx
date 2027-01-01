import { useCallback, useEffect, useMemo, useState } from "react";
import { RotateCcw, Undo2 } from "lucide-react";
import { brettVon } from "@/lib/spiele/bretter";
import { rechnerzug } from "@/lib/spiele/rechner";
import { HAND, NAME, WARTET, ZIEL, aufBrett, type Ausgang, type Brettspiel, type Farbe, type Lage } from "@/lib/spiele/typen";
import { Auswahl } from "../Modellschau";
import { Brett } from "./Brett";
import { Wuerfel } from "./Wuerfel";

/** So lange überlegt der Gegner sichtbar, damit man seinen Zug verfolgen kann. */
const BEDENKZEIT_MS = 750;

const wuerfle = (n: number) => Array.from({ length: n }, () => 1 + Math.floor(Math.random() * 6));

/** Gegen wen es geht: zu zweit an einem Gerät oder gegen das Gerät, das dann eine Farbe führt. */
type Gegner = Farbe | null;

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
  const [verlauf, setVerlauf] = useState<Lage[]>(() => [spiel.anfang()]);
  const [gewaehlt, setGewaehlt] = useState<string>();
  const [gegnerWahl, setGegner] = useState<Gegner>(null);
  const gegner = verteidigt ?? gegnerWahl;
  const lage = verlauf[verlauf.length - 1];
  // Ein Zug ist fertig, sobald der andere dran ist; Sprünge und weggenommene Steine gehören dazu.
  const zuege = verlauf.filter((l, i) => i > 0 && verlauf[i - 1].dran !== l.dran && l.dran === (verteidigt ?? "dunkel")).length;
  const ausgang = spiel.ausgang(lage) ?? urteil?.(lage, zuege) ?? null;
  const moeglich = useMemo(() => (ausgang ? [] : spiel.zuege(lage)), [spiel, lage, ausgang]);
  const mussWerfen = !ausgang && !!spiel.wuerfel && !moeglich.length;
  const geraetDran = !ausgang && lage.dran === gegner;
  const weiter = useCallback((neu: Lage) => { setVerlauf((v) => [...v, neu]); setGewaehlt(undefined); }, []);

  useEffect(() => {
    if (!geraetDran) return;
    const uhr = setTimeout(() => weiter(mussWerfen ? spiel.wirf!(lage, wuerfle(spiel.wuerfel!)) : rechnerzug(spiel, lage)), BEDENKZEIT_MS);
    return () => clearTimeout(uhr);
  }, [geraetDran, mussWerfen, lage, spiel, weiter]);

  const punkte = brettVon(spiel.brett).punkte;
  const steinAuf = aufBrett(lage.steine);
  const obenAuf = (ort: string) => steinAuf.get(ort) ?? steinAuf.get(`${ort}+`);
  // Was in der Hand ist oder auf den Wiedereinstieg wartet, muss niemand erst antippen.
  const vonSelbst = moeglich.find((z) => { const ort = lage.steine.find((s) => s.id === z.stein)?.ort; return ort === HAND || ort === WARTET; })?.stein;
  const stein = gewaehlt ?? vonSelbst ?? lage.springt;
  const meine = geraetDran ? [] : moeglich.filter((z) => z.stein === stein);
  const waehlbar = geraetDran || vonSelbst ? [] : [...punkte.keys()].filter((ort) => moeglich.some((z) => z.stein === obenAuf(ort)?.id));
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
  const neu = () => { setVerlauf([spiel.anfang()]); setGewaehlt(undefined); };
  // Zurück bis dorthin, wo man selbst zuletzt entscheiden konnte.
  const zurueck = () => {
    setGewaehlt(undefined);
    setVerlauf((v) => {
      let bis = v.length - 1;
      while (bis > 1 && (v[bis - 1].dran === gegner || (spiel.wuerfel && !v[bis - 1].wuerfel))) bis--;
      return v.slice(0, Math.max(1, bis));
    });
  };
  const figur = lage.steine.find((s) => s.id === gewaehlt)?.art;

  return (
    <div className="spielfeld">
      <div className="tischplatte">
        <Brett art={spiel.brett} regeln={regeln} steine={lage.steine} ablage zeige={ziele} gewaehlt={stein} tippbar={new Set([...waehlbar, ...ziele])} tippe={tippe} beschreibung={`${name}, Spielbrett`} />
      </div>
      <div className="spielschritt partie">
        {!verteidigt && (
          <Auswahl name="Gegner" className="pillen" gewaehlt={gegnerWahl} waehle={(g) => { setGegner(g); neu(); }} eintraege={[
            { wert: null, text: "Zu zweit" }, { wert: "dunkel" as const, text: "Gegen das Gerät" }, ...(regeln?.startsWith("hasenjagd") ? [{ wert: "hell" as const, text: "Du jagst" }] : []),
          ]} />
        )}
        <div aria-live="polite">
          {lage.meldung && !ausgang && <p className="meldung">{lage.meldung}</p>}
          <h4>{ausgang ? (ausgang.sieger ? `${NAME[ausgang.sieger]} gewinnt` : "Zu Ende") : geraetDran ? `${NAME[lage.dran]} überlegt …` : spiel.ansage(lage)}</h4>
          {ausgang ? <p>{ausgang.grund}</p> : <p>{figur ? `${figur}: Die goldenen Punkte zeigen, wohin.` : zusatz?.(zuege) ?? (mussWerfen || geraetDran ? "" : vonSelbst || stein ? "Tippe auf einen goldenen Punkt." : lage.nimmt ? "Tippe auf den Stein." : "Tippe auf einen Stein.")}</p>}
        </div>
        {lage.wuerfel && <Wuerfel augen={lage.wuerfel} wurf={verlauf.filter((l, i) => l.wuerfel && l.wuerfel !== verlauf[i - 1]?.wuerfel).length} offen={lage.offen} />}
        {mussWerfen && !geraetDran && <button type="button" className="knopf" onClick={() => weiter(spiel.wirf!(lage, wuerfle(spiel.wuerfel!)))}>Würfeln</button>}
        {ziele.includes(ZIEL) && <button type="button" className="knopf" onClick={() => tippe(ZIEL)}>Stein hinausnehmen</button>}
        {lage.springt && !geraetDran && <button type="button" className="knopf still" onClick={() => weiter(spiel.aufhoeren!(lage))}>Hier aufhören</button>}
        <div className="partieknoepfe">
          <button type="button" className="abspielen" disabled={verlauf.length < 2} onClick={zurueck}><Undo2 aria-hidden /> Zug zurück</button>
          <button type="button" className="abspielen" disabled={verlauf.length < 2} onClick={neu}><RotateCcw aria-hidden /> Neu anfangen</button>
        </div>
      </div>
    </div>
  );
}
