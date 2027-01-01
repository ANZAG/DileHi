import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { NeuHier } from "@/components/onboarding/NeuHier";
import { Seitenkopf } from "@/neu/components/intern/Seitenkopf";
import { ortZuerst } from "@/neu/components/ort/ortZuerst";
import TerminFuss from "@/neu/components/ort/TerminFuss";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Plus, Download, Link as LinkIcon, Tent } from "lucide-react";
import { EINBLENDEN_SEITE } from "@/lib/einblenden";
import { parseISO } from "date-fns";
import { useEvents } from "@/components/events/useEvents";
import EventCalendar from "@/neu/components/events/EventCalendar";
import EventFormDialog from "@/neu/components/events/EventFormDialog";
import UpcomingEvents from "@/neu/components/events/UpcomingEvents";
import EventDetailDialog from "@/neu/components/events/EventDetailDialog";
import CalendarSyncDialog from "@/components/events/CalendarSyncDialog";
import Sichtbarkeitsfilter from "@/neu/components/events/Sichtbarkeitsfilter";
import type { TerminAktionen } from "@/components/events/types";
import { SEITE } from "@/lib/layout";
import { useStandardabstimmungen } from "@/neu/components/abstimmung/useStandardabstimmungen";
import { nachMuster } from "@/lib/datumsmuster";
import { useModule } from "@/hooks/useModule";
import { moduleOn } from "@/lib/module";

