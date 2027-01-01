import { useState } from "react";
import { Link } from "react-router-dom";
import { ChevronLeft, MoreHorizontal, type LucideIcon } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { TourKnopf } from "@/components/onboarding/NeuHier";
import { FehlendesRecht } from "@/components/intern/FehlendesRecht";
import { pfadZu, type Krume } from "@/lib/seitenpfad";

export type { Krume };

/** Eine Handlung im „Mehr“-Menü des Seitenkopfs. */
export interface Seitenaktion {
  label: string;
  icon?: LucideIcon;
  /** Entweder ein Ziel … */
  to?: string;
  /** … eine Datei zum Herunterladen … */
  datei?: { href: string; name: string };
  /** … oder etwas, das beim Antippen geschieht. */
  onSelect?: () => void;
  disabled?: boolean;
  /** Ziel der Einführung. */
  tour?: string;
}

export interface SeitenkopfProps {
  /**
   * Der Pfad unterhalb des Mitgliederbereichs, der selbst immer vorne steht.
   * Hat die letzte Krume ein Ziel, kommt der Titel als aktuelle Seite dazu.
   */
  krumen?: Krume[];
  titel: React.ReactNode;
  untertitel?: React.ReactNode;
  /** Die eine Hauptaktion der Seite, meist ein Knopf oder ein Dialog mit Knopf. */
  aktion?: React.ReactNode;
  /** Seltenere Handlungen; sie stehen gesammelt hinter „Mehr“. */
  weitere?: Seitenaktion[];
  /** Bereich der Einführung; zeigt das Fragezeichen hinter dem Titel. */
  tour?: string;
  /**
   * Das Recht, das für die Seite fehlt; bei mehreren hätte eines genügt. Dann
   * steht statt Titel und Aktionen die Auskunft dazu; den Inhalt darunter
   * lässt die Seite dann weg.
   */
  fehlendesRecht?: string | string[];
  /** Die Seite liest ein Gast ohne Konto: Zum Mitgliederbereich führt dann kein Weg zurück. */
  gast?: boolean;
  className?: string;
}

/** Bis zu so viele Handlungen stehen als Symbol im Kopf, weitere hinter „Mehr“. */
const SYMBOLE = 3;

/**
 * Der Kopf jeder Seite im Mitgliederbereich: Titel, eine Hauptaktion und die
 * selteneren Handlungen als Symbole in derselben Zeile.
 *
 * Einen Pfad gibt es nicht, weil die Leiste daneben zeigt, wo man ist. Eine
 * Ebene tiefer steht darüber der Weg zurück, auf dem Handy immer: Dort fehlt
 * die Leiste. Fehlt ein Recht, sagt der Kopf welches, statt die Seite leer
 * oder stumm umgeleitet zu lassen.
 */
export function Seitenkopf({
  krumen = [], titel, untertitel, aktion, weitere = [], tour, fehlendesRecht, gast, className = "",
}: SeitenkopfProps) {
  const { eltern } = pfadZu(krumen, titel, gast);
  const oben = eltern?.to === "/intern";
  const offen = weitere.length > SYMBOLE ? weitere.slice(0, SYMBOLE - 1) : weitere;
  const rest = weitere.slice(offen.length);

  return (
    <header className={`kopf ${className}`}>
      {eltern && <Link to={eltern.to!} className={`zurueck ${oben ? "nur-handy" : ""}`}><ChevronLeft aria-hidden strokeWidth={1.7} />{oben ? "Übersicht" : eltern.label}</Link>}
      {fehlendesRecht ? (
        <FehlendesRecht recht={fehlendesRecht} titel={titel} />
      ) : (
        <div className="zeile-kopf">
          <h1>{titel}</h1>
          {tour && <TourKnopf tour={tour} />}
          {(aktion || weitere.length > 0) && (
            <div className="taten">
              {offen.map((a) => <Symbolknopf key={a.label} {...a} />)}
              {rest.length > 0 && <MehrMenue aktionen={rest} />}
              {aktion}
            </div>
          )}
          {untertitel && <div className="unter">{untertitel}</div>}
        </div>
      )}
    </header>
  );
}

/** Eine seltenere Handlung als rundes Symbol; der Name erscheint beim Zeigen. */
function Symbolknopf({ label, icon: Bild = MoreHorizontal, to, datei, onSelect, disabled, tour }: Seitenaktion) {
  const teil = { className: "rund", "data-name": label, "data-tour": tour, "aria-label": label };
  const bild = <Bild aria-hidden strokeWidth={1.7} />;
  if (datei) return <a href={datei.href} download={datei.name} {...teil}>{bild}</a>;
  if (to && !disabled) return <Link to={to} {...teil}>{bild}</Link>;
  return <button type="button" disabled={disabled} onClick={onSelect} {...teil}>{bild}</button>;
}

function MehrMenue({ aktionen }: { aktionen: Seitenaktion[] }) {
  const [offen, setOffen] = useState(false);
  return (
    <Popover open={offen} onOpenChange={setOffen}>
      <PopoverTrigger asChild>
        <button type="button" className="rund" data-name="Mehr" aria-label="Mehr"><MoreHorizontal aria-hidden strokeWidth={1.7} /></button>
      </PopoverTrigger>
      <PopoverContent align="end" className="mehr-menue w-64 p-2">
        <ul>
          {aktionen.map((a) => (
            <li key={a.label}>
              {a.to && !a.disabled ? (
                <Link to={a.to} onClick={() => setOffen(false)}>{a.icon && <a.icon aria-hidden strokeWidth={1.7} />} {a.label}</Link>
              ) : (
                <button type="button" disabled={a.disabled} onClick={() => { setOffen(false); a.onSelect?.(); }}>{a.icon && <a.icon aria-hidden strokeWidth={1.7} />} {a.label}</button>
              )}
            </li>
          ))}
        </ul>
      </PopoverContent>
    </Popover>
  );
}
