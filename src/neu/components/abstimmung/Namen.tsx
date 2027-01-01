import { useId, useState } from "react";
import { Plus, X } from "lucide-react";
import { useNamen } from "@/neu/components/Themen";

/** Die Personen einer Wahl eintragen. Mitglieder werden beim Tippen vorgeschlagen, andere Namen gehen auch. */
export function Namen({ namen, onChange, gesperrt }: { namen: string[]; onChange: (namen: string[]) => void; gesperrt?: boolean }) {
  const feld = useId();
  const [text, setText] = useState("");
  const gesucht = text.trim().toLowerCase();
  const passend = Object.values(useNamen()).filter((n) => gesucht && n.toLowerCase().includes(gesucht) && !namen.includes(n)).sort((a, b) => a.localeCompare(b, "de")).slice(0, 4);
  const dazu = (name: string) => {
    if (name && !namen.includes(name)) onChange([...namen, name]);
    setText("");
  };
  return (
    <div className="namen">
      {namen.length > 0 && <ul>{namen.map((n) => <li key={n}>{n}<button type="button" disabled={gesperrt} aria-label={`${n} entfernen`} onClick={() => onChange(namen.filter((x) => x !== n))}><X aria-hidden /></button></li>)}</ul>}
      <div className="namensfeld">
        <input id={feld} aria-label="Name" placeholder={namen.length ? "Weiterer Name" : "Name eintragen"} autoComplete="off" value={text} onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); dazu(text.trim()); } }} />
        <button type="button" aria-label="Name hinzufügen" disabled={!gesucht || gesperrt} onClick={() => dazu(text.trim())}><Plus aria-hidden /></button>
      </div>
      {passend.length > 0 && <div className="vorschlaege">{passend.map((n) => <button key={n} type="button" onClick={() => dazu(n)}>{n}</button>)}</div>}
    </div>
  );
}
