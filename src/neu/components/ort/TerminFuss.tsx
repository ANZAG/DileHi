import { useState } from "react";
import HalteKnopf from "@/components/ui/HalteKnopf";
import { Trash2 } from "lucide-react";

/** Fuß der Fenster zum Anlegen und Bearbeiten. Mit `loeschen` steht links das Löschen, das erst nachfragt. Abgebrochen wird über das Kreuz im Fenster. */
export default function TerminFuss({ text, gesperrt, speichern, loeschen, titel, folge = "Zusagen, Formular und Anmeldungen werden mit gelöscht. Eine Absprache bleibt im Archiv des Forums." }: {
  text: string; gesperrt: boolean; speichern: () => void; loeschen?: () => void; titel?: string;
  /** Was mit dem Löschen sonst noch geschieht. */
  folge?: string;
}) {
  const [fragt, setFragt] = useState(false);
  if (fragt && loeschen) {
    return (
      <div className="terminfuss fragt" role="alert">
        <p><b>„{titel}“ löschen?</b>{folge}</p>
        <button type="button" className="knopf hell" autoFocus onClick={() => setFragt(false)}>Behalten</button>
        <HalteKnopf onGehalten={loeschen} />
      </div>
    );
  }
  return (
    <div className="terminfuss">
      {loeschen && <button type="button" className="weg" onClick={() => setFragt(true)}><Trash2 size={17} aria-hidden />Löschen</button>}
      <button type="button" className="knopf" disabled={gesperrt} onClick={speichern}>{text}</button>
    </div>
  );
}
