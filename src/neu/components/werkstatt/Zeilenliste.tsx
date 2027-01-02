import { useEffect, useId, useRef, useState } from "react";
import { Link2, Plus, X } from "lucide-react";
import { ohneProtokoll } from "@/lib/werkstatt";
import { Grenze } from "./Textfeld";

/**
 * Eine Liste, die man Zeile für Zeile füllt. Was noch im Feld steht, gilt auch
 * ohne „Hinzufügen“, damit beim Weitergehen nichts verloren geht.
 */
export function Zeilenliste({ werte, onWechsel, label, platzhalter, art = "text", pruefe }: {
  werte: string[];
  onWechsel: (neu: string[]) => void;
  label: string;
  platzhalter: string;
  art?: "text" | "url";
  /** Liefert die Meldung, wenn eine Eingabe nicht taugt. */
  pruefe?: (wert: string) => string | null;
}) {
  const id = useId();
  const hoechstens = art === "url" ? 2000 : 300;
  const [text, setText] = useState("");
  const [fehler, setFehler] = useState<string | null>(null);
  const nimm = () => {
    const wert = text.trim();
    if (!wert) return;
    const meldung = pruefe?.(wert) ?? null;
    setFehler(meldung);
    if (meldung) return;
    if (!werte.includes(wert)) onWechsel([...werte, wert]);
    setText("");
  };
  const rest = useRef(() => {});
  rest.current = () => {
    const wert = text.trim();
    if (wert && !werte.includes(wert)) onWechsel([...werte, wert]);
  };
  // Beim Weitergehen zählt auch, was nicht taugt: In der Übersicht fällt es auf, stillschweigend verworfen nicht.
  useEffect(() => () => rest.current(), []);
  return (
    <div className="zeilenliste">
      <label htmlFor={id}>{label}</label>
      {werte.length > 0 && (
        <ul>
          {werte.map((w) => (
            <li key={w}>
              {art === "url" && <Link2 aria-hidden strokeWidth={1.7} />}
              <span>{ohneProtokoll(w)}</span>
              <button type="button" aria-label={`${w} entfernen`} onClick={() => onWechsel(werte.filter((x) => x !== w))}><X aria-hidden strokeWidth={1.7} /></button>
            </li>
          ))}
        </ul>
      )}
      <div className="neuzeile">
        <input
          id={id}
          type={art}
          inputMode={art}
          value={text}
          maxLength={hoechstens}
          placeholder={platzhalter}
          aria-invalid={!!fehler || undefined}
          aria-describedby={fehler ? `${id}f` : undefined}
          onChange={(e) => { setText(e.target.value); setFehler(null); }}
          onBlur={nimm}
          onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); nimm(); } }}
        />
        <button type="button" className="rund" aria-label="Hinzufügen" onClick={nimm}><Plus aria-hidden strokeWidth={1.7} /></button>
      </div>
      <Grenze wert={text} hoechstens={hoechstens} />
      {fehler && <p className="fehler" id={`${id}f`} role="alert">{fehler}</p>}
    </div>
  );
}
