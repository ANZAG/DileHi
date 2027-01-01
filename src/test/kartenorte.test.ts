import { describe, expect, it } from "vitest";
import { derselbeOrt, grundname, ortDerAdresse } from "@/neu/components/karte/orte";

describe("Orte auf der Mitgliederkarte", () => {
  it("fasst denselben Ort in zwei Schreibweisen zusammen", () => {
    expect(grundname("Flörsheim am Main")).toBe("Flörsheim");
    expect(derselbeOrt({ name: "Flörsheim", lat: 50.01, lng: 8.43 }, { name: "Flörsheim am Main", lat: 50.02, lng: 8.42 })).toBe(true);
  });

  it("hält gleichnamige Orte auseinander, die weit voneinander liegen", () => {
    const main = { name: "Frankfurt am Main", lat: 50.11, lng: 8.68 };
    expect(derselbeOrt(main, { name: "Frankfurt (Oder)", lat: 52.34, lng: 14.55 })).toBe(false);
    expect(derselbeOrt(main, { name: "Offenbach am Main", lat: 50.1, lng: 8.76 })).toBe(false);
  });

  it("lässt Namen ohne Zusatz unverändert", () => {
    for (const name of ["Mainz", "Bad Schwalbach", "Imst", "Amberg", "Beilstein"]) expect(grundname(name)).toBe(name);
  });
});

describe("Ort einer Veranstaltung", () => {
  it.each([
    ["Messe, Damaschkestraße 55, 34121 Kassel", "Kassel"],
    ["Musterweg 1, 67547 Worms, Deutschland", "Worms"],
    ["Platz 2, 60200 Compiègne, Frankreich", "Compiègne, Frankreich"],
    ["Markt 1, 4854 Bad Ischl, Österreich", "Bad Ischl, Österreich"],
    ["Dorpsstraat 3, 6511 AB Nijmegen, Niederlande", "Nijmegen, Niederlande"],
    ["Freilichtmuseum Musterhausen", "Freilichtmuseum Musterhausen"],
  ])("kürzt „%s“ auf „%s“", (adresse, ort) => expect(ortDerAdresse(adresse)).toBe(ort));
});
