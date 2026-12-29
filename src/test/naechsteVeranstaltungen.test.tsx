import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import UpcomingEvents from "@/components/events/UpcomingEvents";
import type { TerminAktionen } from "@/components/events/types";
import type { Event } from "@/lib/termine";

// Diese Teile des aufgeklappten Termins laden eigene Daten; hier geht es nur
// um die Zeile selbst.
vi.mock("@/components/nachweise/TeilnehmerNachweise", () => ({ default: () => null }));
vi.mock("@/components/inventar/InventarBeiVeranstaltung", () => ({ default: () => null }));
vi.mock("@/components/einwilligungen/TeilnehmerFuersorge", () => ({ default: () => null }));

const ort = "Schlossplatz 1, 65183 Wiesbaden, gleich hinter dem Brunnen, https://example.org/anfahrt";
const lager: Event = {
  id: "t1",
  title: "Großes Winterlager mit Schwertkampf, Bogenschießen und gemeinsamem Kochen am offenen Feuer",
  description: null,
  location: ort,
  start_date: "2099-01-10T10:00:00",
  end_date: null,
  all_day: false,
  is_public: false,
  created_by: "u",
  created_at: "2098-12-01T00:00:00",
};

const aktionen: TerminAktionen = {
  eventAttendees: () => [],
  isAttending: () => false,
  hasDeclined: () => false,
  canEdit: () => false,
  formatTimeDisplay: () => "10:00",
  openEdit: () => {},
  deleteEvent: () => {},
  toggleRSVP: () => {},
  declineEvent: () => {},
  toggleRSVPPending: false,
  getFormForEvent: () => undefined as never,
  hasSubmittedForm: () => false,
};

function zeichne(events: Event[], expandedId: string | null = null) {
  return render(
    <MemoryRouter>
      <UpcomingEvents
        filteredEvents={events}
        {...aktionen}
        showAllUpcoming={false}
        setShowAllUpcoming={() => {}}
        expandedId={expandedId}
        setExpandedId={() => {}}
      />
    </MemoryRouter>,
  );
}

/** Liste „Nächste Veranstaltungen“ (components/events/UpcomingEvents.tsx). */
describe("UpcomingEvents", () => {
  it("sagt im Leerzustand, wann hier wieder etwas steht", () => {
    zeichne([]);
    expect(
      screen.getByText("Aktuell sind keine weiteren Veranstaltungen geplant. Sobald neue Termine feststehen, findest du sie hier."),
    ).toBeInTheDocument();
  });

  it("kürzt Titel und Ort, solange die Zeile zu ist", () => {
    zeichne([lager]);
    expect(screen.getByText(lager.title).className).toContain("line-clamp-2");
    const ortZeile = screen.getByText(ort);
    expect(ortZeile.className).toContain("line-clamp-1");
    // In der Schaltfläche wäre ein Link nicht bedienbar.
    expect(screen.getByRole("button", { expanded: false }).querySelector("a")).toBeNull();
  });

  it("zeigt aufgeklappt den vollen Titel und den Ort nur einmal", () => {
    zeichne([lager], lager.id);
    expect(screen.getByText(lager.title).className).not.toContain("line-clamp");
    const kopf = screen.getByRole("button", { expanded: true });
    expect(kopf.textContent).not.toContain("Schlossplatz");
    expect(screen.getAllByText(/Schlossplatz 1/)).toHaveLength(1);
  });
});
