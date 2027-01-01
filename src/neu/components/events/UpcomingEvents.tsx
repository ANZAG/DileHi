import { useEffect } from "react";
import { ChevronDown, Check, Globe, Plus } from "lucide-react";
import { useAnstehendes } from "@/neu/hooks/useBereiche";
import { Button } from "@/components/ui/button";
import type { TerminAktionen } from "@/components/events/types";
import EventBody from "@/neu/components/events/EventBody";
import { istNochAktuell } from "@/lib/nochAktuell";
import { nachMuster } from "@/lib/datumsmuster";
import { ortDerAdresse } from "@/neu/components/karte/orte";
import type { Event } from "@/lib/termine";

interface Props extends TerminAktionen {
  filteredEvents: Event[];
  showAllUpcoming: boolean;
  setShowAllUpcoming: (v: boolean) => void;
  /** Aufgeklappter Termin – liegt oben, damit der Kalender ihn setzen kann. */
  expandedId: string | null;
  setExpandedId: (id: string | null) => void;
}

/** Die anstehenden Termine – und beim Aufklappen alles dazu. */
export default function UpcomingEvents({
  filteredEvents, eventAttendees, isAttending, hasDeclined, canEdit, formatTimeDisplay,
  openEdit, toggleRSVP, declineEvent, toggleRSVPPending,
  getFormForEvent, getThreadForEvent, hasSubmittedForm,
  showAllUpcoming, setShowAllUpcoming,
  expandedId, setExpandedId,
}: Props) {
  const { offeneTermine } = useAnstehendes();
  const now = new Date();
  const upcoming = filteredEvents.filter((e) => istNochAktuell(e, now));
  // Ein einzelner Termin mehr braucht nicht mehr Platz als der Knopf, der ihn verbirgt.
  const showInitial = upcoming.length === 6 ? 6 : 5;

  // Die Einführung zeigt auf die Knopfleiste eines Termins, die es nur
  // aufgeklappt gibt. Sie sagt vorher an, worauf sie zielt, und hier wird der
  // oberste Termin geöffnet – dieselbe Verabredung wie bei den Kacheln der Verwaltung.
  useEffect(() => {
    // `Event` ist in dieser Datei der Vereinstermin, deshalb ausdruecklich
    // das Browser-Ereignis.
    const hoeren = (e: globalThis.Event) => {
      const anker = (e as CustomEvent<{ anker?: string }>).detail?.anker;
      if (anker !== "termin-aktionen" && anker !== "termin-erster") return;
      const erster = upcoming[0];
      if (erster) setExpandedId(erster.id);
    };
    window.addEventListener("tour-anker", hoeren);
    return () => window.removeEventListener("tour-anker", hoeren);
  }, [upcoming, setExpandedId]);

  // Ein aufgeklappter Termin bleibt sichtbar, auch wenn er hinter der Grenze
  // liegt – sonst verschwindet er beim Anklicken aus dem Kalender.
  const expandedIndex = upcoming.findIndex((e) => e.id === expandedId);
  const grenze = showAllUpcoming ? upcoming.length : Math.max(showInitial, expandedIndex + 1);
  const displayed = upcoming.slice(0, grenze);

  return (
    <section aria-labelledby="naechste-veranstaltungen">
      <h2 id="naechste-veranstaltungen" className="sr-only">Nächste Veranstaltungen</h2>
      {upcoming.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          Aktuell sind keine weiteren Veranstaltungen geplant. Sobald neue Termine feststehen, findest du sie hier.
        </p>
      ) : (
        <>
          <div className="termine-liste">
            {displayed.map((ev, i) => {
              const att = eventAttendees(ev.id);
              const attending = isAttending(ev.id);
              const offen = expandedId === ev.id;
              return (
                <div
                  key={ev.id}
                  id={`termin-${ev.id}`}
                  // Ziel der Einführung: erklärt wird am obersten echten Termin
                  // statt an einem Bild, das veraltet und fremde Daten zeigt.
                  data-tour={i === 0 ? "termin-erster" : undefined}
                  className={`termin-zeile ${offen ? "auf" : ""}`}
                >
                  <button
                    type="button"
                    aria-expanded={offen}
                    onClick={() => setExpandedId(offen ? null : ev.id)}
                  >
                    <time dateTime={ev.start_date}><b>{nachMuster(ev.start_date, "d")}</b>{nachMuster(ev.start_date, "MMM")}</time>
                    <span className="was">
                      <b>{ev.title}{ev.is_public && !offen && <><Globe aria-hidden strokeWidth={1.7} /><span className="sr-only">, öffentlich</span></>}</b>
                      {/* Ein Link in der Schaltfläche wäre nicht bedienbar; die Anschrift steht erst aufgeklappt. */}
                      {!offen && (ev.location || att.length > 0) && (
                        <small>{[ev.location && ortDerAdresse(ev.location), att.length > 0 && (att.length === 1 ? "1\u00a0Zusage" : `${att.length}\u00a0Zusagen`)].filter(Boolean).join(" · ")}</small>
                      )}
                    </span>
                    {offeneTermine.has(ev.id) ? <em className="marke">Antwort fehlt</em> : attending ? <em className="marke da"><Check aria-hidden strokeWidth={2} />Dabei</em> : hasDeclined(ev.id) ? <em className="marke da">Abgesagt</em> : null}
                    <Plus aria-hidden strokeWidth={1.7} className="plus" />
                  </button>

                  {offen && (
                    <div className="termin-rumpf">
                      <EventBody
                        ev={ev}
                        attendees={att}
                        attending={attending}
                        declined={hasDeclined(ev.id)}
                        canEdit={canEdit(ev)}
                        formatTimeDisplay={formatTimeDisplay}
                        openEdit={openEdit}
                        toggleRSVP={toggleRSVP}
                        declineEvent={declineEvent}
                        toggleRSVPPending={toggleRSVPPending}
                        getFormForEvent={getFormForEvent}
                        getThreadForEvent={getThreadForEvent}
                        hasSubmittedForm={hasSubmittedForm}
                      />
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {upcoming.length > displayed.length || (showAllUpcoming && upcoming.length > showInitial) ? (
            <Button
              variant="ghost"
              size="sm"
              className="w-full mt-2"
              onClick={() => setShowAllUpcoming(!showAllUpcoming)}
            >
              <ChevronDown
                size={14}
                className={`mr-1 transition-transform ${showAllUpcoming ? "rotate-180" : ""}`}
              />
              {showAllUpcoming ? "Weniger anzeigen" : `Alle ${upcoming.length} Termine anzeigen`}
            </Button>
          ) : null}
        </>
      )}
    </section>
  );
}
