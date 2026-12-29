import { useRef, useState } from "react";
import {
  format, isSameMonth, isSameDay, isToday, parseISO, differenceInCalendarDays, addMonths, subMonths,
} from "date-fns";
import { ChevronLeft, ChevronRight, Globe } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { getHolidayName } from "@/lib/holidays";
import type { SpanSegment } from "./types";
import { WEEKDAYS } from "./types";
import { terminBeschriftung } from "./kalenderBeschriftung";
import { nachMuster } from "@/lib/datumsmuster";
import type { Event } from "@/lib/termine";

interface Props {
  currentMonth: Date;
  setCurrentMonth: (d: Date) => void;
  calendarDays: Date[];
  selectedDate: Date | null;
  setSelectedDate: (d: Date) => void;
  holidays: { date: Date; name: string }[];
  rowSpanSegments: SpanSegment[][];
  filteredEvents: Event[];
  eventsForDay: (day: Date) => Event[];
  isMultiDay: (ev: Event) => boolean;
  toDateOnly: (d: Date) => Date;
  setSelectedEvent: (ev: Event) => void;
}

const FOKUS = "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";

/**
 * Monatskalender der Veranstaltungen.
 *
 * Tag und Termine sind getrennte Schaltflächen nebeneinander: Eine Schaltfläche
 * in einer Schaltfläche ist ungültig, und die Termine wären mit der Tastatur
 * nicht erreichbar.
 */
