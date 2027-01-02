import { useState } from "react";
import { Link } from "react-router-dom";
import { MoreHorizontal, type LucideIcon } from "lucide-react";
import { Rundknopf } from "@/neu/components/intern/Rundknopf";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";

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
  /** Ziel der Einführung; im Menü zeigt sie auf die drei Punkte, weil die Einträge erst nach dem Öffnen da sind. */
  tour?: string;
}

/**
 * Seltenere Handlungen hinter drei Punkten, im Seitenkopf und am Ende einer Zeile.
 *
 * @param name Was Vorlesehilfen ansagen; in Listen gehört der Name der Zeile hinein.
 */
export function MehrMenue({ aktionen, name = "Mehr" }: { aktionen: Seitenaktion[]; name?: string }) {
  const [offen, setOffen] = useState(false);
  return (
    <Popover open={offen} onOpenChange={setOffen}>
      <PopoverTrigger asChild>
        <Rundknopf name="Mehr" icon={MoreHorizontal} className="mehr" aria-label={name} data-tour={aktionen.find((a) => a.tour)?.tour} />
      </PopoverTrigger>
      <PopoverContent align="end" className="mehr-menue w-64 p-2">
        <ul>
          {aktionen.map((a) => (
            <li key={a.label}>
              {a.to && !a.disabled ? (
                <Link to={a.to} onClick={() => setOffen(false)}>{a.icon && <a.icon aria-hidden strokeWidth={1.7} />} {a.label}</Link>
              ) : a.datei ? (
                <a href={a.datei.href} download={a.datei.name} onClick={() => setOffen(false)}>{a.icon && <a.icon aria-hidden strokeWidth={1.7} />} {a.label}</a>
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
