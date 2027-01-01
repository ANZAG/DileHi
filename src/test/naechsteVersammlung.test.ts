import { describe, expect, it } from "vitest";
import { istJhv, istVersammlung, mitEntlastung, naechsterTitel } from "@/neu/components/versammlung/stand";

describe("Versammlung am Titel erkennen", () => {
  it.each(["JHV 2026", "MV am Samstag", "Mitgliederversammlung", "Außerordentliche Versammlung"])("erkennt „%s“", (titel) => expect(istVersammlung(titel)).toBe(true));
  it.each(["Burgfest Beispielstein", "Filmvorführung", "MVP-Turnier"])("lässt „%s“ aus", (titel) => expect(istVersammlung(titel)).toBe(false));
  it("sieht Entlastungen nur in der Jahreshaupt- und Mitgliederversammlung vor", () => {
    expect(mitEntlastung("JHV 2027")).toBe(true);
    expect(mitEntlastung("Außerordentliche Versammlung")).toBe(false);
  });
  it("trennt die Jahreshauptversammlung von anderen Mitgliederversammlungen", () => {
    expect(["JHV 2027", "Jahreshauptversammlung 2027"].every(istJhv)).toBe(true);
    expect(istJhv("Mitgliederversammlung")).toBe(false);
  });
});

describe("Titel der nächsten Jahreshauptversammlung", () => {
  const termine = [{ title: "JHV 2026", start_date: "2026-04-27T18:00:00Z" }];
  it("nimmt dieses Jahr, solange noch keine war", () => expect(naechsterTitel(termine, new Date("2027-01-01"))).toBe("Jahreshauptversammlung 2027"));
  it("nimmt das nächste, wenn die diesjährige vorbei ist", () => expect(naechsterTitel(termine, new Date("2026-06-01"))).toBe("Jahreshauptversammlung 2027"));
});
