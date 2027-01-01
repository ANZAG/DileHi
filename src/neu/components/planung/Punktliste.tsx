import type { ReactNode } from "react";
import { Check, ChevronRight } from "lucide-react";
import { Zustaendig, type Mitglied } from "./Bausteine";
import type { Punkt } from "./punkte";

/** Ring um ein Symbol oder eine Zahl; die Füllung sagt, wie weit etwas ist. */
export function Ring({ anteil, children }: { anteil: number; children: ReactNode }) {
  return (
    <span className="dashring">
      <svg viewBox="0 0 100 100" aria-hidden="true">
        <circle cx="50" cy="50" r="44" />
        {anteil > 0 && <circle cx="50" cy="50" r="44" pathLength={1} strokeDasharray={`${anteil} 1`} transform="rotate(-90 50 50)" className="voll" />}
      </svg>
      {children}
    </span>
  );
}

/** Rechts in der Zeile: was fehlt, sonst wie viel noch zu tun ist, sonst ein Haken. */
function Stand({ punkt, aufgaben }: { punkt: Punkt; aufgaben: number }) {
  if (punkt.fehlt && punkt.offen) return <span className="fehltmarke">{punkt.offen}</span>;
  if (punkt.fehlt) return <span className="fehltmarke">{punkt.fehlt} {punkt.fehlt === 1 ? "fehlt" : "fehlen"}</span>;
  if (aufgaben > 0) return <span className="fehltmarke leise">{aufgaben} offen</span>;
  if (punkt.offen) return <span className="fehltmarke leise">{punkt.offen}</span>;
  return punkt.anteil >= 1 ? <span className="reichtmarke" aria-label="steht"><Check size={20} aria-hidden /></span> : <span />;
}

/** Punkte als Zeilen mit Stand und zuständiger Person; ein Tipp öffnet die Seite dahinter. */
export default function Punktliste({ punkte, vorlaeufig, wer, mitglieder, ich, onWer, oeffne, offeneAufgaben }: {
  punkte: Punkt[];
  vorlaeufig?: boolean;
  wer: Record<string, string>;
  mitglieder: Mitglied[];
  ich?: string;
  /** Ohne Angabe nur Anzeige. */
  onWer?: (punkt: string, id: string | undefined) => void;
  oeffne: (id: string) => void;
  offeneAufgaben?: (punkt: string) => number;
}) {
  return (
    <ul className={`planpunkte${vorlaeufig ? " vorlaeufig" : ""}`}>
      {punkte.map((p) => (
        <li key={p.id}>
          <button type="button" className="planpunkt" onClick={() => oeffne(p.id)}>
            <Ring anteil={p.anteil}><p.bild size={20} strokeWidth={1.7} aria-hidden /></Ring>
            <span><b>{p.name}</b><small>{p.stand}</small></span>
          </button>
          {onWer || wer[p.id]
            ? <Zustaendig wer={wer[p.id]} mitglieder={mitglieder} ich={ich} wofuer={p.name} onWahl={onWer && ((id) => onWer(p.id, id))} />
            : <span />}
          <Stand punkt={p} aufgaben={offeneAufgaben?.(p.id) ?? 0} />
          <ChevronRight size={20} aria-hidden />
        </li>
      ))}
    </ul>
  );
}
