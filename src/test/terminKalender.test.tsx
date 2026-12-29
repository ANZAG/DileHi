import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { addDays, isSameDay, isWithinInterval, parseISO, startOfDay, startOfMonth, startOfWeek } from "date-fns";
import EventCalendar from "@/components/events/EventCalendar";
import type { SpanSegment } from "@/components/events/types";
import { terminBeschriftung } from "@/components/events/kalenderBeschriftung";
import type { Event } from "@/lib/termine";

const termin = (id: string, title: string, start: string, end: string | null = null, is_public = false): Event => ({
  id, title, start_date: start, end_date: end, all_day: true, is_public,
  description: null, location: null, created_by: "u", created_at: start,
});

const monat = new Date(2026, 11, 1);
const tage = Array.from({ length: 42 }, (_, i) => addDays(startOfWeek(startOfMonth(monat), { weekStartsOn: 1 }), i));

const markt = termin("a", "Adventsmarkt", "2026-12-05T10:00:00");
const voll = [
  termin("b", "Probe", "2026-12-10T18:00:00"),
  termin("c", "Vorstand", "2026-12-10T19:00:00"),
  termin("d", "Stammtisch", "2026-12-10T20:00:00"),
];
const lager = termin("e", "Winterlager", "2026-12-14T00:00:00", "2026-12-16T00:00:00", true);
const alle = [markt, ...voll, lager];

const mehrtaegig = (ev: Event) => !!ev.end_date && !isSameDay(parseISO(ev.start_date), parseISO(ev.end_date));
const amTag = (tag: Date) =>
  alle.filter((ev) =>
    mehrtaegig(ev)
      ? isWithinInterval(tag, { start: startOfDay(parseISO(ev.start_date)), end: startOfDay(parseISO(ev.end_date!)) })
      : isSameDay(parseISO(ev.start_date), tag),
  );
// Der 14. Dezember beginnt die dritte Woche des Rasters.
const segmente: SpanSegment[][] = [[], [], [{ event: lager, isStart: true, isEnd: true, spanCols: 3 }], [], [], []];

function zeichne() {
  const setSelectedDate = vi.fn();
  const setSelectedEvent = vi.fn();
  const ansicht = render(
    <EventCalendar
      currentMonth={monat}
      setCurrentMonth={() => {}}
      calendarDays={tage}
      selectedDate={null}
      setSelectedDate={setSelectedDate}
      holidays={[{ date: new Date(2026, 11, 25), name: "1. Weihnachtstag" }]}
      rowSpanSegments={segmente}
      filteredEvents={alle}
      eventsForDay={amTag}
      isMultiDay={mehrtaegig}
      toDateOnly={startOfDay}
      setSelectedEvent={setSelectedEvent}
    />,
  );
  return { ...ansicht, setSelectedDate, setSelectedEvent };
}

/** Kalender der Veranstaltungen (components/events/EventCalendar.tsx). */
describe("EventCalendar", () => {
  it("schachtelt keine Schaltfläche in eine andere", () => {
    const { container } = zeichne();
    expect(container.querySelectorAll("button button")).toHaveLength(0);
  });

  it("macht Termine zu eigenen Schaltflächen mit Titel und Datum", () => {
    const { setSelectedEvent, setSelectedDate } = zeichne();
    const knopf = screen.getByRole("button", { name: "Adventsmarkt, Samstag, 5. Dezember 2026" });
    expect(knopf).not.toHaveAttribute("tabindex", "-1");
    fireEvent.click(knopf);
    expect(setSelectedEvent).toHaveBeenCalledWith(markt);
    expect(setSelectedDate).not.toHaveBeenCalled();
  });

  it("lässt den Tag selbst weiter auswählen", () => {
    const { setSelectedDate } = zeichne();
    fireEvent.click(screen.getByRole("button", { name: "Samstag, 5. Dezember 2026" }));
    expect(setSelectedDate).toHaveBeenCalledWith(tage[5]);
  });

  it("beschriftet mehrtägige Balken mit dem Zeitraum", () => {
    const { setSelectedEvent } = zeichne();
    const balken = screen.getByRole("button", { name: "Winterlager, 14. Dezember bis 16. Dezember 2026, öffentlich" });
    fireEvent.click(balken);
    expect(setSelectedEvent).toHaveBeenCalledWith(lager);
  });

  it("öffnet über „+1 weitere“ den Termin, der keinen Platz mehr hatte", async () => {
    const { setSelectedEvent } = zeichne();
    fireEvent.click(screen.getByRole("button", { name: "1 weiterer Termin am Donnerstag, 10. Dezember 2026" }));
    fireEvent.click(await screen.findByRole("button", { name: "Stammtisch" }));
    await waitFor(() => expect(setSelectedEvent).toHaveBeenCalledWith(voll[2]));
  });

  it("schreibt Termintitel und Feiertage in lesbarem Kontrast", () => {
    zeichne();
    const titel = screen.getByRole("button", { name: /^Adventsmarkt/ });
    expect(titel.className).toContain("text-foreground");
    expect(titel.className).not.toMatch(/(^|\s)text-primary(\s|$)/);
    expect(screen.getByText("1. Weihnachtstag").className).toContain("text-red-700");
    // Der Feiertag wird mit dem Tag vorgelesen, nicht als eigener Text daneben.
    expect(screen.getByRole("button", { name: "Freitag, 25. Dezember 2026, 1. Weihnachtstag" })).toBeInTheDocument();
  });
});

describe("terminBeschriftung", () => {
  it("nennt bei einem Jahreswechsel beide Jahre", () => {
    expect(terminBeschriftung(termin("x", "Silvester", "2026-12-30T00:00:00", "2027-01-02T00:00:00"))).toBe(
      "Silvester, 30. Dezember 2026 bis 2. Januar 2027",
    );
  });
});