const EventsPage = () => {
  const { data: module } = useModule();
  const legeAbstimmungenBereit = useStandardabstimmungen();
  const ev = useEvents({ nachAnlegen: legeAbstimmungenBereit });
  const terminAktionen: TerminAktionen = {
    eventAttendees: ev.eventAttendees,
    isAttending: ev.isAttending,
    hasDeclined: ev.hasDeclined,
    canEdit: ev.canEdit,
    formatTimeDisplay: ev.formatTimeDisplay,
    openEdit: ev.openEdit,
    deleteEvent: (id) => ev.deleteEvent.mutate(id),
    toggleRSVP: (id) => ev.toggleRSVP.mutate({ eventId: id }),
    declineEvent: (id) => ev.toggleRSVP.mutate({ eventId: id, decline: true }),
    toggleRSVPPending: ev.toggleRSVP.isPending,
    getFormForEvent: ev.getFormForEvent,
    getThreadForEvent: ev.getThreadForEvent,
    hasSubmittedForm: ev.hasSubmittedForm,
  };
  // Anlegen und Bearbeiten füllen dasselbe Formular.
  const formularFelder = {
    title: ev.title, setTitle: ev.setTitle,
    description: ev.description, setDescription: ev.setDescription,
    location: ev.location, setLocation: ev.setLocation,
    startDate: ev.startDate, setStartDate: ev.setStartDate,
    startTime: ev.startTime, setStartTime: ev.setStartTime,
    endDate: ev.endDate, setEndDate: ev.setEndDate,
    endTime: ev.endTime, setEndTime: ev.setEndTime,
    allDay: ev.allDay, setAllDay: ev.setAllDay,
    isPublic: ev.isPublic, setIsPublic: ev.setIsPublic,
    canSetPublic: ev.canSetPublic,
    auftritt: ev.auftritt, setAuftritt: ev.setAuftritt,
  };

  // Liegt hier, weil auch der Kalender ihn setzt: Ein Klick auf einen Tag
  // klappt den Termin dieses Tages auf.
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [searchParams, setSearchParams] = useSearchParams();

  // Aus dem Forum kommt man mit ?termin=<id> hierher.
  const termin = searchParams.get("termin");
  useEffect(() => {
    if (!termin) return;
    const treffer = ev.events.find((e) => e.id === termin);
    if (!treffer) return;

    ev.setCurrentMonth(parseISO(treffer.start_date));
    setExpandedId(treffer.id);
    // Den Parameter wieder entfernen: Sonst springt die Seite bei jedem
    // Zurück-Schritt erneut dorthin.
    setSearchParams({}, { replace: true });
    requestAnimationFrame(() => {
      document.getElementById(`termin-${treffer.id}`)?.scrollIntoView({ behavior: "smooth", block: "center" });
    });
    // ev ändert sich bei jedem Rendern.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [termin, ev.events]);

  const waehleTag = (date: Date | null) => {
    ev.setSelectedDate(date);
    if (!date) return;
    const treffer = ev.eventsForDay(date);
    if (treffer.length > 0) {
      setExpandedId(treffer[0].id);
      // Sonst geschähe das Ausklappen unterhalb des sichtbaren Bereichs.
      requestAnimationFrame(() => {
        document
          .getElementById(`termin-${treffer[0].id}`)
          ?.scrollIntoView({ behavior: "smooth", block: "center" });
      });
    }
  };

  return (
    <div className={SEITE}>
      <div className={EINBLENDEN_SEITE}>
        <NeuHier
          tour="veranstaltungen"
          text="Zum ersten Mal hier? Kurz gezeigt, wie Zusagen und Anmeldungen laufen."
        />

        <Seitenkopf
          titel="Veranstaltungen"
          tour="veranstaltungen"
          gesammelt
          weitere={[
            { label: "Kalender abonnieren", icon: LinkIcon, tour: "knopf-kalender", onSelect: () => ev.setShowCalendarSync(true) },
            { label: "Kalenderdatei laden", icon: Download, datei: { href: ev.icalDownloadUrl, name: "veranstaltungen.ics" } },
            ...(moduleOn(module, "camp_logistics") ? [{ label: "Zeltplaner", icon: Tent, to: "/intern/zeltplaner" }] : []),
          ]}
          aktion={
            // Ein im Kalender ausgewählter Tag ist gleich vorbelegt.
            <Button data-tour="knopf-termin-anlegen" onClick={() => ev.openCreate(ev.selectedDate ?? undefined)}>
              <Plus size={18} /> {ev.selectedDate ? `Termin am ${nachMuster(ev.selectedDate, "d. MMMM")}` : "Termin"}
            </Button>
          }
        />

        {/* Die Liste zuerst: Sie beantwortet die häufigste Frage – was steht
            als Nächstes an –, der Kalender füllt sonst den ganzen ersten
            Bildschirm. */}
        <div className="nebeneinander">
          <div className="blatt">
            <div className="blattkopf">
              <Sichtbarkeitsfilter wert={ev.visibilityFilter} setWert={ev.setVisibilityFilter} />
            </div>
            <UpcomingEvents
              filteredEvents={ev.filteredEvents}
              {...terminAktionen}
              showAllUpcoming={ev.showAllUpcoming}
              setShowAllUpcoming={ev.setShowAllUpcoming}
              expandedId={expandedId}
              setExpandedId={setExpandedId}
            />
          </div>
          <section aria-label="Kalender" className="blatt">
            <EventCalendar
              currentMonth={ev.currentMonth}
              setCurrentMonth={ev.setCurrentMonth}
              calendarDays={ev.calendarDays}
              selectedDate={ev.selectedDate}
              setSelectedDate={waehleTag}
              holidays={ev.holidays}
              rowSpanSegments={ev.rowSpanSegments}
              filteredEvents={ev.filteredEvents}
              eventsForDay={ev.eventsForDay}
              isMultiDay={ev.isMultiDay}
              toDateOnly={ev.toDateOnly}
              setSelectedEvent={ev.setSelectedEvent}
            />
          </section>
        </div>
      </div>

      <Dialog open={ev.showCreate} onOpenChange={ev.setShowCreate}>
        <DialogContent className="terminfenster" onEscapeKeyDown={ortZuerst}>
          <DialogHeader>
            <DialogTitle>Neue Veranstaltung</DialogTitle>
          </DialogHeader>
          <EventFormDialog
            {...formularFelder}
            isEdit={false}
            wantForumThread={ev.wantForumThread}
            setWantForumThread={ev.setWantForumThread}
          />
          <TerminFuss text="Anlegen" gesperrt={!ev.title || !ev.startDate || ev.createEvent.isPending}
            speichern={() => ev.createEvent.mutate()} />
        </DialogContent>
      </Dialog>

      <Dialog open={ev.showEdit} onOpenChange={(open) => { if (!open) { ev.setShowEdit(false); ev.setEditingEvent(null); } }}>
        <DialogContent className="terminfenster" onEscapeKeyDown={ortZuerst}>
          <DialogHeader>
            <DialogTitle>Veranstaltung bearbeiten</DialogTitle>
          </DialogHeader>
          <EventFormDialog
            {...formularFelder}
            isEdit={true}
            organizerId={ev.organizerId}
            setOrganizerId={ev.setOrganizerId}
            canChangeOrganizer={ev.canModerate}
          />
          <TerminFuss text="Speichern" gesperrt={!ev.title || !ev.startDate || ev.updateEvent.isPending} titel={ev.editingEvent?.title}
            speichern={() => ev.updateEvent.mutate()}
            loeschen={() => { const id = ev.editingEvent?.id; ev.setShowEdit(false); ev.setEditingEvent(null); if (id) ev.deleteEvent.mutate(id); }} />
        </DialogContent>
      </Dialog>

      <EventDetailDialog
        selectedEvent={ev.selectedEvent}
        onClose={() => ev.setSelectedEvent(null)}
        {...terminAktionen}
      />

      <CalendarSyncDialog
        open={ev.showCalendarSync}
        onOpenChange={ev.setShowCalendarSync}
        personalIcalUrl={ev.personalIcalUrl}
        icalUrl={ev.icalUrl}
      />
    </div>
  );
};

export default EventsPage;
