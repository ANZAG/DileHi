import { describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { Link, MemoryRouter, Route, Routes } from "react-router-dom";
import { VerlassenSchutz } from "@/components/ui/verlassenSchutz";

/** jsdom kennt kein PointerEvent, deshalb trägt ein MouseEvent die gedrückte Taste. */
const druck = () => new MouseEvent("pointerdown", { bubbles: true, button: 0 });

/** Ungespeicherte Änderungen halten Links innerhalb der Anwendung an (components/ui/verlassenSchutz.tsx). */
function Seite({ aktiv }: { aktiv: boolean }) {
  return (
    <MemoryRouter initialEntries={["/formular"]}>
      <Routes>
        <Route path="/formular" element={<><Link to="/woanders">Weg</Link><VerlassenSchutz aktiv={aktiv} /></>} />
        <Route path="/woanders" element={<p>Angekommen</p>} />
      </Routes>
    </MemoryRouter>
  );
}

describe("VerlassenSchutz", () => {
  it("lässt ohne Änderungen durch", () => {
    render(<Seite aktiv={false} />);
    fireEvent.click(screen.getByText("Weg"));
    expect(screen.getByText("Angekommen")).toBeInTheDocument();
  });

  it("fragt bei Änderungen erst nach", () => {
    render(<Seite aktiv />);
    fireEvent.click(screen.getByText("Weg"));
    expect(screen.queryByText("Angekommen")).not.toBeInTheDocument();
    expect(screen.getByRole("group", { name: /ungespeicherte Änderungen/ })).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Abbrechen" }));
    expect(screen.queryByRole("group")).not.toBeInTheDocument();

    fireEvent.click(screen.getByText("Weg"));
    vi.useFakeTimers();
    fireEvent(screen.getByRole("button", { name: "Zum Verlassen gedrückt halten" }), druck());
    act(() => { vi.advanceTimersByTime(1500); });
    vi.useRealTimers();
    expect(screen.getByText("Angekommen")).toBeInTheDocument();
  });
});
