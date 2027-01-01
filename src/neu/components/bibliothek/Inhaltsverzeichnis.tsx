import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { ChevronDown } from "lucide-react";
import type { Buchkapitel } from "@/neu/hooks/useBuch";

/**
 * Das Inhaltsverzeichnis eines Bandes. Alle Kapitel stehen auf einen Blick
 * untereinander, aufgeklappt ist nur das, in dem man gerade liest.
 */
export function Inhaltsverzeichnis({ id, kapitel, aktiv, seite, onGewaehlt }: {
  id: string;
  kapitel: Buchkapitel[];
  /** Das Kapitel, in dem man gerade liest. */
  aktiv: number | null;
  /** Die Themenseite, die gerade offen ist. */
  seite?: string;
  onGewaehlt: () => void;
}) {
  const [offen, setOffen] = useState(aktiv);
  const liste = useRef<HTMLOListElement>(null);

  useEffect(() => {
    liste.current?.querySelector("[aria-current=page],[aria-current=true]")?.scrollIntoView({ block: "center" });
  }, []);

  return (
    <ol ref={liste}>
      {kapitel.map((k) => (
        <li key={k.nr}>
          <div>
            <Link to={`/intern/bibliothek/${id}#kapitel-${k.nr}`} onClick={onGewaehlt} aria-current={k.nr === aktiv ? "true" : undefined}><i>{k.nr}</i><b>{k.titel}</b></Link>
            {k.themen.length > 0 && (
              <button type="button" aria-expanded={offen === k.nr} aria-label={`Seiten von Kapitel ${k.nr}`} onClick={() => setOffen(offen === k.nr ? null : k.nr)}>
                <ChevronDown aria-hidden strokeWidth={1.7} />
              </button>
            )}
          </div>
          {offen === k.nr && (
            <ul>
              {k.themen.map((t) => (
                <li key={t.id} className={k.themen.some((e) => e.id === t.parent_id) ? "tiefer" : ""}>
                  <Link to={`/intern/bibliothek/thema/${t.id}`} onClick={onGewaehlt} aria-current={t.id === seite ? "page" : undefined}>{t.title}</Link>
                </li>
              ))}
            </ul>
          )}
        </li>
      ))}
    </ol>
  );
}
