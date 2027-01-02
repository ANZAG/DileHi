import { useState } from "react";
import { Link } from "react-router-dom";
import { ArrowLeft, ChevronRight, MoreHorizontal, type LucideIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { TourKnopf } from "@/components/onboarding/NeuHier";
import { ZurLesestelle } from "@/components/bibliothek/ZurLesestelle";
import { FehlendesRecht } from "./FehlendesRecht";
import type { Rueckweg } from "@/lib/lesestelle";
import { NEUE_ANSICHT } from "@/lib/neueAnsicht";
import { pfadZu, type Krume } from "@/lib/seitenpfad";
import { Seitenkopf as NeuerSeitenkopf } from "@/neu/components/intern/Seitenkopf";

export type { Krume };

/** Eine Handlung im „Mehr“-Menü des Seitenkopfs. */
export interface Seitenaktion {
  label: string;
  icon?: LucideIcon;
  /** Entweder ein Ziel … */
  to?: string;
  /** … oder etwas, das beim Antippen geschieht. */
  onSelect?: () => void;
  disabled?: boolean;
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
  /** Die Seite liest ein Gast ohne Konto: Der Pfad beginnt nicht beim Mitgliederbereich. */
  gast?: boolean;
  /** Der Weg zurück an die Stelle im Buch, von der man kam. */
  rueckweg?: Rueckweg | null;
  className?: string;
}

/**
 * Der Kopf jeder Seite im Mitgliederbereich: Pfad, Titel, Untertitel, eine
 * Hauptaktion und bei Bedarf ein „Mehr“-Menü.
 *
 * Auf dem Rechner steht der ganze Pfad, auf dem Handy nur der Weg eine Stufe
 * hinauf – für den ganzen Pfad ist dort kein Platz, und zurück will man fast
 * immer genau eine Stufe. Fehlt ein Recht, sagt der Kopf welches, statt die
 * Seite leer oder stumm umgeleitet zu lassen.
 */
export function Seitenkopf(props: SeitenkopfProps) {
  if (NEUE_ANSICHT) return <NeuerSeitenkopf {...props} />;
  return <BisherigerSeitenkopf {...props} />;
}

function BisherigerSeitenkopf({
  krumen = [], titel, untertitel, aktion, weitere = [], tour, fehlendesRecht, gast, rueckweg, className = "",
}: SeitenkopfProps) {
  const { pfad, eltern } = pfadZu(krumen, titel, gast);

  return (
    <header className={`mb-6 ${className}`}>
      {rueckweg && <p className="mb-2 text-sm"><ZurLesestelle weg={rueckweg} className="inline-flex min-h-6 items-center gap-1 text-primary hover:underline" /></p>}
      {eltern && (
        <nav aria-label="Pfad" className="mb-4 text-sm text-muted-foreground">
          <Link to={eltern.to!} className="inline-flex min-h-6 items-center gap-1 hover:text-foreground sm:hidden">
            <ArrowLeft size={16} aria-hidden /> {eltern.label}
          </Link>
          <ol className="hidden sm:flex flex-wrap items-center gap-x-1 gap-y-0.5 min-w-0">
            {pfad.map((k, i) => (
              <li key={`${k.label}-${i}`} className="inline-flex items-center gap-1 min-w-0">
                {i > 0 && <ChevronRight size={14} className="shrink-0 opacity-60" aria-hidden />}
                {k.to ? (
                  <Link to={k.to} className="inline-block py-0.5 hover:text-foreground hover:underline truncate max-w-[16rem]">{k.label}</Link>
                ) : (
                  <span aria-current="page" className="text-foreground truncate max-w-[20rem]">{k.label}</span>
                )}
              </li>
            ))}
          </ol>
        </nav>
      )}

      {fehlendesRecht ? (
        <FehlendesRecht recht={fehlendesRecht} titel={titel} />
      ) : (
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-1 flex-wrap min-w-0">
              <h1 className="font-serif text-2xl sm:text-3xl font-bold leading-tight py-1 break-words min-w-0">{titel}</h1>
              {tour && <TourKnopf tour={tour} />}
            </div>
            {untertitel && <div className="text-sm text-muted-foreground mt-1">{untertitel}</div>}
          </div>
          {(aktion || weitere.length > 0) && (
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {aktion}
              {weitere.length > 0 && <MehrMenue aktionen={weitere} />}
            </div>
          )}
        </div>
      )}
    </header>
  );
}

function MehrMenue({ aktionen }: { aktionen: Seitenaktion[] }) {
  const [offen, setOffen] = useState(false);
  const zeile = "flex w-full items-center gap-2 rounded px-2 py-1.5 text-left text-sm hover:bg-muted disabled:pointer-events-none disabled:opacity-50";

  return (
    <Popover open={offen} onOpenChange={setOffen}>
      <PopoverTrigger asChild>
        <Button variant="outline" size="sm" aria-haspopup="true">
          <MoreHorizontal size={15} aria-hidden /> Mehr
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-56 p-1">
        <ul>
          {aktionen.map((a) => (
            <li key={a.label}>
              {a.to && !a.disabled ? (
                <Link to={a.to} className={zeile} onClick={() => setOffen(false)}>
                  {a.icon && <a.icon size={15} aria-hidden />} {a.label}
                </Link>
              ) : (
                <button
                  type="button"
                  className={zeile}
                  disabled={a.disabled}
                  onClick={() => { setOffen(false); a.onSelect?.(); }}
                >
                  {a.icon && <a.icon size={15} aria-hidden />} {a.label}
                </button>
              )}
            </li>
          ))}
        </ul>
      </PopoverContent>
    </Popover>
  );
}
