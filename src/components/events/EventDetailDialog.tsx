import { Globe } from "lucide-react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import type { TerminAktionen } from "./types";
import EventBody from "./EventBody";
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
  selectedEvent, onClose, eventAttendees, isAttending, hasDeclined, canEdit,
  formatTimeDisplay, openEdit, deleteEvent, toggleRSVP, declineEvent, toggleRSVPPending,
  getFormForEvent, getThreadForEvent, hasSubmittedForm,
}: Props) {
  return (
    <Dialog open={!!selectedEvent} onOpenChange={() => onClose()}>
      <DialogContent>
        {selectedEvent && (
          <>
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2">
                {selectedEvent.title}
                {selectedEvent.is_public && (
                  <Globe size={14} className="text-primary opacity-70 shrink-0" aria-label="Öffentlich" />
                )}
              </DialogTitle>
            </DialogHeader>
            <EventBody
              variant="dialog"
              ev={selectedEvent}
              attendees={eventAttendees(selectedEvent.id)}
              attending={isAttending(selectedEvent.id)}
              declined={hasDeclined(selectedEvent.id)}
              canEdit={canEdit(selectedEvent)}
              formatTimeDisplay={formatTimeDisplay}
              // Bearbeiten und Löschen öffnen einen eigenen Dialog – dieser
              // muss vorher zu, sonst liegen zwei Fenster übereinander.
              openEdit={(ev) => { onClose(); openEdit(ev); }}
              deleteEvent={(id) => { onClose(); deleteEvent(id); }}
              toggleRSVP={toggleRSVP}
              declineEvent={declineEvent}
              toggleRSVPPending={toggleRSVPPending}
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
