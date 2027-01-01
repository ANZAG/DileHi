import { useState } from "react";
import { RotateCcw } from "lucide-react";
import { WERFER, WUERFELSPIELE, haeufigkeit, type Werfer, type Wuerfelspielart, type Wuerfelstand } from "@/lib/spiele/wuerfelspiele";
import { Wuerfel } from "./Wuerfel";

const wuerfle = (n: number) => Array.from({ length: n }, () => 1 + Math.floor(Math.random() * 6));
const SPIELER: readonly Werfer[] = ["erster", "zweiter"];

/** Ein Würfelspiel zu zweit an einem Gerät; wer anfängt, wechselt nach jedem Spiel. */
export function Wuerfelpartie({ art, name }: { art: Wuerfelspielart; name: string }) {
  const regeln = WUERFELSPIELE[art];
  const [beginnt, setBeginnt] = useState<Werfer>("erster");
  const [stand, setStand] = useState<Wuerfelstand>(() => regeln.anfang("erster"));
  const [wurf, setWurf] = useState(0);
  const [siege, setSiege] = useState<Record<Werfer, number>>({ erster: 0, zweiter: 0 });
  const zuEnde = stand.sieger !== undefined;
  const wirf = () => {
    const neu = regeln.wirf(stand, wuerfle(stand.anzahl));
    setStand(neu);
    setWurf(wurf + 1);
    if (neu.sieger) setSiege({ ...siege, [neu.sieger]: siege[neu.sieger] + 1 });
  };
  const naechstes = () => {
    const anfang = beginnt === "erster" ? "zweiter" : "erster";
    setBeginnt(anfang);
    setStand(regeln.anfang(anfang));
  };
  const mitChancen = art === "azar" || art === "triga" || art === "guirguiesca";
  return (
    <div className="spielfeld">
      <div className="tischplatte">
        <div className="wurfplatz">{stand.liegt.length ? <Wuerfel augen={stand.liegt} wurf={wurf} /> : <p>Der Tisch ist leer.</p>}</div>
        {mitChancen && <Summenleiste wuerfel={art === "guirguiesca" ? 2 : 3} stand={stand} />}
      </div>
      <div className="spielschritt partie">
        <dl className="spielstand" aria-label={`Stand bei ${name}`}>
          {SPIELER.map((s) => (
            <div key={s} className={!zuEnde && stand.dran === s ? "dran" : stand.sieger === s ? "siegt" : undefined}>
              <dt>{WERFER[s]}</dt>
              <dd>{stand.chance[s] !== undefined ? <><small>wartet auf</small> {stand.chance[s]}</> : stand.punkte[s] !== undefined ? <>{stand.punkte[s]} <small>Augen</small></> : "–"}</dd>
              <dd><small>{siege[s]} gewonnen</small></dd>
            </div>
          ))}
        </dl>
        <h4 aria-live="polite">{stand.meldung}</h4>
        {zuEnde
          ? <button type="button" className="knopf" onClick={naechstes}><RotateCcw aria-hidden /> Neues Spiel, {WERFER[beginnt === "erster" ? "zweiter" : "erster"]} beginnt</button>
          : <button type="button" className="knopf" onClick={wirf}>{stand.anzahl === 1 ? "Einen Würfel werfen" : `${stand.anzahl === 2 ? "Zwei" : "Drei"} Würfel werfen`}</button>}
      </div>
    </div>
  );
}

/** Wie oft jede Summe fällt, mit den Zahlen, auf die beide warten. */
function Summenleiste({ wuerfel, stand }: { wuerfel: number; stand: Wuerfelstand }) {
  const oft = [...haeufigkeit(wuerfel)];
  const hoechste = Math.max(...oft.map(([, n]) => n));
  const geworfen = stand.liegt.reduce((a, b) => a + b, 0);
  return (
    <figure className="summen">
      <ol aria-label="Wie oft jede Zahl fällt">
        {oft.map(([zahl, n]) => {
          const wessen = SPIELER.find((s) => stand.chance[s] === zahl);
          return <li key={zahl} className={`${wessen ? `chance ${wessen}` : ""} ${zahl === geworfen && stand.liegt.length === wuerfel ? "gefallen" : ""}`} style={{ "--hoch": n / hoechste } as React.CSSProperties}><i aria-hidden /><b>{zahl}</b><span className="sr-only">{n} von {6 ** wuerfel} Würfen</span></li>;
        })}
      </ol>
      <figcaption>Je höher der Balken, desto öfter fällt die Zahl.</figcaption>
    </figure>
  );
}
