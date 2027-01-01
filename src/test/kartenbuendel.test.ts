import { describe, expect, it } from "vitest";
import { buendle, type KartenOrt } from "@/neu/components/karte/buendel";

const ort = (name: string, lat: number, lng: number, mitglieder: number, termine = 0): KartenOrt => ({
  schluessel: `${termine ? "t" : "m"}|${name}`,
  name,
  lat,
  lng,
  mitglieder: Array.from({ length: mitglieder }, (_, i) => `Mitglied ${i}`),
  termine: Array.from({ length: termine }, (_, i) => ({ id: `${name}${i}`, title: name, start_date: "2027-05-01", all_day: true, location: name })),
});

describe("Orte auf der Mitgliederkarte bündeln", () => {
  const mainz = ort("Mainz", 50.0, 8.27, 3);
  const wiesbaden = ort("Wiesbaden", 50.08, 8.24, 2);
  const koeln = ort("Köln", 50.94, 6.96, 1);

  it("fasst von weitem zusammen und trennt aus der Nähe", () => {
    expect(buendle([wiesbaden, koeln, mainz], 5).map((b) => [b.orte.map((o) => o.name), b.zahl])).toEqual([
      [["Mainz", "Wiesbaden"], 5],
      [["Köln"], 1],
    ]);
    expect(buendle([wiesbaden, koeln, mainz], 11)).toHaveLength(3);
  });

  it("zählt jedes Mitglied auf jeder Stufe genau einmal", () => {
    for (let zoom = 2; zoom <= 16; zoom += 0.5) {
      expect(buendle([wiesbaden, koeln, mainz], zoom).reduce((s, b) => s + b.zahl, 0)).toBe(6);
    }
  });

  it("hält Mitglieder und Veranstaltungen getrennt und rückt die Veranstaltung zur Seite", () => {
    const [wohnort, termin] = buendle([mainz, ort("Messe Mainz", 50.0, 8.27, 0, 1)], 8);
    expect([wohnort.art, termin.art]).toEqual(["mitglied", "termin"]);
    expect(wohnort.versatz).toEqual([0, 0]);
    expect(Math.hypot(...termin.versatz)).toBeGreaterThan(34);
  });

  it("lässt ausweichende Veranstaltungen nicht aufeinander rutschen", () => {
    // Auf Stufe 8 liegen beide gut 44 Bildpunkte auseinander, die eine auf einem Wohnort dazwischen.
    const lage = buendle([ort("Halle", 51.0, 10.0, 1), ort("A", 51.0, 9.95, 0, 1), ort("B", 51.0, 10.08, 0, 1)], 8);
    const px = (b: (typeof lage)[number]) => [(b.lng / 360) * 512 * 2 ** 8 + b.versatz[0], b.versatz[1]];
    const [, a, b] = lage.map(px);
    expect(lage).toHaveLength(3);
    expect(Math.hypot(a[0] - b[0], a[1] - b[1])).toBeGreaterThan(34);
  });
});
