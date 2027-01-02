import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { anmeldungOffen, offeneAntworten } from "@/lib/antworten";
import BisherigerTermin from "@/components/events/EventBody";
import NeuerTermin from "@/neu/components/events/EventBody";
import type { Attendee, Event } from "@/lib/termine";

vi.mock("@/components/nachweise/TeilnehmerNachweise", () => ({ default: () => null }));
vi.mock("@/components/inventar/InventarBeiVeranstaltung", () => ({ default: () => null }));
vi.mock("@/components/einwilligungen/TeilnehmerFuersorge", () => ({ default: () => null }));

const jetzt = new Date("2027-01-02T09:00:00Z");
const formular = (event_id: string, mehr = {}) =>
  ({ id: `f-${event_id}`, event_id, is_open: true, public_token: "t", settings: {}, ...mehr });

describe("Wo die Antwort fehlt", () => {
  const offen = (mehr: Partial<Parameters<typeof offeneAntworten>[0]>, start = "2027-05-26T08:00:00+00:00") =>
    offeneAntworten({ termine: [{ id: "e", start_date: start }], teilnahmen: [], formulare: [], anmeldungen: [], userId: "anna", ...mehr }, jetzt).length === 1;
  const sagt = (status: string, user_id = "anna") => [{ event_id: "e", user_id, status }];

  it("ohne Formular, bis jemand selbst zu- oder absagt", () => {
    expect(offen({})).toBe(true);
    expect(offen({ teilnahmen: sagt("attending", "bert") })).toBe(true);
    expect(offen({ teilnahmen: sagt("attending") })).toBe(false);
    expect(offen({ teilnahmen: sagt("declined") })).toBe(false);
  });

  it("mit Formular, bis zur Anmeldung oder Absage", () => {
    const formulare = [formular("e")];
    expect(offen({ formulare })).toBe(true);
    // Zugesagt, bevor es das Formular gab: Die Fragen sind noch offen.
    expect(offen({ formulare, teilnahmen: sagt("attending") })).toBe(true);
    expect(offen({ formulare, anmeldungen: [{ form_id: "f-e" }] })).toBe(false);
    expect(offen({ formulare, teilnahmen: sagt("declined") })).toBe(false);
  });

  it("nicht, solange die Anmeldung zu ist oder der Termin schon begonnen hat", () => {
    expect(offen({ formulare: [formular("e", { is_open: false })] })).toBe(false);
    expect(offen({}, "2027-01-01T08:00:00+00:00")).toBe(false);
  });
});

describe("Die Anmeldung", () => {
  it("ist nur in ihrem Zeitfenster offen", () => {
    const mit = (settings: Record<string, string>) => anmeldungOffen(formular("e", { settings }), jetzt);
    expect(mit({ opens_at: "2026-12-11T00:00", closes_at: "2027-02-28T23:00" })).toBe(true);
    expect(mit({ opens_at: "2027-01-11T00:00" })).toBe(false);
    expect(mit({ closes_at: "2026-12-28T23:00" })).toBe(false);
    expect(anmeldungOffen(undefined, jetzt)).toBe(false);
  });
});

describe.each([["bisherige", BisherigerTermin], ["neue", NeuerTermin]])("Der aufgeklappte Termin, %s Ansicht", (_, Termin) => {
  const antworte = vi.fn();
  beforeEach(() => antworte.mockClear());
  const ev: Event = {
    id: "e", title: "Handel & Handwerk", description: null, location: null, start_date: "2099-05-26T08:00:00", end_date: null,
    all_day: false, is_public: false, created_by: "dennis", created_at: "2098-01-01T00:00:00",
  };
  const bert: Attendee = { id: "a", event_id: "e", user_id: "bert", status: "declined", profiles: { display_name: "Bert" } };
  const zeige = (mehr = {}) => render(
    <MemoryRouter>
      <Termin
        ev={ev} attendees={[]} absagen={[bert]} attending={false} declined={false} canEdit={false}
        formatTimeDisplay={() => ""} openEdit={() => {}} deleteEvent={() => {}} antworte={antworte} antwortLaeuft={false}
        getFormForEvent={() => undefined} hasSubmittedForm={() => false} {...mehr}
      />
    </MemoryRouter>,
  );
  const tippe = (name: string) => fireEvent.click(screen.getByRole("button", { name }));

  it("lässt ohne Formular zu- und absagen", () => {
    zeige();
    tippe("Zusagen");
    tippe("Absagen");
    expect(antworte.mock.calls).toEqual([["e", "attending"], ["e", "declined"]]);
  });

  it("macht aus einer Zusage eine Absage, statt sie nur zu löschen", () => {
    zeige({ attending: true });
    expect(screen.queryByRole("button", { name: "Zusagen" })).toBeNull();
    tippe("Absagen");
    expect(antworte).toHaveBeenCalledWith("e", "declined");
  });

  it("nimmt eine Absage zurück", () => {
    zeige({ declined: true });
    tippe("Absage zurücknehmen");
    expect(antworte).toHaveBeenCalledWith("e", null);
  });

  it("zeigt Absagen nur denen, die den Termin bearbeiten dürfen", () => {
    zeige();
    expect(screen.queryByText(/Bert/)).toBeNull();
    zeige({ canEdit: true });
    expect(screen.getByText(/Abgesagt: Bert/)).toBeInTheDocument();
  });
});
