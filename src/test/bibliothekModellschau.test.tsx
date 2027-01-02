import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import type { Modellblick, Modellschau as Schau, Schaustueck } from "@/lib/bibliothekKapitel";
import { Modellschau } from "@/neu/components/bibliothek/Modellschau";

/** Gewänder durchschalten: Ansicht und Länge bleiben gewählt. */

vi.mock("@/neu/hooks/useNaehe", () => ({ useNaehe: () => false }));
vi.mock("@/hooks/useBibliothek", () => ({ useBildAdresse: () => null, useModelldatei: () => ({ data: undefined, isError: false }) }));
vi.mock("@/lib/schauszene", () => ({ richteSchauEin: () => { throw new Error("Im Test gibt es kein WebGL."); } }));

const ansichten = (datei: string, ...namen: string[]): Modellblick[] => namen.map((name) => ({ name, modell: `TST/${datei}.glb`, gestalt: name }));
const teile = (mass: string) => [{ name: "Bahn", knoten: ["Vorn"], mass }];
const TUNIKA: Schaustueck = { id: "tunika", name: "Tunika", fassung: "Lang", teile: teile("165 cm"), ansichten: ansichten("lang", "Schnittteile", "Genäht", "Getragen") };
const KURZ: Schaustueck = { ...TUNIKA, id: "kurz", fassung: "Kurz", teile: teile("140 cm"), ansichten: ansichten("kurz", "Schnittteile", "Genäht", "Getragen") };
const SKAPULIER: Schaustueck = { id: "skapulier", name: "Skapulier", fassung: "Lang", ansichten: ansichten("skapulier", "Schnittteile", "Genäht", "Getragen", "Kapuze abgesetzt") };
const SKAPULIER_KURZ: Schaustueck = { ...SKAPULIER, id: "skapulier-kurz", fassung: "Kurz", ansichten: ansichten("skapulier-kurz", "Genäht", "Getragen", "Kapuze abgesetzt") };
const KUKULLE: Schaustueck = { id: "kukulle", name: "Kukulle", ansichten: ansichten("kukulle", "Schnittteile", "Genäht", "Getragen", "Kapuze abgesetzt") };
const HABIT = { id: "habit", name: "Habit", fassungen: "Länge der Tunika", stuecke: [TUNIKA, KURZ, SKAPULIER, SKAPULIER_KURZ, KUKULLE] };

const zeige = (schau: Schau) => render(<MemoryRouter><Modellschau schau={schau} gruppe={null} nummern={new Map()} /></MemoryRouter>);
const druecke = (name: string) => fireEvent.click(screen.getByRole("button", { name }));
const gedrueckt = (gruppe: string) => within(screen.getByRole("group", { name: gruppe })).getAllByRole("button", { pressed: true }).map((k) => k.textContent);
const reihe = (gruppe: string) => within(screen.getByRole("group", { name: gruppe })).getAllByRole("button").map((k) => k.textContent);

describe("Gewänder durchschalten", () => {
  beforeEach(() => { zeige({ gruppen: [HABIT] }); });

  it("zeigt Fassungen unter einem Reiter", () => {
    expect(reihe("Auswahl")).toEqual(["Tunika", "Skapulier", "Kukulle"]);
    expect(gedrueckt("Länge der Tunika")).toEqual(["Lang"]);
    druecke("Kurz");
    expect(gedrueckt("Auswahl")).toEqual(["Tunika"]);
    expect(screen.getByText("140 cm")).toBeInTheDocument();
  });

  it("behält Ansicht und Länge, auch über ein Gewand ohne Längen hinweg", () => {
    druecke("Kurz");
    druecke("Getragen");
    druecke("Skapulier");
    expect([gedrueckt("Ansicht"), gedrueckt("Länge der Tunika")]).toEqual([["Getragen"], ["Kurz"]]);
    druecke("Kukulle");
    expect(gedrueckt("Ansicht")).toEqual(["Getragen"]);
    expect(screen.queryByRole("group", { name: "Länge der Tunika" })).not.toBeInTheDocument();
    druecke("Tunika");
    expect([gedrueckt("Ansicht"), gedrueckt("Länge der Tunika")]).toEqual([["Getragen"], ["Kurz"]]);
  });

  it("zeigt Schnittteile auch, wenn es sie nur in der anderen Länge gibt, und merkt sich die Länge trotzdem", () => {
    druecke("Kurz");
    druecke("Skapulier");
    expect(gedrueckt("Ansicht")).toEqual(["Schnittteile"]);
    expect(screen.queryByRole("group", { name: "Länge der Tunika" })).not.toBeInTheDocument();
    druecke("Genäht");
    expect(gedrueckt("Länge der Tunika")).toEqual(["Kurz"]);
    druecke("Schnittteile");
    expect(gedrueckt("Ansicht")).toEqual(["Schnittteile"]);
  });

  it("nimmt „Getragen“, wo sich keine Kapuze absetzen lässt", () => {
    druecke("Skapulier");
    druecke("Kapuze abgesetzt");
    druecke("Tunika");
    expect(gedrueckt("Ansicht")).toEqual(["Getragen"]);
    druecke("Kukulle");
    expect(gedrueckt("Ansicht")).toEqual(["Kapuze abgesetzt"]);
  });
});

it("Geräte beginnen mit ihrer ersten Ansicht", () => {
  const geraet = (name: string): Schaustueck => ({ id: name, name, ansichten: ansichten(name, "Ganz", "Nur der Kopf") });
  zeige({ gruppen: [{ id: "stein", name: "Stein", stuecke: [geraet("Fläche"), geraet("Spitze")] }, { id: "holz", name: "Holz", stuecke: [geraet("Axt")] }] });
  druecke("Nur der Kopf");
  druecke("Spitze");
  expect(gedrueckt("Ansicht")).toEqual(["Ganz"]);
});
