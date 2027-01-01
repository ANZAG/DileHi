import { Plus } from "lucide-react";
import { useEvents } from "@/components/events/useEvents";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useEntlastungen } from "@/neu/components/abstimmung/useEntlastungen";
import EventFormDialog from "@/neu/components/events/EventFormDialog";
import { ortZuerst } from "@/neu/components/ort/ortZuerst";
import TerminFuss from "@/neu/components/ort/TerminFuss";
import { istVersammlung, naechsterTitel } from "@/neu/components/versammlung/stand";

/**
 * Steht anstelle der nächsten Versammlung, solange kein Termin im Kalender ist.
 *
 * @param darfAnlegen Zeigt den Knopf, der das Terminfenster vorausgefüllt öffnet.
 */
export function KeineVersammlung({ darfAnlegen }: { darfAnlegen: boolean }) {
  return (
    <section className="keine-versammlung">
      <h2>Noch keine Versammlung geplant</h2>
      <p>Steht der Termin im Kalender, findest du hier die Einladung mit der Tagesordnung, deine Zusage, die Abstimmungen und danach das Protokoll.</p>
      {darfAnlegen && <Anlegen />}
    </section>
  );
}

function Anlegen() {
  const legeEntlastungenBereit = useEntlastungen();
  const ev = useEvents({ nachAnlegen: legeEntlastungenBereit });
  const beginne = () => {
    ev.openCreate();
    ev.setTitle(naechsterTitel(ev.events));
    ev.setLocation(ev.events.filter((t) => istVersammlung(t.title)).sort((a, b) => b.start_date.localeCompare(a.start_date))[0]?.location ?? "");
  };

  return (
    <>
      <Button onClick={beginne}><Plus size={18} /> Versammlung anlegen</Button>
      <Dialog open={ev.showCreate} onOpenChange={ev.setShowCreate}>
        <DialogContent className="terminfenster" onEscapeKeyDown={ortZuerst}>
          <DialogHeader><DialogTitle>Neue Versammlung</DialogTitle></DialogHeader>
          <EventFormDialog {...ev} isEdit={false} />
          <TerminFuss text="Anlegen" gesperrt={!ev.title || !ev.startDate || ev.createEvent.isPending} speichern={() => ev.createEvent.mutate()} />
        </DialogContent>
      </Dialog>
    </>
  );
}
