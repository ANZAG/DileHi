import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { Check, X } from "lucide-react";
import { Text } from "@/components/bibliothek/Bausteine";
import { Checkbox } from "@/components/ui/checkbox";
import { useBildAdresse } from "@/hooks/useBibliothek";
import { gleitend } from "@/neu/hooks/useNaehe";
import { URTEIL, type Auslagedaten, type Auslagestueck, type Listenzeile } from "@/lib/bibliothekKapitel";

/** Was jemand von der Liste schon hat; Auslage und Liste teilen es sich. */
export interface Haken {
  hat: (name: string) => boolean;
  setze: (name: string, an: boolean) => void;
  vergiss: () => void;
}

interface AuslageProps {
  auslage: Auslagedaten;
  liste: Listenzeile[];
  haken: Haken;
  nummern: ReadonlyMap<string, number>;
  /** Zieht die Figur bis zu diesem Stück an; fehlt, wenn das Kapitel keine Figur hat. */
  zeigeAmModell?: (stueck: string) => void;
}

/** So viele Stücke legen sich nacheinander hin; alle späteren zusammen mit dem letzten, sonst läge der Tisch zu lange halb leer. */
const HINTEREINANDER = 20;

const lage = ([x, y, breit, dreh]: Auslagestueck["breit"], hoehe: number, vor: string) => ({
  [`--${vor}x`]: `${x / 10}%`, [`--${vor}y`]: `${(y / hoehe) * 100}%`, [`--${vor}b`]: `${breit / 10}%`, [`--${vor}w`]: `${dreh}deg`,
});

/** Die Ausrüstung auf einem Tisch. Antippen hebt ein Stück an und erklärt es auf einem Schild. */
export function Auslage({ auslage, liste, haken, nummern, zeigeAmModell }: AuslageProps) {
  const [offen, setOffen] = useState<string | null>(null);
  const tisch = useRef<HTMLDivElement>(null);
  const stueck = auslage.stuecke.find((s) => s.id === offen);
  const zeile = (s: Auslagestueck) => (s.zeile ? liste[s.zeile - 1] : undefined);
  const schliesse = () => {
    setOffen(null);
    tisch.current?.querySelector<HTMLElement>("[aria-pressed=true]")?.focus({ preventScroll: true });
  };
  const daneben = (e: React.MouseEvent) => { if (!(e.target as HTMLElement).closest("button, .schild")) setOffen(null); };

  return (
    <div className="tisch" ref={tisch} onClick={daneben} onKeyDown={(e) => { if (e.key === "Escape" && offen) schliesse(); }}>
      <div
        className={`flaeche-tisch ${offen ? "wahl" : ""}`}
        style={{ "--breit": `1000 / ${auslage.hoehe.breit}`, "--schmal": `1000 / ${auslage.hoehe.schmal}` } as React.CSSProperties}
      >
        {auslage.stuecke.map((s, i) => {
          const name = zeile(s)?.name;
          const da = !!name && haken.hat(name);
          return (
            <button
              key={s.id}
              type="button"
              aria-pressed={s.id === offen}
              aria-label={da ? `${s.name}, hast du schon` : s.name}
              style={{ ...lage(s.breit, auslage.hoehe.breit, ""), ...lage(s.schmal, auslage.hoehe.schmal, "s"), "--i": Math.min(i, HINTEREINANDER) } as React.CSSProperties}
              onClick={() => setOffen(s.id === offen ? null : s.id)}
            >
              <Stueckbild pfad={s.bild} />
              {da && <span className="habe"><Check aria-hidden strokeWidth={2.4} /></span>}
            </button>
          );
        })}
      </div>
      <div className="halter">
        {stueck && (
          <Schild key={stueck.id} stueck={stueck} zeile={zeile(stueck)} haken={haken} nummern={nummern} schliesse={schliesse} zeigeAmModell={zeigeAmModell} links={stueck.breit[0] > 540 && stueck.breit[1] > 270} />
        )}
      </div>
    </div>
  );
}

function Stueckbild({ pfad }: { pfad: string }) {
  const adresse = useBildAdresse(pfad, "vorschau");
  const src = adresse?.preview ?? adresse?.full;
  return src ? <img src={src} alt="" loading="lazy" decoding="async" /> : null;
}

function Schild({ stueck, zeile, haken, nummern, schliesse, zeigeAmModell, links }: {
  stueck: Auslagestueck;
  zeile: Listenzeile | undefined;
  haken: Haken;
  nummern: ReadonlyMap<string, number>;
  schliesse: () => void;
  zeigeAmModell?: (stueck: string) => void;
  /** Das Schild weicht auf die linke Seite aus, damit es sein Stück nicht verdeckt. */
  links: boolean;
}) {
  const schild = useRef<HTMLDivElement>(null);
  useEffect(() => {
    // Auf dem Handy liegt das Schild unten über die ganze Breite; das Stück rückt darüber.
    const hoehe = schild.current?.offsetHeight ?? 0;
    const knopf = schild.current?.closest(".tisch")?.querySelector("[aria-pressed=true]");
    const zuviel = (knopf?.getBoundingClientRect().bottom ?? 0) + 30 - (innerHeight - hoehe - 90);
    if (innerWidth <= 760 && zuviel > 0) scrollBy({ top: zuviel, behavior: gleitend() });
  }, []);
  return (
    <div ref={schild} className={`schild ${links ? "links" : ""}`} role="status">
      <button type="button" className="zu" aria-label="Schließen" onClick={schliesse}><X aria-hidden strokeWidth={1.7} /></button>
      <h4>{stueck.name}</h4>
      {stueck.urteil && <p className="urteil" data-urteil={stueck.urteil}><i className="zeichen" aria-hidden />{URTEIL[stueck.urteil]}</p>}
      <Text inhalt={stueck.text} lesetext nummern={nummern} />
      <div className="tun">
        {zeile && <label><Checkbox checked={haken.hat(zeile.name)} onCheckedChange={(an) => haken.setze(zeile.name, an === true)} />Habe ich</label>}
        {stueck.figur && zeigeAmModell && <button type="button" className="weg" onClick={() => zeigeAmModell(stueck.figur!)}>Am Modell ansehen</button>}
      </div>
    </div>
  );
}

/** Die Liste zum Abhaken; der Browser merkt sich, was schon da ist. */
export function Packliste({ liste, haken, zeigeAmModell }: Pick<AuslageProps, "liste" | "haken" | "zeigeAmModell">) {
  const da = liste.filter((z) => haken.hat(z.name)).length;
  return (
    <div className="packliste">
      <p className="stand" aria-live="polite">
        {da ? `${da} von ${liste.length} hast du schon.` : `0 von ${liste.length} hast du schon.`}
        {da > 0 && <button type="button" className="weg" onClick={haken.vergiss}>Alle Haken entfernen</button>}
      </p>
      <ul>
        {liste.map((z) => (
          <li key={z.name}>
            <label>
              <Checkbox checked={haken.hat(z.name)} onCheckedChange={(an) => haken.setze(z.name, an === true)} />
              <span><b>{z.name}</b>{z.text && <small>{z.text}</small>}</span>
            </label>
            {z.ziel && <Link className="weg" to={z.ziel} aria-label={`${z.name}: im Text nachlesen`}>Nachlesen</Link>}
            {z.figur && zeigeAmModell && <button type="button" className="weg" aria-label={`${z.name} am Modell ansehen`} onClick={() => zeigeAmModell(z.figur!)}>Ansehen</button>}
          </li>
        ))}
      </ul>
    </div>
  );
}
