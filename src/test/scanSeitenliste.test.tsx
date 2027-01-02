import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { Seitenliste } from "@/components/scan/Seitenliste";
import type { Aufnahme } from "@/lib/scan/speicher";

/** Gegenlesen: Der Hinweis steht nur unter Seiten mit unsicheren Wörtern und öffnet die richtige Seite. */
describe("Seitenliste: Gegenlesen", () => {
  const aufnahmen = [
    { id: "a1", seiten: [{ id: "s1", bildId: "b1", breite: 100, hoehe: 140 }, { id: "s2", bildId: "b2", breite: 100, hoehe: 140 }] },
  ] as unknown as Aufnahme[];
  const leer = () => undefined;

  it("zeigt die Zahl der unsicheren Wörter und meldet die Seite", () => {
    const gegenlesen = vi.fn();
    render(
      <Seitenliste
        aufnahmen={aufnahmen}
        bilder={new Map()}
        ocr={{
          s1: { zustand: "fertig", sicherheit: 88, schrift: "antiqua", woerter: 300, zweifelhaft: 7 },
          s2: { zustand: "fertig", sicherheit: 95, schrift: "antiqua", woerter: 280, zweifelhaft: 0 },
        }}
        onVerschieben={leer} onAufnahmeLoeschen={leer} onSeiteLoeschen={leer} onZuschneiden={leer}
        onSeiteDrehen={leer} onNeuLesen={leer} onErsetzen={leer} onGegenlesen={gegenlesen}
      />
    );
    expect(screen.getAllByText(/gegenlesen/)).toHaveLength(1);
    fireEvent.click(screen.getByText("7 Wörter gegenlesen"));
    expect(gegenlesen).toHaveBeenCalledWith({ id: "s1", bildId: "b1", nummer: 1 });
  });
});

/** Doppelseiten: tauschen und umdrehen; Seiten, die der Server liest. */
describe("Seitenliste: Knöpfe je Aufnahme und Lesestand", () => {
  const doppel = [
    { id: "a1", seiten: [{ id: "s1", bildId: "b1", breite: 100, hoehe: 140 }, { id: "s2", bildId: "b2", breite: 100, hoehe: 140 }] },
    { id: "a2", seiten: [{ id: "s3", bildId: "b3", breite: 100, hoehe: 140 }] },
  ] as unknown as Aufnahme[];
  const leer = () => undefined;

  it("tauscht nur bei Doppelseiten, dreht jede Aufnahme und kündigt den Text an", () => {
    const tauschen = vi.fn();
    const umdrehen = vi.fn();
    render(
      <Seitenliste
        aufnahmen={doppel}
        bilder={new Map()}
        ocr={{ s1: { zustand: "fertig", sicherheit: 90, schrift: "antiqua", woerter: 300, zweifelhaft: 0 }, s2: { zustand: "nachts" }, s3: { zustand: "nachts" } }}
        onVerschieben={leer} onAufnahmeLoeschen={leer} onSeiteLoeschen={leer} onZuschneiden={leer}
        onSeiteDrehen={leer} onNeuLesen={leer} onErsetzen={leer} onTauschen={tauschen} onUmdrehen={umdrehen}
      />
    );
    fireEvent.click(screen.getByLabelText("Seite 1 bearbeiten"));
    fireEvent.click(screen.getByText("Seiten tauschen"));
    expect(tauschen).toHaveBeenCalledWith("a1");
    fireEvent.click(screen.getByLabelText("Seite 3 bearbeiten"));
    expect(screen.queryByText("Seiten tauschen")).toBeNull();
    fireEvent.click(screen.getByText("Auf den Kopf drehen"));
    expect(umdrehen).toHaveBeenCalledWith("a2");
    expect(screen.getAllByText("Text folgt")).toHaveLength(2);
  });
});

/** Dickes Buch: nur die letzten Aufnahmen, Vorschaubilder nur für sie, ältere auf Wunsch. */
describe("Seitenliste: viele Seiten", () => {
  const leer = () => undefined;
  const viele = Array.from({ length: 30 }, (_, i) => ({
    id: `a${i}`,
    seiten: [{ id: `s${i}`, bildId: `b${i}`, breite: 100, hoehe: 140 }],
  })) as unknown as Aufnahme[];

  it("zeigt die letzten zwölf mit richtiger Seitenzahl und holt nur deren Bilder", () => {
    const noetig = vi.fn();
    render(
      <Seitenliste
        aufnahmen={viele} bilder={new Map()} ocr={{}}
        onVerschieben={leer} onAufnahmeLoeschen={leer} onSeiteLoeschen={leer} onZuschneiden={leer}
        onSeiteDrehen={leer} onNeuLesen={leer} onErsetzen={leer} onBilderNoetig={noetig}
      />
    );
    expect(screen.getByText("S. 1–18 sind ausgeblendet.")).toBeTruthy();
    expect(screen.queryByText("Seite 18")).toBeNull();
    expect(screen.getByText("Seite 19")).toBeTruthy();
    expect(screen.getByText("Seite 30")).toBeTruthy();
    expect(noetig).toHaveBeenCalledWith(Array.from({ length: 12 }, (_, i) => `b${i + 18}`));
    fireEvent.click(screen.getByText("Alle zeigen"));
    expect(screen.getByText("Seite 1")).toBeTruthy();
    expect(screen.queryByText(/ausgeblendet/)).toBeNull();
  });
});
