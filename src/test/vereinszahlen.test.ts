import { afterEach, describe, expect, it, vi } from "vitest";
import { offenePlatzhalter, platzhalterEinsetzen, platzhalterWerte } from "@/lib/vereinszahlen.mjs";
import { ladeSeiteInSprache } from "@/daten/sprachen";
import { datenbank } from "./hilfe/nachbau";

afterEach(() => vi.restoreAllMocks());

// Zwischen Betrag und Währung steht ein geschütztes Leerzeichen, damit „€“
// nicht allein in die nächste Zeile rutscht.
const NB = "\u00a0";

describe("platzhalterWerte", () => {
  it("schreibt Zahl und Beitrag, wie man sie in der Sprache liest", () => {
    expect(platzhalterWerte({ members: 18, contribution: "36" })).toEqual({ mitglieder: "18", beitrag: `36${NB}€` });
    expect(platzhalterWerte({ members: 18, contribution: 36 }, "en")).toEqual({ mitglieder: "18", beitrag: "€36" });
    expect(platzhalterWerte({ members: 18, contribution: 36 }, "fr")).toEqual({ mitglieder: "18", beitrag: `36${NB}€` });
    expect(platzhalterWerte({ members: 18, contribution: 36.5 }).beitrag).toBe(`36,50${NB}€`);
  });

  it("zählt die Zeiten, damit eine neue nicht von Hand nachzutragen ist", () => {
    expect(platzhalterWerte({ members: 18, periods: 4 })).toEqual({ mitglieder: "18", zeiten: "4" });
  });

  it("lässt einen Wert weg, den es nicht gibt – kein „0 €“ ohne festen Beitrag", () => {
    expect(platzhalterWerte({ members: 18, contribution: null })).toEqual({ mitglieder: "18" });
    expect(platzhalterWerte({ members: 0, contribution: 0 })).toEqual({});
    expect(platzhalterWerte(null)).toEqual({});
  });
});

describe("platzhalterEinsetzen", () => {
  const seite = {
    content: [
      { type: "Textabschnitt", props: { inhalt: "<p>Heute sind wir {{mitglieder}} Mitglieder.</p>" } },
      { type: "Kennzahlen", props: { eintraege: [{ titel: "Beitrag", wert: "{{ beitrag }} im Jahr" }] } },
      { type: "Knopf", props: { ziel: "/kontakt", breite: 3 } },
    ],
  };

  it("ersetzt in jedem Baustein, auch in Listen", () => {
    const fertig = platzhalterEinsetzen(seite, { mitglieder: "18", beitrag: "36 €" });
    expect(fertig.content[0].props.inhalt).toBe("<p>Heute sind wir 18 Mitglieder.</p>");
    expect(fertig.content[1].props.eintraege?.[0].wert).toBe("36 € im Jahr");
    expect(fertig.content[2].props).toEqual({ ziel: "/kontakt", breite: 3 });
  });

  it("lässt einen Platzhalter ohne Wert stehen und meldet ihn", () => {
    const fertig = platzhalterEinsetzen(seite, { mitglieder: "18" });
    expect(fertig.content[1].props.eintraege?.[0].wert).toBe("{{ beitrag }} im Jahr");
    expect(offenePlatzhalter(fertig)).toEqual(["beitrag"]);
  });

  it("ändert das Original nicht", () => {
    platzhalterEinsetzen(seite, { mitglieder: "18" });
    expect(seite.content[0].props.inhalt).toContain("{{mitglieder}}");
  });
});

describe("Die öffentliche Seite", () => {
  const SEITE = {
    id: "s1", slug: "verein", title: "Verein", seo_title: null,
    seo_description: "Wir sind {{mitglieder}} Mitglieder.",
    content: { content: [{ type: "Textabschnitt", props: { inhalt: "<p>{{mitglieder}} Mitglieder, {{beitrag}} im Jahr</p>" } }] },
  };

  it("zeigt die aktuellen Zahlen statt der Platzhalter", async () => {
    datenbank({
      "select site_pages": { data: SEITE },
      "rpc public_site_figures": { data: [{ members: 18, contribution: 36 }] },
    });
    const ergebnis = await ladeSeiteInSprache("verein", "de");
    expect(JSON.stringify(ergebnis?.page.content)).toContain(`18 Mitglieder, 36${NB}€ im Jahr`);
    expect(ergebnis?.page.seo_description).toBe("Wir sind 18 Mitglieder.");
  });

  it("erscheint auch, wenn die Zahlen nicht zu haben sind", async () => {
    datenbank({
      "select site_pages": { data: SEITE },
      "rpc public_site_figures": { data: null, error: { message: "weg" } },
    });
    const ergebnis = await ladeSeiteInSprache("verein", "de");
    expect(JSON.stringify(ergebnis?.page.content)).toContain("{{mitglieder}} Mitglieder");
  });
});
