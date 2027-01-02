import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { Check, FileText, Tent, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { NeuHier } from "@/components/onboarding/NeuHier";
import { Seitenkopf } from "@/components/intern/Seitenkopf";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Plus, Download, Link as LinkIcon } from "lucide-react";
import { EINBLENDEN_SEITE } from "@/lib/einblenden";
import { parseISO } from "date-fns";
import { useEvents } from "@/components/events/useEvents";
import EventCalendar from "@/components/events/EventCalendar";
import EventFormDialog from "@/components/events/EventFormDialog";
import UpcomingEvents from "@/components/events/UpcomingEvents";
import EventDetailDialog from "@/components/events/EventDetailDialog";
import CalendarSyncDialog from "@/components/events/CalendarSyncDialog";
import Sichtbarkeitsfilter from "@/components/events/Sichtbarkeitsfilter";
import type { TerminAktionen } from "@/components/events/types";
import { SEITE } from "@/lib/layout";
import { nachMuster } from "@/lib/datumsmuster";
import { useModule } from "@/hooks/useModule";
import { moduleOn } from "@/lib/module";

const EventsPage = () => {
  const ev = useEvents();
  const { data: module } = useModule();
  const terminAktionen: TerminAktionen = {
    eventAttendees: ev.eventAttendees,
    eventDeclines: ev.eventDeclines,
    isAttending: ev.isAttending,
    hasDeclined: ev.hasDeclined,
    canEdit: ev.canEdit,
    formatTimeDisplay: ev.formatTimeDisplay,
    openEdit: ev.openEdit,
    deleteEvent: (id) => ev.deleteEvent.mutate(id),
    antworte: (eventId, antwort) => ev.antworte.mutate({ eventId, antwort }),
    antwortLaeuft: ev.antworte.isPending,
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
          weitere={moduleOn(module, "camp_logistics") ? [{ label: "Zeltplaner", icon: Tent, to: "/intern/zeltplaner" }] : []}
          aktion={
            <>
              <Button data-tour="knopf-kalender" variant="outline" size="sm" onClick={() => ev.setShowCalendarSync(true)}>
                <LinkIcon size={16} className="mr-1" /> <span className="hidden sm:inline">Kalender </span>Abo
              </Button>
              <Button variant="outline" size="sm" asChild>
                <a href={ev.icalDownloadUrl} download="veranstaltungen.ics">
                  <Download size={16} className="mr-1" /> iCal
                </a>
              </Button>
              {/* Ein im Kalender ausgewählter Tag ist gleich vorbelegt. */}
              <Button data-tour="knopf-termin-anlegen" size="sm" onClick={() => ev.openCreate(ev.selectedDate ?? undefined)}>
                <Plus size={16} className="mr-1" />
                Veranstaltung hinzufügen
                {ev.selectedDate && (
                  <span className="hidden sm:inline ml-1 opacity-80">
                    ({nachMuster(ev.selectedDate, "d. MMM")})
                  </span>
                )}
              </Button>
            </>
          }
        />

        {ev.ohneAntwort.length > 0 && (
          <div className="mb-6 p-4 rounded-lg border border-primary/30 bg-primary/5">
            <p className="font-semibold text-sm mb-2 flex items-center gap-2">
              <FileText size={16} className="text-primary" />
              Deine Antwort fehlt
            </p>
            <div className="space-y-2">
              {ev.ohneAntwort.map(({ termin: offen, form }) => (
                <div key={offen.id} className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-sm">{offen.title}</span>
                  <div className="flex gap-2">
                    {form ? (
                      <Button size="sm" variant="outline" asChild>
                        <Link to={`/intern/veranstaltungen/${offen.id}/anmeldung`}>
                          Jetzt anmelden
                        </Link>
                      </Button>
                    ) : (
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => terminAktionen.antworte(offen.id, "attending")}
                        disabled={terminAktionen.antwortLaeuft}
                      >
                        <Check size={14} className="mr-1" /> Zusagen
                      </Button>
                    )}
                    <Button
                      size="sm"
                      variant="ghost"
                      className="text-muted-foreground"
                      onClick={() => terminAktionen.antworte(offen.id, "declined")}
                      disabled={terminAktionen.antwortLaeuft}
                    >
                      <X size={14} className="mr-1" /> Absagen
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Die Liste zuerst: Sie beantwortet die häufigste Frage – was steht
            als Nächstes an –, der Kalender füllt sonst den ganzen ersten
            Bildschirm. */}
        <div className="mb-4">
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

        <section className="mt-8" aria-label="Kalender">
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

      <Dialog open={ev.showCreate} onOpenChange={ev.setShowCreate}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Neue Veranstaltung</DialogTitle>
          </DialogHeader>
          <EventFormDialog
            {...formularFelder}
            isEdit={false}
            wantForumThread={ev.wantForumThread}
            setWantForumThread={ev.setWantForumThread}
          />
          <DialogFooter>
            <Button variant="outline" onClick={() => ev.setShowCreate(false)}>Abbrechen</Button>
            <Button onClick={() => ev.createEvent.mutate()} disabled={!ev.title || !ev.startDate || ev.createEvent.isPending}>
              Erstellen
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={ev.showEdit} onOpenChange={(open) => { if (!open) { ev.setShowEdit(false); ev.setEditingEvent(null); } }}>
        <DialogContent>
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
          <DialogFooter>
            <Button variant="outline" onClick={() => { ev.setShowEdit(false); ev.setEditingEvent(null); }}>Abbrechen</Button>
            <Button onClick={() => ev.updateEvent.mutate()} disabled={!ev.title || !ev.startDate || ev.updateEvent.isPending}>
              Speichern
            </Button>
          </DialogFooter>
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
