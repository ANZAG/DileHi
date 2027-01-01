import { useId, useState, type ReactNode } from "react";
import { Loader2, Pencil } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Hilfe } from "@/components/Hilfe";
import { useToast } from "@/hooks/use-toast";
import { fehlermeldung } from "@/lib/fehlermeldung";

interface Props<T> {
  /** Kennung der Zeile; darüber öffnet der Hinweis „Es fehlt noch“ sie. */
  id: string;
  titel: string;
  /** Was gerade eingetragen ist; leer zeigt „Noch leer“. */
  wert: ReactNode;
  /** Ausgangsstand beim Öffnen. */
  stand: T;
  felder: (entwurf: T, setze: (teil: Partial<T>) => void) => ReactNode;
  /** Speichert nur diese Zeile. Ein Fehler lässt sie offen. */
  onSpeichern: (entwurf: T) => Promise<void>;
  hilfe?: string;
  offen: string | null;
  setOffen: (id: string | null) => void;
}

/**
 * Eine Angabe im Profil: Bezeichnung, Wert, Stift. Der Tipp öffnet nur diese
 * eine Angabe, und sie wird für sich gespeichert.
 */
export default function Zeile<T extends object>({ id, titel, wert, stand, felder, onSpeichern, hilfe, offen, setOffen }: Props<T>) {
  const { toast } = useToast();
  const [entwurf, setEntwurf] = useState<T | null>(null);
  const [speichert, setSpeichert] = useState(false);
  const formId = useId();
  const auf = offen === id;
  const werte = entwurf ?? stand;

  const schliessen = () => { setEntwurf(null); setOffen(null); };
  const speichern = async () => {
    setSpeichert(true);
    try {
      await onSpeichern(werte);
      schliessen();
    } catch (err) {
      toast({ title: "Nicht gespeichert", description: fehlermeldung(err), variant: "destructive" });
    }
    setSpeichert(false);
  };

  if (!auf) {
    return (
      <button type="button" className="angabe" data-angabe={id} onClick={() => { setEntwurf(null); setOffen(id); }}>
        <span>{titel}</span>
        {wert ? <b>{wert}</b> : <b className="nochleer">Noch leer</b>}
        <Pencil size={18} aria-hidden /><span className="sr-only">ändern</span>
      </button>
    );
  }
  return (
    <form
      className="angabe-offen" data-angabe={id} aria-labelledby={formId}
      onSubmit={(e) => { e.preventDefault(); speichern(); }}
      onKeyDown={(e) => { if (e.key === "Escape") schliessen(); }}
    >
      <h3 id={formId}>{titel}{hilfe && <Hilfe k={hilfe} />}</h3>
      <div className="angabe-felder">{felder(werte, (teil) => setEntwurf({ ...werte, ...teil }))}</div>
      <div className="angabe-taten">
        <Button type="submit" disabled={speichert}>{speichert && <Loader2 size={16} className="animate-spin" />}Speichern</Button>
        <Button type="button" variant="outline" onClick={schliessen}>Abbrechen</Button>
      </div>
    </form>
  );
}

/** Eine Angabe, die nur zum Lesen da ist, mit dem Grund rechts. */
export function LeseZeile({ titel, wert, zusatz }: { titel: string; wert: ReactNode; zusatz?: ReactNode }) {
  return <div className="angabe fest"><span>{titel}</span><b>{wert}</b>{zusatz && <small>{zusatz}</small>}</div>;
}
