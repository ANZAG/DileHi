import { useId, useState, type ReactNode } from "react";
import { Minus, Plus } from "lucide-react";

/** Eine Zeile mit Plus: Zugeklappt sagt sie, was gerade gilt; aufgeklappt lässt es sich ändern. */
export default function Aufklapper({ titel, inhalt, children, offen: anfangs = false }: {
  titel: string;
  /** Kurzfassung des Inhalts, solange zugeklappt. */
  inhalt?: ReactNode;
  children: ReactNode;
  offen?: boolean;
}) {
  const [offen, setOffen] = useState(anfangs);
  const id = useId();
  return (
    <section className={`aufklapper${offen ? " offen" : ""}`}>
      <button type="button" aria-expanded={offen} aria-controls={id} onClick={() => setOffen(!offen)}>
        <b>{titel}</b>{!offen && inhalt && <small>{inhalt}</small>}
        {offen ? <Minus size={20} aria-hidden /> : <Plus size={20} aria-hidden />}
      </button>
      {offen && <div id={id}>{children}</div>}
    </section>
  );
}
