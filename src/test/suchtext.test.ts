import { describe, expect, it } from "vitest";
import { inPaketen, type SeiteMitText } from "../../supabase/functions/_shared/suchtext";

const buch = (n: number): SeiteMitText[] => Array.from({ length: n }, (_, i) => ({ seite: i + 1, text: `Seite ${i + 1}` }));

describe("inPaketen", () => {
  it("schreibt jede Seite genau einmal und in der richtigen Reihenfolge", async () => {
    const geschrieben: number[] = [];
    await inPaketen(buch(548), async (p) => { geschrieben.push(...p.map((s) => s.seite)); return null; });
    expect(geschrieben).toEqual(buch(548).map((s) => s.seite));
  });

  it("schreibt kleinere Pakete, wenn die Datenbank abbricht, und lässt keine Seite aus", async () => {
    const geschrieben: number[] = [];
    await inPaketen(buch(130), async (p) => {
      if (p.length > 10) return new Error("canceling statement due to statement timeout");
      geschrieben.push(...p.map((s) => s.seite));
      return null;
    });
    expect(geschrieben).toEqual(buch(130).map((s) => s.seite));
  });

  it("meldet den Fehler, wenn nicht einmal eine Seite geht", async () => {
    const fehler = new Error("Verbindung verloren");
    await expect(inPaketen(buch(3), async () => fehler)).rejects.toBe(fehler);
  });
});
