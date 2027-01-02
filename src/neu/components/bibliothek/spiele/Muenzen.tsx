import { useState } from "react";
import { Minus, Plus } from "lucide-react";
import { aufDemTisch } from "@/lib/spiele/einsatz";
import { Auswahl } from "../Modellschau";
import type { Einsatz } from "./useEinsatz";

const muenzen = (n: number) => (n === 1 ? "eine Münze" : `${n} Münzen`);

/** Ob um Spielmünzen gespielt wird; umschalten beginnt das Spiel neu. */
export function Muenzwahl<S extends string>({ einsatz, neu }: { einsatz: Einsatz<S>; neu: () => void }) {
  return <Auswahl name="Einsatz" className="pillen" gewaehlt={einsatz.an} waehle={(an) => { einsatz.schalte(an); neu(); }} eintraege={[{ wert: false, text: "Ohne Münzen" }, { wert: true, text: "Um Spielmünzen" }]} />;
}

interface Muenztischprops<S extends string> {
  einsatz: Einsatz<S>;
  spieler: readonly [S, S];
  geraet: S | null;
  dran: S;
  name: (wer: S) => string;
}

/** Die Beutel, der Einsatz auf dem Tisch und was der Gefragte tun kann. */
export function Muenztisch<S extends string>({ einsatz, spieler, geraet, dran, name }: Muenztischprops<S>) {
  const { tisch, fragt, nachricht, mussSetzen, kannNachsetzen, pleite } = einsatz;
  const [dazu, setDazu] = useState(false);
  const du = (wer: S) => wer !== geraet;
  // Gegen das Gerät ist klar, wer gemeint ist; zu zweit braucht es den Namen.
  const frage = (wer: S, text: string) => (geraet ? text[0].toUpperCase() + text.slice(1) : `${name(wer)}, ${text}`);
  return (
    <section className="muenztisch" aria-label="Einsatz">
      <div className="beutel">
        {spieler.map((wer) => <p key={wer}><b>{name(wer)}</b><Stapel anzahl={tisch.beutel[wer]} /><span>{muenzen(tisch.beutel[wer])}</span></p>)}
        <p className="mitte"><b>Auf dem Tisch</b>{aufDemTisch(tisch) > 0 && <Stapel key={aufDemTisch(tisch)} anzahl={aufDemTisch(tisch)} />}<span>{aufDemTisch(tisch) ? muenzen(aufDemTisch(tisch)) : "nichts"}</span></p>
      </div>
      <div aria-live="polite">
        {nachricht?.was === "gewinnt" && <p className="meldung">{name(nachricht.wer)} nimmt {muenzen(nachricht.wieViel)}.</p>}
        {nachricht?.was === "zurueck" && <p className="meldung">Jeder nimmt seinen Einsatz zurück.</p>}
        {nachricht?.was === "zuviel" && <p className="meldung">Das war {name(nachricht.wer)} zu viel. Setz weniger.</p>}
        {fragt && <p>{name(tisch.gebot!.von)} setzt {muenzen(tisch.gebot!.mehr)}. {du(fragt) ? `${frage(fragt, "gehst du mit?")}` : `${name(fragt)} überlegt …`}</p>}
        {mussSetzen && <p>{du(dran) ? frage(dran, "wie viel setzt du?") : `${name(dran)} setzt …`}</p>}
      </div>
      {pleite && !aufDemTisch(tisch) && <button type="button" className="knopf" onClick={einsatz.verteileNeu}>{name(pleite)} hat nichts mehr: neu verteilen</button>}
      {mussSetzen && du(dran) && <Setzen hoechstens={einsatz.hoechstens(dran)} text={(n) => `${n} setzen`} setze={(n) => einsatz.setze(dran, n)} />}
      {fragt && du(fragt) && (
        <div className="antwort">
          <button type="button" className="knopf" onClick={() => einsatz.halte(fragt)}>Mitgehen</button>
          <button type="button" className="knopf still" onClick={() => einsatz.gibAuf(fragt)}>{nachricht || !kannErhoehen(einsatz, fragt) ? "Aufgeben" : "Nicht mitgehen"}</button>
          {kannErhoehen(einsatz, fragt) && <Setzen hoechstens={einsatz.hoechstens(fragt)} text={(n) => `Mitgehen und ${n} dazu`} setze={(n) => einsatz.setze(fragt, n)} />}
        </div>
      )}
      {kannNachsetzen && du(dran) && (dazu
        ? <Setzen hoechstens={einsatz.hoechstens(dran)} text={(n) => `${n} nachsetzen`} setze={(n) => { einsatz.setze(dran, n); setDazu(false); }} />
        : <button type="button" className="abspielen" onClick={() => setDazu(true)}><Plus aria-hidden /> Münzen nachsetzen</button>)}
      <p className="klein">Spielmünzen haben keinen Wert. Im Buch der Spiele hieß Mitgehen „Ich halte es“.</p>
    </section>
  );
}

const kannErhoehen = <S extends string>(einsatz: Einsatz<S>, wer: S) => einsatz.hoechstens(wer) > 0;

/** Mit Plus und Minus abzählen, dann setzen. */
function Setzen({ hoechstens, text, setze }: { hoechstens: number; text: (n: number) => string; setze: (n: number) => void }) {
  const [gewuenscht, setGewuenscht] = useState(1);
  const n = Math.min(gewuenscht, hoechstens);
  return (
    <div className="setzen">
      <button type="button" aria-label="Eine weniger" disabled={n <= 1} onClick={() => setGewuenscht(n - 1)}><Minus aria-hidden /></button>
      <output>{n}</output>
      <button type="button" aria-label="Eine mehr" disabled={n >= hoechstens} onClick={() => setGewuenscht(n + 1)}><Plus aria-hidden /></button>
      <button type="button" className="knopf" onClick={() => setze(n)}>{text(n)}</button>
    </div>
  );
}

/** Mehr Münzen sähe man nicht mehr einzeln. */
const ZU_SEHEN = 12;

function Stapel({ anzahl }: { anzahl: number }) {
  const gezeigt = Math.min(anzahl, ZU_SEHEN);
  return (
    <svg className="stapel" viewBox="0 0 74 22" aria-hidden>
      {Array.from({ length: gezeigt }, (_, i) => <g key={i} style={{ "--i": i } as React.CSSProperties}><circle cx={10 + i * 4.9} cy={11} r={8.6} /><path d={`M${10 + i * 4.9 - 4} 11h8M${10 + i * 4.9} 7v8`} /></g>)}
    </svg>
  );
}
