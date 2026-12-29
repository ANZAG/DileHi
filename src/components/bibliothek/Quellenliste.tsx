import { Link } from "react-router-dom";
import type { ReactNode } from "react";
import { RechteAbzeichen } from "@/components/bibliothek/Bausteine";
import type { Quelle } from "@/lib/bibliothek";

/** Quellen als Liste, jede mit Art, Jahr, Kennung und Rechtsstatus. */
export function Quellenliste({ quellen, fundstellen }: {
  quellen: Quelle[];
  /** Was hinter dem Rechtsstatus steht, etwa wie oft die Quelle zitiert ist. */
  fundstellen: (quelle: Quelle) => ReactNode;
}) {
  return (
    <ul className="divide-y rounded-lg border bg-card">
      {quellen.map((q) => (
        <li key={q.id}>
          <Link to={`/intern/bibliothek/quelle/${q.id}`} className="block px-3 py-2.5 hover:bg-muted/60">
            <span className="block">{q.title}</span>
            <span className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
              {[q.kind, q.year].filter(Boolean).join(", ")}
              <span className="font-mono">{q.id}</span>
              <RechteAbzeichen rechte={q.rights_status} />
              <span>{fundstellen(q)}</span>
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
