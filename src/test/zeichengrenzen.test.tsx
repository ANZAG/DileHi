import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import EventFormDialog from "@/components/events/EventFormDialog";
import { TERMIN_GRENZEN, zeichenAnzeige } from "@/components/events/zeichengrenzen";

/** Höchstlängen im Formular einer Veranstaltung (components/events/zeichengrenzen.ts). */
describe("zeichenAnzeige", () => {
  it("schweigt weit unter der Grenze", () => {
    expect(zeichenAnzeige(10, 120)).toBeNull();
    expect(zeichenAnzeige(95, 120)).toBeNull();
  });

  it("zählt ab vier Fünfteln der Grenze mit", () => {
    expect(zeichenAnzeige(96, 120)).toBe("96 von 120 Zeichen");
    expect(zeichenAnzeige(4200, 5000)).toBe("4.200 von 5.000 Zeichen");
  });
});

describe("EventFormDialog", () => {
  const leer = () => {};
  const zeichne = (title: string) =>
    render(
      <QueryClientProvider client={new QueryClient()}>
        <EventFormDialog
          title={title} setTitle={leer}
          description="" setDescription={leer}
          location="" setLocation={leer}
          startDate="" setStartDate={leer}
          startTime="" setStartTime={leer}
          endDate="" setEndDate={leer}
          endTime="" setEndTime={leer}
          allDay={false} setAllDay={leer}
          isPublic={false} setIsPublic={leer}
          canSetPublic={false}
          isEdit={false}
        />
      </QueryClientProvider>,
    );

  it("begrenzt Titel, Ort und Beschreibung", () => {
    zeichne("");
    expect(screen.getByLabelText("Titel *")).toHaveAttribute("maxLength", String(TERMIN_GRENZEN.titel));
    expect(screen.getByLabelText("Ort")).toHaveAttribute("maxLength", String(TERMIN_GRENZEN.ort));
    expect(screen.getByLabelText("Beschreibung")).toHaveAttribute("maxLength", String(TERMIN_GRENZEN.beschreibung));
  });

  it("zeigt die Zeichenzahl nahe der Grenze und verknüpft sie mit dem Feld", () => {
    zeichne("x".repeat(110));
    expect(screen.getByLabelText("Titel *")).toHaveAccessibleDescription("110 von 120 Zeichen");
  });

  it("fragt nach dem Veranstalter erst, wenn ein öffentlicher Termin als Auftritt gilt", () => {
    const mit = (zeigen: boolean) => (
      <QueryClientProvider client={new QueryClient()}>
        <EventFormDialog
          title="" setTitle={leer} description="" setDescription={leer} location="" setLocation={leer}
          startDate="" setStartDate={leer} startTime="" setStartTime={leer}
          endDate="" setEndDate={leer} endTime="" setEndTime={leer}
          allDay={false} setAllDay={leer} isPublic setIsPublic={leer} canSetPublic isEdit={false}
          auftritt={{ zeigen, veranstalter: "", veranstalterUrl: "" }} setAuftritt={leer}
        />
      </QueryClientProvider>
    );
    const { rerender } = render(mit(false));
    expect(screen.getByLabelText("Auf der Website als Auftritt zeigen")).not.toBeChecked();
    expect(screen.queryByLabelText("Veranstalter")).toBeNull();
    rerender(mit(true));
    expect(screen.getByLabelText("Veranstalter")).toHaveAttribute("maxLength", String(TERMIN_GRENZEN.veranstalter));
    expect(screen.getByLabelText("Website des Veranstalters")).toBeInTheDocument();
  });
});
