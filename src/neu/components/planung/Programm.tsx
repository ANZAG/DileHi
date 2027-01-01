import { useState, type FormEvent } from "react";
import { Plus } from "lucide-react";
import { Abschnitt, Namen } from "@/neu/components/anmeldung/Dashboard";
import { Loeschzeile } from "./Bausteine";
import type { Programmpunkt } from "./planung";

/** Programmpunkte nach Uhrzeit, jeder mit der Person, die ihn übernimmt. */
export default function Programm({ punkte, stelltAus, onChange }: {
  punkte: Programmpunkt[];
  stelltAus: { name: string; zusatz?: string }[];
  /** Ohne Angabe nur Anzeige. */
  onChange?: (punkte: Programmpunkt[]) => void;
}) {
  const [neu, setNeu] = useState<Programmpunkt>({ point: "", person: "", zeit: "" });
  const dazu = (e: FormEvent) => {
    e.preventDefault();
    if (!neu.point.trim()) return;
    onChange?.([...punkte, { point: neu.point.trim(), person: neu.person.trim(), zeit: neu.zeit?.trim() || undefined }]);
    setNeu({ point: "", person: "", zeit: "" });
  };
  const aendere = (i: number, was: Partial<Programmpunkt>) => onChange?.(punkte.map((p, n) => (n === i ? { ...p, ...was } : p)));
  return (
    <>
      <Abschnitt titel="Programmpunkte">
        <ul className="programm">
          {punkte.map((p, i) => (
            <Loeschzeile key={`${p.point}-${i}`} was={p.point} onWeg={onChange && (() => onChange(punkte.filter((_, n) => n !== i)))}>{(papierkorb) => <>
              <p><b>{p.point}</b>{p.zeit && <small>{p.zeit}</small>}</p>
              {onChange
                ? <input defaultValue={p.person} aria-label={`Wer übernimmt „${p.point}“?`} placeholder="Wer übernimmt das?" onBlur={(e) => e.target.value.trim() !== p.person && aendere(i, { person: e.target.value.trim() })} />
                : <span>{p.person || "Noch niemand"}</span>}
              {papierkorb}
            </>}</Loeschzeile>
          ))}
        </ul>
        {onChange && (
          <form className="aufgabe-neu programm-neu" onSubmit={dazu}>
            <input value={neu.point} onChange={(e) => setNeu({ ...neu, point: e.target.value })} aria-label="Neuer Programmpunkt" placeholder="Was zeigen wir?" />
            <input value={neu.zeit} onChange={(e) => setNeu({ ...neu, zeit: e.target.value })} aria-label="Wann" placeholder="Wann?" />
            <button type="submit" className="rund" aria-label="Programmpunkt hinzufügen" disabled={!neu.point.trim()}><Plus size={20} /></button>
          </form>
        )}
      </Abschnitt>
      <Namen titel="Stellen etwas aus" namen={stelltAus} />
    </>
  );
}
