import { afterEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { merker } from "@/lib/merker";

/** Wer den neuen Mitgliederbereich einschalten kann und wo er dann erscheint. */

const konto = { user: { id: "1" }, loading: false, signOut: vi.fn(), rechte: [] as string[], hasPermission: (r: string) => konto.rechte.includes(r) };
vi.mock("@/hooks/useAuth", () => ({ useAuth: () => konto }));
vi.mock("@/hooks/useSprache", () => ({ useSprache: () => ({ sprache: "de", t: { benutzermenue: "Mein Konto" } }) }));
vi.mock("@/components/Sprachwahl", () => ({ default: () => null }));
vi.mock("@/components/onboarding/NeuHier", () => ({ TourKnopf: () => null }));
vi.mock("@/components/intern/FehlendesRecht", () => ({ FehlendesRecht: () => null }));

afterEach(() => {
  merker.setze("neue-ansicht", null);
  vi.resetModules();
});

async function kontomenue() {
  const { default: Benutzermenue } = await import("@/components/Benutzermenue");
  render(<MemoryRouter><Benutzermenue /></MemoryRouter>);
  fireEvent.click(screen.getByLabelText("Mein Konto"));
}

describe("Neue Ansicht", () => {
  it("bietet sie nur an, wer in die Verwaltung darf", async () => {
    konto.rechte = [];
    await kontomenue();
    expect(screen.queryByText("Neue Ansicht ausprobieren")).toBeNull();
  });

  it("steht im Kontomenü der Verwaltung", async () => {
    konto.rechte = ["admin.access"];
    await kontomenue();
    expect(screen.getByText("Neue Ansicht ausprobieren")).toBeInTheDocument();
  });

  it.each([
    ["ohne Wahl der bisherige Seitenkopf mit Pfad", null, false, true],
    ["eingeschaltet der neue ohne Pfad", "1", false, false],
    ["eingeschaltet auch für Gäste der Bibliothek der neue", "1", true, false],
  ])("%s", async (_, gewaehlt, gast, mitPfad) => {
    merker.setze("neue-ansicht", gewaehlt);
    const { Seitenkopf } = await import("@/components/intern/Seitenkopf");
    render(<MemoryRouter><Seitenkopf titel="Ein Band" krumen={[{ label: "Bibliothek", to: "/intern/bibliothek" }]} gast={gast} /></MemoryRouter>);
    expect(!!screen.queryByRole("navigation", { name: "Pfad" })).toBe(mitPfad);
  });
});
