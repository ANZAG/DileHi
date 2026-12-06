import { describe, expect, it } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { Link, MemoryRouter, Route, Routes } from "react-router-dom";
import { VerlassenSchutz } from "@/components/ui/verlassenSchutz";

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
    fireEvent.click(screen.getByRole("button", { name: "Verlassen" }));
    expect(screen.getByText("Angekommen")).toBeInTheDocument();
  });
});
