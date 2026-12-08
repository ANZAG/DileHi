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
