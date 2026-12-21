import { describe, expect, it } from "vitest";
import { alsSkriptText, termineAlsDaten } from "@/lib/termineDaten";

const jetzt = new Date("2027-03-01T10:00:00+01:00");
const termin = (teil: Partial<Parameters<typeof termineAlsDaten>[0][number]>) => ({
  id: "1", title: "Markt am Kloster", start_date: "2027-04-12T08:00:00+02:00",
  end_date: null, location: "Kloster Eberbach", all_day: false, ...teil,
});
const verein = { org_name: "Diu lebendec Histôrje e. V.", website_url: "https://dilehi.de" };

describe("termineAlsDaten", () => {
  it("beschreibt einen kommenden Termin mit Ort und Veranstalter", () => {
    const daten = termineAlsDaten([termin({})], verein, "https://dilehi.de/termine", jetzt);
    const [ev] = daten!["@graph"] as Record<string, unknown>[];
    expect(ev).toMatchObject({
      "@type": "Event",
      name: "Markt am Kloster",
      startDate: "2027-04-12T06:00:00.000Z",
      location: { "@type": "Place", name: "Kloster Eberbach", address: "Kloster Eberbach" },
      organizer: { "@type": "Organization", name: "Diu lebendec Histôrje e. V.", url: "https://dilehi.de" },
      url: "https://dilehi.de/termine",
    });
  });

  it("gibt ganztägige Termine als Datum ohne Uhrzeit an", () => {
    // So legt der Kalender sie an: Mitternacht bis 23:59:59 Ortszeit.
    const start_date = new Date("2027-05-01T00:00:00").toISOString();
    const end_date = new Date("2027-05-03T23:59:59").toISOString();
    const daten = termineAlsDaten(
      [termin({ all_day: true, start_date, end_date })],
      verein, undefined, jetzt,
    );
    const [ev] = daten!["@graph"] as Record<string, unknown>[];
    expect(ev.startDate).toBe("2027-05-01");
    expect(ev.endDate).toBe("2027-05-03");
  });

  it("lässt Vergangenes und Termine ohne Ort weg", () => {
    expect(termineAlsDaten([
      termin({ start_date: "2027-01-10T10:00:00+01:00" }),
      termin({ location: "  " }),
    ], verein, undefined, jetzt)).toBeUndefined();
  });
});

describe("alsSkriptText", () => {
  it("lässt keinen Titel den Skriptblock schließen", () => {
    expect(alsSkriptText({ name: "</script><b>" })).not.toContain("</script>");
  });
});
