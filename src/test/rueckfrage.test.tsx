import { describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { Rueckfrage, RueckfrageMitGrund } from "@/components/ui/rueckfrage";

/** jsdom kennt kein PointerEvent, deshalb trägt ein MouseEvent die gedrückte Taste. */
const druck = () => new MouseEvent("pointerdown", { bubbles: true, button: 0 });

/** Hält einen Knopf so lange gedrückt, bis er auslöst. */
const halte = (knopf: HTMLElement) => {
  vi.useFakeTimers();
  fireEvent(knopf, druck());
  act(() => { vi.advanceTimersByTime(1500); });
  vi.useRealTimers();
};

/** Rückfragen in der Zeile statt confirm() und prompt() (components/ui/rueckfrage.tsx). */
describe("Rueckfrage", () => {
  it("nennt den Eintrag und legt den Fokus auf Abbrechen", () => {
    render(<Rueckfrage frage="Seite „Start“ löschen?" onBestaetigen={() => {}} onAbbrechen={() => {}} />);
    expect(screen.getByRole("group", { name: "Seite „Start“ löschen?" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Abbrechen" })).toHaveFocus();
  });

  it("löscht erst, wenn der Knopf gehalten wird", () => {
    const ja = vi.fn();
    render(<Rueckfrage frage="Löschen?" onBestaetigen={ja} onAbbrechen={() => {}} />);
    const knopf = screen.getByRole("button", { name: "Zum Löschen gedrückt halten" });
    fireEvent(knopf, druck());
    fireEvent.pointerUp(knopf);
    expect(ja).not.toHaveBeenCalled();
    halte(knopf);
    expect(ja).toHaveBeenCalledOnce();
  });

  it("bricht mit Escape ab", () => {
    const nein = vi.fn();
    render(<Rueckfrage frage="Löschen?" onBestaetigen={() => {}} onAbbrechen={nein} />);
    fireEvent.keyDown(screen.getByRole("button", { name: "Abbrechen" }), { key: "Escape" });
    expect(nein).toHaveBeenCalledOnce();
  });
});

describe("RueckfrageMitGrund", () => {
  it("gibt die Begründung ohne Leerraum weiter", () => {
    const ja = vi.fn();
    render(<RueckfrageMitGrund frage="Warum abgelehnt?" bestaetigen="Ablehnen" onBestaetigen={ja} onAbbrechen={() => {}} />);
    const feld = screen.getByLabelText("Warum abgelehnt?");
    expect(feld).toHaveFocus();
    fireEvent.change(feld, { target: { value: "  Beleg fehlt " } });
    fireEvent.click(screen.getByRole("button", { name: "Ablehnen" }));
    expect(ja).toHaveBeenCalledWith("Beleg fehlt");
  });

  it("lässt sich als Pflichtfeld nicht leer bestätigen", () => {
    render(<RueckfrageMitGrund frage="Warum?" bestaetigen="Zurücknehmen" pflicht onBestaetigen={() => {}} onAbbrechen={() => {}} />);
    expect(screen.getByRole("button", { name: "Zurücknehmen" })).toBeDisabled();
  });

  it("verwirft geschriebenen Text erst beim zweiten Escape", () => {
    const nein = vi.fn();
    render(<RueckfrageMitGrund frage="Warum?" bestaetigen="Ablehnen" onBestaetigen={() => {}} onAbbrechen={nein} />);
    const feld = screen.getByLabelText("Warum?");
    fireEvent.keyDown(feld, { key: "Escape" });
    expect(nein).toHaveBeenCalledOnce();

    nein.mockClear();
    fireEvent.change(feld, { target: { value: "Beleg fehlt" } });
    fireEvent.keyDown(feld, { key: "Escape" });
    expect(nein).not.toHaveBeenCalled();
    expect(screen.getByText("Noch einmal Escape verwirft den Text.")).toBeInTheDocument();
    fireEvent.keyDown(feld, { key: "Escape" });
    expect(nein).toHaveBeenCalledOnce();
  });
});
