import { Link } from "react-router-dom";
import { ChevronLeft, MoreHorizontal } from "lucide-react";
import { TourKnopf } from "@/components/onboarding/NeuHier";
import { FehlendesRecht } from "@/components/intern/FehlendesRecht";
import { ZurLesestelle } from "@/components/bibliothek/ZurLesestelle";
import type { Rueckweg } from "@/lib/lesestelle";
import { MehrMenue, type Seitenaktion } from "@/neu/components/intern/MehrMenue";
import { Rundknopf } from "@/neu/components/intern/Rundknopf";
import { pfadZu, type Krume } from "@/lib/seitenpfad";

export type { Krume, Seitenaktion };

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
  /** Seltenere Handlungen, als Symbole neben der Hauptaktion. */
  weitere?: Seitenaktion[];
  /** Legt die selteneren Handlungen mit Namen hinter „Mehr“, wo Symbole allein zu viel oder unklar wären. */
  gesammelt?: boolean;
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
  /** Der Weg zurück an die Stelle im Buch, von der man kam; steht statt der Elternseite. */
  rueckweg?: Rueckweg | null;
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
  krumen = [], titel, untertitel, aktion, weitere = [], gesammelt, tour, fehlendesRecht, gast, rueckweg, className = "",
}: SeitenkopfProps) {
  const { eltern } = pfadZu(krumen, titel, gast);
  const oben = eltern?.to === "/intern";
  const offen = gesammelt ? [] : weitere.length > SYMBOLE ? weitere.slice(0, SYMBOLE - 1) : weitere;
  const rest = weitere.slice(offen.length);

  return (
    <header className={`kopf ${className}`}>
      {rueckweg ? <ZurLesestelle weg={rueckweg} className="zurueck" /> : eltern && <Link to={eltern.to!} className={`zurueck ${oben ? "nur-handy" : ""}`}><ChevronLeft aria-hidden strokeWidth={1.7} />{oben ? "Übersicht" : eltern.label}</Link>}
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
  return <Rundknopf name={label} icon={Bild} data-tour={tour} disabled={disabled} onClick={onSelect} />;
}
