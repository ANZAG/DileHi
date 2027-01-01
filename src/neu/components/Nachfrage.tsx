import HalteKnopf from "@/components/ui/HalteKnopf";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";

/** Rückfrage in einem eigenen Fenster, wo auf der Seite kein Platz für sie ist. */
export function Nachfrage({ frage, hinweis, ja, beschaeftigt, halten, onJa, onNein }: {
  frage: string;
  hinweis: string;
  /** Aufschrift des Knopfs, der es tut. */
  ja: string;
  beschaeftigt?: boolean;
  /** Für alles, was sich nicht zurückholen lässt: Der Knopf muss gehalten werden. */
  halten?: boolean;
  onJa: () => void;
  onNein: () => void;
}) {
  return (
    <Dialog open onOpenChange={(offen) => !offen && onNein()}>
      <DialogContent className="nachfrage">
        <DialogTitle>{frage}</DialogTitle>
        <DialogDescription>{hinweis}</DialogDescription>
        <div>
          <button type="button" className="neben" onClick={onNein}>Abbrechen</button>
          {halten ? <HalteKnopf was={ja} disabled={beschaeftigt} onGehalten={onJa} /> : <button type="button" className="haupt" disabled={beschaeftigt} onClick={onJa}>{ja}</button>}
        </div>
      </DialogContent>
    </Dialog>
  );
}
