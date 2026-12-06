// @vitest-environment node
import { kategorieSchluessel } from "@/daten/kategorien";
import { describe, expect, it, vi, beforeEach } from "vitest";
import { QueryClient } from "@tanstack/react-query";

/**
 * Damit die Kategorie-Knöpfe nicht hängen bleiben.
 *
 * Wer unter „Kategorien" etwas anlegt oder umbenennt, soll in Galerie,
 * Quellen und Besucher-Highlights die neuen Knöpfe sehen, ohne die Seite neu
 * zu laden.
 *
 * Dazwischen liegen zwei Zwischenspeicher übereinander: der Merker in
 * auswahl.ts (60 Sekunden, damit der Seiteneditor nicht bei jedem Tastendruck
 * fragt) und die Abfrage in useKategorien (fünf Minuten). Geprüft wird, dass
 * die Verwaltung beide leert.
 */

const zeilen: { wert: { key: string; label: string }[] } = { wert: [] };
let abfragen = 0;

vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    from: () => ({
      select: () => ({
        order: () => {
          abfragen += 1;
          return Promise.resolve({ data: zeilen.wert, error: null });
        },
      }),
    }),
  },
}));

const { kategorieAuswahl } = await import("@/components/sitebuilder/auswahl");
const { kategorienAktualisieren, KATEGORIEN_SCHLUESSEL } = await import("@/hooks/useKategorien");

beforeEach(() => {
  abfragen = 0;
  zeilen.wert = [{ key: "lagerleben", label: "Lagerleben" }];
});

describe("Kategorien auffrischen", () => {
  it("leert den Merker, aus dem der Seiteneditor liest", async () => {
    const qc = new QueryClient();
    kategorienAktualisieren(qc); // sauber anfangen

    expect((await kategorieAuswahl())[0].label).toBe("Lagerleben");
    // Zweiter Aufruf: aus dem Merker, ohne neue Abfrage.
    await kategorieAuswahl();
    expect(abfragen).toBe(1);

    // Jemand benennt um.
    zeilen.wert = [{ key: "lagerleben", label: "Lager und Leben" }];
    expect((await kategorieAuswahl())[0].label, "noch aus dem Merker").toBe("Lagerleben");

    kategorienAktualisieren(qc);
    expect((await kategorieAuswahl())[0].label).toBe("Lager und Leben");
    expect(abfragen).toBe(2);
  });

  it("frischt die Abfrage auf, aus der die Knöpfe kommen", () => {
    const qc = new QueryClient();
    qc.setQueryData([...KATEGORIEN_SCHLUESSEL], [{ value: "alt", label: "Alt" }]);
    expect(qc.getQueryState([...KATEGORIEN_SCHLUESSEL])?.isInvalidated).toBe(false);

    kategorienAktualisieren(qc);

    expect(
      qc.getQueryState([...KATEGORIEN_SCHLUESSEL])?.isInvalidated,
      "Die Knöpfe in Galerie, Quellen und Highlights bleiben sonst stehen"
    ).toBe(true);
  });

  it("frischt auch die Liste in der Verwaltung auf", () => {
    const qc = new QueryClient();
    qc.setQueryData(kategorieSchluessel.liste(), []);
    kategorienAktualisieren(qc);
    expect(qc.getQueryState(kategorieSchluessel.liste())?.isInvalidated).toBe(true);
  });

  it("wird von der Kategorienverwaltung auch benutzt", async () => {
    // Sonst steht die Stelle da und niemand ruft sie auf.
    const { readFileSync } = await import("node:fs");
    const code = readFileSync("src/components/admin/KategorienAdmin.tsx", "utf-8");
    expect(code).toContain("kategorienAktualisieren");
  });
});
