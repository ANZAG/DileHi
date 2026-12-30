import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { Text } from "@/components/bibliothek/Bausteine";
import { fussText, inZentimeter, laengeText, mengeLesen, rechnerAbtrennen, type Laengenmass } from "@/lib/laengenmasse";
import { rechnerLesen } from "@/lib/laengenmasseLesen";
import { ordnerLesen, warnungen } from "@/lib/bibliothekDateien";

/** Der Längenrechner einer Themenseite: Block im Text, Umrechnung, Hinweise beim Einlesen. */

vi.mock("@/hooks/useBibliothek", () => ({
  useKartennummern: () => [false, () => {}],
  useBibliotheksrechte: () => ({ lesen: true, pflegen: false, gast: false }),
  useKarten: () => ({ data: [] }),
  useVerweise: () => ({ data: [] }),
  useBilder: () => ({ data: new Map() }),
  useTafeln: () => ({ data: [] }),
  useThemen: () => ({ data: [] }),
}));

const BLOCK = `auswahl: Musterstadt
menge: 12
einheit: fuss
vorbehalt: Nur angenommen.
masse:
  - { ort: Beispielburg, fuss: 30.6, zeit: um 1165, stufe: F, quelle: "Muster, S. 2", karten: [TST-0002] }
  - { ort: Musterstadt, fuss: 28.75, elle: 55.55, zeit: 1807, stufe: Q, quelle: "Muster, S. 1", karten: [TST-0001] }
`;
const TEXT = `Davor.\n\n\`\`\`laengenrechner\n${BLOCK}\`\`\`\n\nDanach.`;
const mass = rechnerLesen(BLOCK).rechner!.masse[1];

describe("Umrechnen", () => {
  it("rechnet in Zentimeter", () => {
    expect(inZentimeter(12, "fuss", mass)).toBe(345);
    expect(inZentimeter(12, "zoll", mass)).toBe(28.75);
    expect(inZentimeter(2, "elle", mass)).toBeCloseTo(111.1);
    expect(inZentimeter(1.5, "m", mass)).toBe(150);
    expect(inZentimeter(1, "elle", { ...mass, elle: undefined } as Laengenmass)).toBeNull();
  });

  it("schreibt Längen lesbar", () => {
    expect([laengeText(345), laengeText(28.75)]).toEqual(["3,45 m", "28,75 cm"]);
    expect([fussText(345, mass), fussText(100, mass), fussText(5, mass)]).toEqual(["12 Fuß", "3 Fuß 5,5 Zoll", "2 Zoll"]);
  });

  it("nimmt Komma und Punkt, sonst nichts", () => {
    expect([mengeLesen("3,5"), mengeLesen(" 12 "), mengeLesen("0.5")]).toEqual([3.5, 12, 0.5]);
    expect(["", "0", "-1", "zwölf", "1,2,3", "1e3"].map(mengeLesen)).toEqual(Array(6).fill(null));
  });
});

describe("Block", () => {
  it("trennt den Rechner vom Text", () => {
    expect(rechnerAbtrennen(TEXT).map((t) => t.art)).toEqual(["text", "rechner", "text"]);
    expect(rechnerAbtrennen("Nur Text.")).toEqual([{ art: "text", inhalt: "Nur Text." }]);
  });

  it("lässt unvollständige Maße weg und sagt, was fehlt", () => {
    const { rechner, meldungen } = rechnerLesen("auswahl: Nirgends\nmasse:\n  - { ort: A, fuss: 30, zeit: 1300, stufe: Q, quelle: x }\n  - { ort: B, fuss: lang, stufe: X }\n");
    expect(rechner?.masse.map((m) => m.ort)).toEqual(["A"]);
    expect(rechner?.auswahl).toBe("A");
    expect(meldungen).toEqual([
      "A: ohne Karte.", "B: ohne Karte.",
      "B erscheint nicht, es fehlt: fuss (Zahl in Zentimetern), stufe (Q, F oder A), zeit, quelle.",
      "auswahl: „Nirgends“ steht nicht unter „masse“.",
    ]);
    expect(rechnerLesen("masse: [").rechner).toBeNull();
    expect(rechnerLesen("nur Text").rechner).toBeNull();
  });

  it("meldet Mängel und unbekannte Karten beim Einlesen", () => {
    const seite = `---\nid: TST-mass\ndarstellung: TST\ntitel: Maß\nkapitel: 8\nstand: 2026-01-01\n---\n\n## Kurzantwort\n\n${TEXT.replace("karten: [TST-0001]", "karten: []")}`;
    const { eintraege } = ordnerLesen([{ id: "1", path: "themen/TST/TST-mass.md", size: 1, etag: null, modified: null, width: null, height: null, text: seite }]);
    const texte = warnungen(eintraege, { karten: ["TST-0001"], tafeln: [], themen: [], darstellungen: [] }).map((w) => JSON.stringify(w));
    expect(texte.some((t) => t.includes("laengenrechner: Musterstadt: ohne Karte."))).toBe(true);
    expect(texte.some((t) => t.includes("TST-0002"))).toBe(true);
  });
});

describe("Anzeige", () => {
  it("zeigt Ergebnis, Vorbehalt und Vergleich zwischen dem Text", async () => {
    render(<Text inhalt={TEXT} />);
    expect(screen.getByText("Davor.")).toBeInTheDocument();
    expect(await screen.findByText("Nur angenommen.")).toBeInTheDocument();
    expect(screen.getAllByText("3,45 m")).toHaveLength(2);
    expect(screen.getByText("3,67 m")).toBeInTheDocument();
    expect(screen.getByText("Danach.")).toBeInTheDocument();
  });

  it("rechnet beim Tippen neu und erklärt eine ungültige Eingabe", async () => {
    render(<Text inhalt={TEXT} />);
    const feld = await screen.findByLabelText("Anzahl");
    fireEvent.change(feld, { target: { value: "10" } });
    expect(screen.getAllByText("2,88 m")).toHaveLength(2);
    fireEvent.change(feld, { target: { value: "" } });
    expect(screen.getByText(/Gib eine Zahl über null ein/)).toBeInTheDocument();
  });
});
