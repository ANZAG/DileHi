import { describe, expect, it } from "vitest";
import { naechsterTermin, offeneAbstimmungen, offeneBeitraege } from "@/lib/neuigkeiten";

/** Auswahl für „Das ist neu“ auf der Startseite (lib/neuigkeiten.ts). */
describe("Das ist neu", () => {
  const jetzt = new Date(2026, 11, 6, 15, 0);
  const termin = (id: string, start: string, ende: string | null = null) =>
    ({ id, title: id, start_date: start, end_date: ende, all_day: false });

  it("nimmt den nächsten Termin, der noch nicht vorbei ist – auch den von heute Morgen", () => {
    const termine = [
      termin("spaeter", "2026-12-20T10:00:00"),
      termin("gestern", "2026-12-05T10:00:00"),
      termin("heute", "2026-12-06T09:00:00"),
    ];
    expect(naechsterTermin(termine, jetzt)?.id).toBe("heute");
  });

  it("zeigt ein laufendes mehrtägiges Lager bis zu seinem Ende", () => {
    expect(naechsterTermin([termin("lager", "2026-12-01T10:00:00", "2026-12-08T12:00:00")], jetzt)?.id).toBe("lager");
    expect(naechsterTermin([termin("vorbei", "2026-12-01T10:00:00", "2026-12-03T12:00:00")], jetzt)).toBeNull();
  });

  it("nennt nur laufende Abstimmungen ohne eigene Stimme", () => {
    const abstimmungen = [
      { id: "a", status: "active" }, { id: "b", status: "active" }, { id: "c", status: "closed" }, { id: "d", status: "draft" },
    ];
    expect(offeneAbstimmungen(abstimmungen, [{ election_id: "b" }]).map((a) => a.id)).toEqual(["a"]);
  });

  it("nennt offene und teilbezahlte Beiträge, das älteste Jahr zuerst", () => {
    const beitraege = [
      { year: 2026, status: "offen" }, { year: 2025, status: "teilzahlung" }, { year: 2024, status: "bezahlt" },
    ];
    expect(offeneBeitraege(beitraege).map((b) => b.year)).toEqual([2025, 2026]);
  });
});
