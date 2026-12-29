import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter,
  AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger,
} from "@/components/ui/alert-dialog";

interface Props {
  titel: string;
  /** Was dabei verloren geht oder bestehen bleibt. */
  children: React.ReactNode;
  bestaetigen?: string;
  beschaeftigt?: boolean;
  onBestaetigen: () => void;
  /** Knopf, der das Fenster öffnet. Ohne ihn steuert der Aufrufer es über `offen`. */
  ausloeser?: React.ReactNode;
  offen?: boolean;
  onSchliessen?: () => void;
}

/**
 * Fenster vor einem Schritt, der sich nicht zurücknehmen lässt. Es hält auf;
 * für kleine Rückfragen in der Zeile gibt es `Rueckfrage`.
 */
export function Sicherheitsfrage({
  titel, children, bestaetigen = "Endgültig löschen", beschaeftigt = false, onBestaetigen, ausloeser, offen, onSchliessen,
}: Props) {
  return (
    <AlertDialog open={offen} onOpenChange={onSchliessen && ((auf) => { if (!auf) onSchliessen(); })}>
      {ausloeser && <AlertDialogTrigger asChild>{ausloeser}</AlertDialogTrigger>}
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{titel}</AlertDialogTitle>
          <AlertDialogDescription>{children}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Abbrechen</AlertDialogCancel>
          <AlertDialogAction
            className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            disabled={beschaeftigt}
            onClick={onBestaetigen}
          >
            {bestaetigen}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
