import { describe, expect, it, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import FormFieldRenderer from "@/components/event-forms/FormFieldRenderer";
import type { FormField } from "@/components/event-forms/types";

/**
 * Zeilen zum Ankreuzen.
 *
 * Die Beschriftung gehört zum Häkchen: Sie sieht anklickbar aus, also muss
 * sie es auch sein – sonst muss man das kleine Kästchen treffen. Auf dem
 * Handy ist das der Unterschied zwischen „geht“ und „geht nicht“, und man
 * merkt es beim Entwickeln nicht, weil man mit der Maus genau zielt.
 */

function feld(overrides: Partial<FormField>): FormField {
  return {
    id: "f1",
    label: "Testfrage",
    type: "multi_select",
    required: false,
    order_index: 0,
    ...overrides,
  } as FormField;
}

describe("Ankreuzen über die Beschriftung", () => {
  it("Mehrfachauswahl: Klick auf den Text wählt aus", () => {
    const onChange = vi.fn();
    render(
      <FormFieldRenderer
        field={feld({ options: ["Reise mit eigenem PKW an", "Kann einen Anhänger stellen"] })}
        value={[]}
        onChange={onChange}
      />
    );

    fireEvent.click(screen.getByText("Reise mit eigenem PKW an"));
    expect(onChange).toHaveBeenCalledWith(["Reise mit eigenem PKW an"]);
  });

  it("Mehrfachauswahl: nochmal klicken nimmt die Auswahl zurück", () => {
    const onChange = vi.fn();
    render(
      <FormFieldRenderer
        field={feld({ options: ["Kochen", "Einkaufen"] })}
        value={["Kochen"]}
        onChange={onChange}
      />
    );

    fireEvent.click(screen.getByText("Kochen"));
    expect(onChange).toHaveBeenCalledWith([]);
  });

  it("Einzelnes Ankreuzfeld: Klick auf den Text schaltet um", () => {
    const onChange = vi.fn();
    render(
      <FormFieldRenderer
        field={feld({ type: "checkbox", label: "Ich habe die Satzung gelesen" })}
        value={false}
        onChange={onChange}
      />
    );

    fireEvent.click(screen.getByText("Ich habe die Satzung gelesen"));
    expect(onChange).toHaveBeenCalledWith(true);
  });

  it("Helferaufgaben: Klick auf den Text wählt aus", () => {
    const onChange = vi.fn();
    render(
      <FormFieldRenderer
        field={feld({
          type: "helper_tasks",
          label: "Wobei kannst du helfen?",
          settings: { tasks: [{ key: "kochen", label: "Kochen" }] },
        })}
        value={[]}
        onChange={onChange}
      />
    );

    fireEvent.click(screen.getByText("Kochen"));
    expect(onChange).toHaveBeenCalledWith(["kochen"]);
  });

  it("Helferaufgaben stehen ohne Rahmen da – wie alle anderen Zeilen auch", () => {
    const { container } = render(
      <FormFieldRenderer
        field={feld({
          type: "helper_tasks",
          label: "Wobei kannst du helfen?",
          settings: { tasks: [{ key: "kochen", label: "Kochen" }] },
        })}
        value={[]}
        onChange={vi.fn()}
      />
    );

    const zeile = container.querySelector("label");
    expect(zeile?.className).not.toMatch(/\bborder\b/);
  });
});

/**
 * Beschriftung und Feld gehören zusammen.
 *
 * Sichtbar fällt es nicht auf, wenn sie getrennt sind; der Screenreader liest
 * dann ein Feld ohne Namen vor, und ein Tipp auf die Beschriftung setzt den
 * Cursor nicht ins Feld. Der Renderer füllt den öffentlichen Aufnahmeantrag
 * und die Anmeldung zu Veranstaltungen.
 */
describe("Beschriftung, Pflicht und Zweck", () => {
  it("Textfeld: die Beschriftung benennt das Feld", () => {
    render(<FormFieldRenderer field={feld({ type: "text", label: "Vorname" })} value="" onChange={vi.fn()} />);
    expect(screen.getByLabelText("Vorname").tagName).toBe("INPUT");
  });

  it("Pflichtfeld: als Pflicht ausgezeichnet, das Sternchen wird nicht vorgelesen", () => {
    render(<FormFieldRenderer field={feld({ type: "text", label: "Vorname", required: true })} value="" onChange={vi.fn()} />);
    // Über die Rolle gesucht: Deren Name lässt Verborgenes weg, wie der Screenreader.
    expect(screen.getByRole("textbox", { name: "Vorname" }).getAttribute("aria-required")).toBe("true");
    expect(screen.getByText("*").getAttribute("aria-hidden")).toBe("true");
  });

  it("Hinweistext hängt am Feld", () => {
    render(
      <FormFieldRenderer
        field={feld({ type: "date", label: "Geburtsdatum", description: "Für die Mitgliederliste" })}
        value=""
        onChange={vi.fn()}
      />
    );
    const hinweis = screen.getByText("Für die Mitgliederliste");
    expect(screen.getByLabelText("Geburtsdatum").getAttribute("aria-describedby")).toBe(hinweis.id);
  });

  it("Mehrfachauswahl: die Frage benennt die Gruppe, nicht ein einzelnes Häkchen", () => {
    render(<FormFieldRenderer field={feld({ options: ["Kochen", "Einkaufen"] })} value={[]} onChange={vi.fn()} />);
    expect(screen.getByRole("group", { name: "Testfrage" })).toBeTruthy();
  });

  it("Zweck: der Browser darf ausfüllen und zeigt die passende Tastatur", () => {
    render(
      <FormFieldRenderer
        field={feld({ type: "text", label: "E-Mail" })}
        value=""
        onChange={vi.fn()}
        zweck={{ autoComplete: "email", type: "email" }}
      />
    );
    const eingabe = screen.getByLabelText("E-Mail");
    expect(eingabe.getAttribute("autocomplete")).toBe("email");
    expect(eingabe.getAttribute("type")).toBe("email");
  });

  it("Zwischenüberschrift: auf einer eigenen Seite eine Ebene höher", () => {
    render(
      <FormFieldRenderer
        field={feld({ type: "section", label: "Persönliches" })}
        value={null}
        onChange={vi.fn()}
        abschnittEbene={2}
      />
    );
    expect(screen.getByRole("heading", { level: 2, name: "Persönliches" })).toBeTruthy();
  });
});
