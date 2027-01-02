import { afterEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { merker } from "@/lib/merker";

/** Die neue Ansicht gilt für alle; zurück geht es je Gerät im Kontomenü. */

vi.mock("@/hooks/useAuth", () => ({ useAuth: () => ({ user: { id: "1" }, loading: false, signOut: vi.fn() }) }));
vi.mock("@/hooks/useModule", () => ({ useModule: () => ({ data: undefined }) }));
vi.mock("@/neu/hooks/useBereiche", () => ({ useOffeneBeitraege: () => 0 }));
vi.mock("@/hooks/useSprache", () => ({ useSprache: () => ({ sprache: "de", t: { benutzermenue: "Mein Konto", meinBeitrag: "Mein Beitrag" } }) }));
vi.mock("@/components/Sprachwahl", () => ({ default: () => null }));
vi.mock("@/components/onboarding/NeuHier", () => ({ TourKnopf: () => null }));
vi.mock("@/components/intern/FehlendesRecht", () => ({ FehlendesRecht: () => null }));

afterEach(() => {
  merker.setze("bisherige-ansicht", null);
  vi.resetModules();
});

async function kontomenue(pfad: "öffentlich und bisher" | "neu") {
  const { default: Benutzermenue } = pfad === "neu"
    ? await import("@/neu/components/Benutzermenue")
    : await import("@/components/Benutzermenue");
  render(<MemoryRouter><Benutzermenue /></MemoryRouter>);
  fireEvent.click(screen.getByLabelText("Mein Konto"));
}

describe("Neue Ansicht", () => {
  it("gilt ohne eigene Wahl", async () => {
    expect((await import("@/lib/neueAnsicht")).NEUE_ANSICHT).toBe(true);
  });

  it("lässt jeden im Kontomenü zur bisherigen zurück", async () => {
    await kontomenue("neu");
    expect(screen.getByText("Zur bisherigen Ansicht")).toBeInTheDocument();
  });

  it("führt aus der bisherigen wieder zur neuen", async () => {
    merker.setze("bisherige-ansicht", "1");
    await kontomenue("öffentlich und bisher");
    expect(screen.getByText("Zur neuen Ansicht")).toBeInTheDocument();
  });

  it("nennt auf den öffentlichen Seiten den Beitrag, aber keinen Wechsel", async () => {
    await kontomenue("öffentlich und bisher");
    expect(screen.getByText("Mein Beitrag")).toBeInTheDocument();
    expect(screen.queryByText(/Ansicht/)).toBeNull();
  });

  it.each([
    ["ohne Wahl der neue Seitenkopf ohne Pfad", null, false, false],
    ["ohne Wahl auch für Gäste der Bibliothek der neue", null, true, false],
    ["zurückgewechselt der bisherige mit Pfad", "1", false, true],
  ])("%s", async (_, gewaehlt, gast, mitPfad) => {
    merker.setze("bisherige-ansicht", gewaehlt);
    const { Seitenkopf } = await import("@/components/intern/Seitenkopf");
    render(<MemoryRouter><Seitenkopf titel="Ein Band" krumen={[{ label: "Bibliothek", to: "/intern/bibliothek" }]} gast={gast} /></MemoryRouter>);
    expect(!!screen.queryByRole("navigation", { name: "Pfad" })).toBe(mitPfad);
  });
});
