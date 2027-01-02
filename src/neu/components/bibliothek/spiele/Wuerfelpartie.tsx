import { useEffect, useState } from "react";
import { RotateCcw } from "lucide-react";
import { WERFER, WUERFELSPIELE, andererWerfer, aussicht, haeufigkeit, type Werfer, type Wuerfelspielart, type Wuerfelstand } from "@/lib/spiele/wuerfelspiele";
import { Auswahl } from "../Modellschau";
import { Muenztisch, Muenzwahl } from "./Muenzen";
import { Wurftisch } from "./Spielbrett";
import { useEinsatz } from "./useEinsatz";

const wuerfle = (n: number) => Array.from({ length: n }, () => 1 + Math.floor(Math.random() * 6));
const SPIELER: readonly [Werfer, Werfer] = ["erster", "zweiter"];
const ZAHLWORT = ["", "Einen", "Zwei", "Drei"];
/** So lange wartet das Gerät sichtbar, bevor es wirft. */
const BEDENKZEIT_MS = 1300;

/** Spiele, bei denen beide auf eine Zahl warten, und mit wie vielen Würfeln. */
const ZAHLENSPIEL: Partial<Record<Wuerfelspielart, number>> = { azar: 3, triga: 3, guirguiesca: 2, marlota: 3, panquist: 3, "halber-azar": 3, "gesteigerter-azar": 3 };
/** Hier zählen Punkte über viele Würfe, nicht die Augen eines Wurfs. */
const MIT_PUNKTEN: readonly Wuerfelspielart[] = ["halber-azar", "gesteigerter-azar"];

/** Ein Würfelspiel zu zweit an einem Gerät oder gegen das Gerät; wer anfängt, wechselt nach jedem Spiel. */
export function Wuerfelpartie({ art, name }: { art: Wuerfelspielart; name: string }) {
  const regeln = WUERFELSPIELE[art];
  const [geraet, setGeraet] = useState<Werfer | null>(null);
  const [beginnt, setBeginnt] = useState<Werfer>("erster");
  const [stand, setStand] = useState<Wuerfelstand>(() => regeln.anfang("erster"));
  const [wurf, setWurf] = useState(0);
  const [siege, setSiege] = useState<Record<Werfer, number>>({ erster: 0, zweiter: 0 });
  const amAnfang = !stand.liegt.length;
  const einsatz = useEinsatz<Werfer>({
    spieler: SPIELER, geraet, dran: stand.dran, stand: wurf, amAnfang, sieger: stand.sieger, ertrag: stand.ertrag,
    darfNachsetzen: stand.sieger === undefined && !!regeln.nachsetzen?.(stand),
    stelltAllein: art === "panquist" ? andererWerfer(beginnt) : undefined,
    aussicht: (wer) => aussicht(regeln, stand, wer),
  });
  const sieger = einsatz.an && einsatz.aufgegeben ? andererWerfer(einsatz.aufgegeben) : stand.sieger;
  const zuEnde = sieger !== undefined;
  const ruht = einsatz.an && einsatz.ruht;
  const geraetDran = !zuEnde && !ruht && stand.dran === geraet;
  const wirf = () => {
    const neu = regeln.wirf(stand, wuerfle(stand.anzahl));
    setStand(neu);
    setWurf(wurf + 1);
    if (neu.sieger) setSiege({ ...siege, [neu.sieger]: siege[neu.sieger] + 1 });
  };
  const beginne = (wer: Werfer) => {
    if (einsatz.aufgegeben && sieger) setSiege({ ...siege, [sieger]: siege[sieger] + 1 });
    setBeginnt(wer);
    setStand(regeln.anfang(wer));
    einsatz.raeume();
  };
  useEffect(() => {
    if (!geraetDran) return;
    const uhr = setTimeout(() => { if (!(einsatz.an && einsatz.geraetSetztNach())) wirf(); }, BEDENKZEIT_MS);
    return () => clearTimeout(uhr);
    // Nach jedem Wurf beginnt die Bedenkzeit neu; alles andere liest das Gerät erst, wenn sie um ist.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [geraetDran, wurf, stand, einsatz.tisch]);

  const nenne = (wer: Werfer) => (geraet ? `${WERFER[wer]} (${wer === geraet ? "Gerät" : "du"})` : WERFER[wer]);
  const zahlenspiel = ZAHLENSPIEL[art];
  const naechster = andererWerfer(beginnt);
  return (
    <div className="spielfeld">
      <div className="tischplatte">
        <Wurftisch augen={stand.liegt} wurf={wurf} />
        {zahlenspiel && <Summenleiste wuerfel={zahlenspiel} stand={stand} />}
      </div>
      <div className="spielschritt partie">
        <div className="partiewahl">
          <Auswahl name="Gegner" className="pillen" gewaehlt={geraet} waehle={(g) => { setGeraet(g); setSiege({ erster: 0, zweiter: 0 }); beginne("erster"); }} eintraege={[{ wert: null, text: "Zu zweit" }, { wert: "zweiter" as const, text: "Gegen das Gerät" }]} />
          <Muenzwahl einsatz={einsatz} neu={() => beginne("erster")} />
        </div>
        {einsatz.an && <Muenztisch einsatz={einsatz} spieler={SPIELER} geraet={geraet} dran={stand.dran} name={nenne} />}
        <dl className="spielstand" aria-label={`Stand bei ${name}`}>
          {SPIELER.map((s) => (
            <div key={s} className={!zuEnde && stand.dran === s ? "dran" : sieger === s ? "siegt" : undefined}>
              <dt>{nenne(s)}</dt>
              <dd>{MIT_PUNKTEN.includes(art) ? <>{stand.punkte[s] ?? 0} <small>Punkte</small></> : stand.chance[s] !== undefined ? <><small>wartet auf</small> {stand.chance[s]}</> : stand.punkte[s] !== undefined ? <>{stand.punkte[s]} <small>Augen</small></> : "–"}</dd>
              <dd><small>{siege[s]} gewonnen</small></dd>
            </div>
          ))}
        </dl>
        {!ruht && <h4 aria-live="polite">{einsatz.an && einsatz.aufgegeben ? `${WERFER[einsatz.aufgegeben]} gibt auf. ${WERFER[sieger!]} gewinnt.` : stand.meldung}</h4>}
        {zuEnde
          ? <button type="button" className="knopf" onClick={() => beginne(naechster)}><RotateCcw aria-hidden /> Neues Spiel, {WERFER[naechster]} beginnt</button>
          : !ruht && <button type="button" className="knopf" disabled={geraetDran} onClick={wirf}>{geraetDran ? "Das Gerät wirft …" : `${ZAHLWORT[stand.anzahl]} Würfel werfen`}</button>}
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
