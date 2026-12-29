import { useState, type ReactNode } from "react";
import { Loader2, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Rueckfrage } from "@/components/ui/rueckfrage";

interface Loeschen {
  frage: ReactNode;
  hinweis?: ReactNode;
  laeuft: boolean;
  onLoeschen: () => void;
}

/** Die Knöpfe unter einem Formular: speichern, abbrechen und bei Bedarf löschen. */
export function Formularfuss({ beschriftung = "Speichern", bereit, laeuft, onSpeichern, onAbbrechen, loeschen }: {
  beschriftung?: string;
  /** Sind alle nötigen Angaben da? */
  bereit: boolean;
  laeuft: boolean;
  onSpeichern: () => void;
  onAbbrechen: () => void;
  /** Nur bei Einträgen, die es schon gibt. */
  loeschen?: Loeschen;
}) {
  const [fragt, setFragt] = useState(false);
  return (
    <>
      <div className="flex flex-wrap gap-2">
        <Button size="sm" onClick={onSpeichern} disabled={!bereit || laeuft}>
          {laeuft && <Loader2 size={14} className="mr-1 animate-spin" />} {beschriftung}
        </Button>
        <Button size="sm" variant="outline" onClick={onAbbrechen}>Abbrechen</Button>
        {loeschen && (
          <Button
            size="sm"
            variant="ghost"
            className="ml-auto text-destructive"
            aria-expanded={fragt}
            onClick={() => setFragt(!fragt)}
          >
            <Trash2 size={14} className="mr-1" /> Löschen
          </Button>
        )}
      </div>
      {loeschen && fragt && (
        <Rueckfrage
          className="border-t pt-3"
          frage={loeschen.frage}
          hinweis={loeschen.hinweis}
          beschaeftigt={loeschen.laeuft}
          onBestaetigen={() => { setFragt(false); loeschen.onLoeschen(); }}
          onAbbrechen={() => setFragt(false)}
        />
      )}
    </>
  );
}