export default function EventCalendar({
  currentMonth, setCurrentMonth,
  calendarDays, selectedDate, setSelectedDate,
  holidays, rowSpanSegments,
  eventsForDay, isMultiDay, toDateOnly,
  setSelectedEvent,
}: Props) {
  // Ein mehrwöchiger Termin hat je Woche einen Balken. Nur der erste ist ein
  // Tab-Halt, sonst landet man fünfmal auf demselben Termin.
  const ersteZeile = new Map<string, number>();
  rowSpanSegments.forEach((segmente, zeile) => {
    for (const seg of segmente) {
      if (!ersteZeile.has(seg.event.id)) ersteZeile.set(seg.event.id, zeile);
    }
  });

  return (
    <>
      <div className="flex items-center justify-between mb-4 gap-2">
        <Button
          variant="ghost"
          size="icon"
          aria-label={`Voriger Monat: ${nachMuster(subMonths(currentMonth, 1), "MMMM yyyy")}`}
          onClick={() => setCurrentMonth(subMonths(currentMonth, 1))}
        >
          <ChevronLeft size={20} />
        </Button>
        <h2 className="font-serif text-xl font-semibold">
          {nachMuster(currentMonth, "MMMM yyyy")}
        </h2>
        <Button
          variant="ghost"
          size="icon"
          aria-label={`Nächster Monat: ${nachMuster(addMonths(currentMonth, 1), "MMMM yyyy")}`}
          onClick={() => setCurrentMonth(addMonths(currentMonth, 1))}
        >
          <ChevronRight size={20} />
        </Button>
      </div>

      <div className="border rounded-lg overflow-hidden bg-card">
        <div className="grid grid-cols-7">
          {WEEKDAYS.map(d => (
            <div key={d} className="p-2 text-center text-xs font-medium text-muted-foreground border-b bg-muted/50">
              {d}
            </div>
          ))}
        </div>

        {Array.from({ length: calendarDays.length / 7 }, (_, rowIdx) => {
          const rowDays = calendarDays.slice(rowIdx * 7, rowIdx * 7 + 7);
          const segments = rowSpanSegments[rowIdx] || [];

          return (
            <div key={rowIdx}>
              <div className="grid grid-cols-7">
                {rowDays.map((day, colIdx) => (
                  <TagesZelle
                    key={colIdx}
                    day={day}
                    inMonth={isSameMonth(day, currentMonth)}
                    isSelected={!!selectedDate && isSameDay(day, selectedDate)}
                    holiday={getHolidayName(day, holidays)}
                    singleDayEvents={eventsForDay(day).filter(e => !isMultiDay(e))}
                    onSelectDay={() => setSelectedDate(day)}
                    onSelectEvent={setSelectedEvent}
                  />
                ))}
              </div>

              {segments.length > 0 && (
                <div className="grid grid-cols-7 -mt-6 mb-1 pointer-events-none relative z-10">
                  {(() => {
                    const cells: React.ReactNode[] = [];
                    const occupied = new Set<number>();
                    const sorted = [...segments].sort((a, b) => {
                      const aStart = toDateOnly(parseISO(a.event.start_date));
                      const bStart = toDateOnly(parseISO(b.event.start_date));
                      const rowStartDate = toDateOnly(rowDays[0]);
                      const aCol = Math.max(0, differenceInCalendarDays(aStart, rowStartDate));
                      const bCol = Math.max(0, differenceInCalendarDays(bStart, rowStartDate));
                      return aCol - bCol;
                    });

                    for (const seg of sorted) {
                      const evStart = toDateOnly(parseISO(seg.event.start_date));
                      const rowStartDate = toDateOnly(rowDays[0]);
                      const colStart = Math.max(0, differenceInCalendarDays(evStart, rowStartDate));
                      const ersterBalken = ersteZeile.get(seg.event.id) === rowIdx;

                      for (let c = cells.length; c < colStart; c++) {
                        if (!occupied.has(c)) {
                          cells.push(<div key={`spacer-${c}`} className="col-span-1" />);
                        }
                      }

                      for (let c = colStart; c < colStart + seg.spanCols; c++) {
                        occupied.add(c);
                      }

                      cells.push(
                        <div
                          key={seg.event.id}
                          style={{ gridColumn: `${colStart + 1} / span ${seg.spanCols}` }}
                          className="pointer-events-auto"
                        >
                          <button
                            type="button"
                            onClick={() => setSelectedEvent(seg.event)}
                            tabIndex={ersterBalken ? undefined : -1}
                            aria-hidden={ersterBalken ? undefined : true}
                            aria-label={ersterBalken ? terminBeschriftung(seg.event) : undefined}
                            className={`w-full text-left text-[10px] md:text-xs truncate px-1.5 py-0.5 bg-primary/20 text-foreground hover:bg-primary/30 font-medium flex items-center gap-0.5 ${FOKUS}
                              ${seg.isStart && seg.isEnd ? "rounded" : ""}
                              ${seg.isStart && !seg.isEnd ? "rounded-l" : ""}
                              ${!seg.isStart && seg.isEnd ? "rounded-r" : ""}
                            `}
                          >
                            {seg.event.is_public && <Globe size={8} className="shrink-0 opacity-70" />}
                            <span className="truncate">{seg.isStart ? seg.event.title : `↳ ${seg.event.title}`}</span>
                          </button>
                        </div>
                      );
                    }
                    return cells;
                  })()}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </>
  );
}

interface TagesZelleProps {
  day: Date;
  inMonth: boolean;
  isSelected: boolean;
  holiday: string | null | undefined;
  singleDayEvents: Event[];
  onSelectDay: () => void;
  onSelectEvent: (ev: Event) => void;
}

/**
 * Ein Tag im Kalender: Die Schaltfläche für den Tag liegt als Fläche unter
 * der ganzen Zelle, die Termine als eigene Schaltflächen darüber.
 */
function TagesZelle({
  day, inMonth, isSelected, holiday, singleDayEvents, onSelectDay, onSelectEvent,
}: TagesZelleProps) {
  const today = isToday(day);
  const sichtbar = holiday ? 1 : 2;
  const weitere = singleDayEvents.slice(sichtbar);
  const datum = nachMuster(day, "EEEE, d. MMMM yyyy");

  return (
    <div
      className={`relative min-h-[80px] md:min-h-[100px] border-b border-r overflow-hidden
        ${!inMonth ? "opacity-40" : ""}
      `}
    >
      <button
        type="button"
        onClick={onSelectDay}
        className={`absolute inset-0 w-full p-1 text-left flex items-start transition-colors ${FOKUS} focus-visible:ring-inset
          ${isSelected ? "bg-accent/50" : "hover:bg-accent/50"}
          ${today ? "ring-2 ring-inset ring-primary/30" : ""}
        `}
      >
        {/* Sichtbar steht nur die Tageszahl; vorgelesen wird das volle Datum. */}
        <span className="sr-only">
          {datum}
          {today ? ", heute" : ""}
          {holiday ? `, ${holiday}` : ""}
          {isSelected ? ", ausgewählt" : ""}
        </span>
        <span
          aria-hidden
          className={`text-xs font-medium leading-4 ${
            today
              ? "inline-flex min-w-4 justify-center rounded-full bg-primary px-1 font-bold text-primary-foreground"
              : isSelected ? "text-accent-foreground" : ""
          }`}
        >
          {format(day, "d")}
        </span>
      </button>

      {/* Klicks auf freie Stellen gehen an den Tag darunter durch. */}
      <div className="relative z-10 pointer-events-none px-1 pt-5 pb-1">
        {holiday && (
          <div
            aria-hidden
            className={`text-[10px] md:text-xs truncate px-1 py-0.5 rounded ${
              isSelected
                ? "bg-background/90 text-red-700 dark:text-red-300"
                : "bg-destructive/10 text-red-700 dark:text-red-300"
            }`}
          >
            {holiday}
          </div>
        )}
        <div className="mt-0.5 space-y-0.5">
          {singleDayEvents.slice(0, sichtbar).map(ev => (
            <button
              key={ev.id}
              type="button"
              onClick={() => onSelectEvent(ev)}
              aria-label={terminBeschriftung(ev)}
              className={`pointer-events-auto w-full text-left text-[10px] md:text-xs truncate px-1 py-0.5 rounded border transition-colors flex items-center gap-0.5 ${FOKUS} ${
                isSelected
                  ? "bg-background/90 text-foreground border-border hover:bg-background"
                  : "bg-primary/10 text-foreground border-primary/20 hover:bg-primary/20"
              }`}
            >
              {ev.is_public && <Globe size={8} className="shrink-0 opacity-70" />}
              <span className="truncate">{ev.title}</span>
            </button>
          ))}
          {weitere.length > 0 && (
            <WeitereTermine
              weitere={weitere}
              datum={datum}
              isSelected={isSelected}
              onSelectEvent={onSelectEvent}
            />
          )}
        </div>
      </div>
    </div>
  );
}

/**
 * „+N weitere“: öffnet eine Liste der Termine, für die in der Zelle kein
 * Platz war.
 */
function WeitereTermine({
  weitere, datum, isSelected, onSelectEvent,
}: { weitere: Event[]; datum: string; isSelected: boolean; onSelectEvent: (ev: Event) => void }) {
  const [offen, setOffen] = useState(false);
  // Der Termin öffnet erst, wenn die Liste zu ist und der Fokus wieder auf
  // „+N weitere“ steht. Dorthin kehrt er zurück, wenn man den Termin schließt.
  const gewaehlt = useRef<Event | null>(null);

  return (
    <Popover open={offen} onOpenChange={setOffen}>
      <PopoverTrigger asChild>
        <button
          type="button"
          aria-label={`${weitere.length === 1 ? "1 weiterer Termin" : `${weitere.length} weitere Termine`} am ${datum}`}
          className={`pointer-events-auto rounded px-1 text-[10px] underline-offset-2 hover:underline ${FOKUS} ${
            isSelected ? "text-accent-foreground" : "text-muted-foreground"
          }`}
        >
          +{weitere.length} weitere
        </button>
      </PopoverTrigger>
      <PopoverContent
        align="start"
        className="w-64 p-2"
        onCloseAutoFocus={() => {
          const ev = gewaehlt.current;
          gewaehlt.current = null;
          if (ev) onSelectEvent(ev);
        }}
      >
        <p className="px-1 pb-1.5 text-xs font-medium text-muted-foreground">{datum}</p>
        <ul className="space-y-1">
          {weitere.map((ev) => (
            <li key={ev.id}>
              <button
                type="button"
                onClick={() => {
                  gewaehlt.current = ev;
                  setOffen(false);
                }}
                className={`w-full text-left text-sm px-2 py-1 rounded bg-primary/10 text-foreground hover:bg-primary/20 flex items-center gap-1 ${FOKUS}`}
              >
                {ev.is_public && <Globe size={12} className="shrink-0 opacity-70" />}
                <span className="line-clamp-2 break-words">{ev.title}</span>
              </button>
            </li>
          ))}
        </ul>
      </PopoverContent>
    </Popover>
  );
}
