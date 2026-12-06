import { describe, expect, it } from "vitest";
import {
  ABSCHNITTE_PRAEFIX,
  STANDARD_OFFEN,
  leseOffeneAbschnitte,
  merkeOffeneAbschnitte,
} from "@/components/evaluation/abschnitte";

const speicher = () => {
  const daten = new Map<string, string>();
  return {
    daten,
    getItem: (k: string) => daten.get(k) ?? null,
    setItem: (k: string, v: string) => void daten.set(k, v),
  };
};

/** Gemerkte Abschnitte der Auswertung (components/evaluation/abschnitte.ts). */
describe("offene Abschnitte der Auswertung", () => {
  it("öffnet ohne gemerkte Wahl die Standardabschnitte", () => {
    expect(leseOffeneAbschnitte("nutzer-1", speicher())).toEqual([...STANDARD_OFFEN]);
  });

  it("merkt je Nutzer, unabhängig von der Veranstaltung", () => {
    const s = speicher();
    merkeOffeneAbschnitte("nutzer-1", ["zeltplatz"], s);
    expect([...s.daten.keys()]).toEqual([`${ABSCHNITTE_PRAEFIX}nutzer-1`]);
    expect(leseOffeneAbschnitte("nutzer-1", s)).toEqual(["zeltplatz"]);
    expect(leseOffeneAbschnitte("nutzer-2", s)).toEqual([...STANDARD_OFFEN]);
  });

  it("merkt auch, dass alles zu ist", () => {
    const s = speicher();
    merkeOffeneAbschnitte("nutzer-1", [], s);
    expect(leseOffeneAbschnitte("nutzer-1", s)).toEqual([]);
  });

  it("fällt bei einem kaputten Eintrag auf die Standardabschnitte zurück", () => {
    const s = speicher();
    s.setItem(`${ABSCHNITTE_PRAEFIX}nutzer-1`, "{kein json");
    expect(leseOffeneAbschnitte("nutzer-1", s)).toEqual([...STANDARD_OFFEN]);
  });

  it("merkt ohne Nutzer nichts", () => {
    const s = speicher();
    merkeOffeneAbschnitte(undefined, ["bedarf"], s);
    expect(s.daten.size).toBe(0);
  });
});
