import { useState } from "react";
import { DEBATTENTAGE } from "@/neu/components/antraege/debatte";

export type Schritt = "debatte" | "aufnehmen" | "ablehnen";

const TEXTE: Record<Schritt, { titel: string; knopf: string; feld?: string; hinweis: string }> = {
  debatte: {
    titel: "zur Debatte stellen?", knopf: "Zur Debatte stellen", feld: "Ein paar Worte zur Person",
    hinweis: `Alle Mitglieder bekommen eine Nachricht, können sich im Forum austauschen und ${DEBATTENTAGE} Tage lang abstimmen. Sie sehen nur den Namen und was du hier schreibst.`,
  },
  aufnehmen: {
    titel: "aufnehmen?", knopf: "Aufnehmen und einladen",
    hinweis: "Die Person bekommt eine Mail, legt ihr Passwort fest und kommt damit in den Mitgliederbereich.",
  },
  ablehnen: {
    titel: "ablehnen?", knopf: "Ablehnen", feld: "Interne Notiz, wenn nötig",
    hinweis: "Die Person bekommt keine automatische Nachricht. Bitte sag ihr selbst Bescheid.",
  },
};

/** Rückfrage vor dem nächsten Schritt eines Antrags, direkt in seiner Zeile. */
export function Antragsfrage({ schritt, name, laeuft, onTun, onAbbrechen }: {
  schritt: Schritt; name: string; laeuft: boolean; onTun: (text: string) => void; onAbbrechen: () => void;
}) {
  const [text, setText] = useState("");
  const { titel, knopf, feld, hinweis } = TEXTE[schritt];
  return (
    <form className="angabe-offen antrag-frage" onKeyDown={(e) => e.key === "Escape" && onAbbrechen()} onSubmit={(e) => { e.preventDefault(); onTun(text.trim()); }}>
      <h3>{name} {titel}</h3>
      <p>{hinweis}</p>
      {feld && <label><span className="feldname">{feld}</span><textarea autoFocus rows={3} value={text} onChange={(e) => setText(e.target.value)} /></label>}
      <div className="angabe-taten">
        <button type="submit" className="knopf" disabled={laeuft}>{knopf}</button>
        <button type="button" className="knopf hell" onClick={onAbbrechen}>Abbrechen</button>
      </div>
    </form>
  );
}
