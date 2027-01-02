import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import type { TerminAktionen } from "@/components/events/types";
import EventBody from "@/neu/components/events/EventBody";
import type { Event } from "@/lib/termine";

interface Props extends TerminAktionen {
  selectedEvent: Event | null;
  onClose: () => void;
}

/**
 * Der Termin aus dem Kalender – zeigt und kann dasselbe wie der aufgeklappte
 * Eintrag in der Liste.
 */
export default function EventDetailDialog({
  selectedEvent, onClose, eventAttendees, eventDeclines, isAttending, hasDeclined, canEdit,
  formatTimeDisplay, openEdit, antworte, antwortLaeuft,
  getFormForEvent, getThreadForEvent, hasSubmittedForm,
}: Props) {
  return (
    <Dialog open={!!selectedEvent} onOpenChange={() => onClose()}>
      <DialogContent className="terminfenster">
        {selectedEvent && (
          <>
            <DialogHeader>
              <DialogTitle>
                {selectedEvent.title}
              </DialogTitle>
            </DialogHeader>
            <EventBody
              ev={selectedEvent}
              attendees={eventAttendees(selectedEvent.id)}
              absagen={eventDeclines(selectedEvent.id)}
              attending={isAttending(selectedEvent.id)}
              declined={hasDeclined(selectedEvent.id)}
              canEdit={canEdit(selectedEvent)}
              formatTimeDisplay={formatTimeDisplay}
              // Bearbeiten öffnet ein eigenes Fenster; dieses muss vorher zu, sonst liegen zwei übereinander.
              openEdit={(ev) => { onClose(); openEdit(ev); }}
              antworte={antworte}
              antwortLaeuft={antwortLaeuft}
              getFormForEvent={getFormForEvent}
              getThreadForEvent={getThreadForEvent}
              hasSubmittedForm={hasSubmittedForm}
              onNavigate={onClose}
            />
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
