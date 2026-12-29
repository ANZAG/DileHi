import { describe, expect, it, vi } from "vitest";
import { naechsterPlatz } from "@/daten/reihenfolge";
import { alsDatum, datumDe, uhrzeitDe, zeitpunktDe } from "@/lib/datum";
import { nachMuster } from "@/lib/datumsmuster";
import { betragDe, euro, zahlAus } from "@/lib/geld";
import { kurzname } from "@/lib/kurzname";
import { merker } from "@/lib/merker";
import { sichererName, endungVon } from "@/lib/dateiname";
import { anmeldefehler } from "@/lib/anmeldefehler";

describe("kurzname", () => {
  it("schreibt Umlaute aus und lässt Akzente fallen", () => {
    expect(kurzname("  Große Übung im Café! ")).toBe("grosse-uebung-im-cafe");
  });
  it("erkennt auch zerlegte Umlaute aus Dateinamen vom Mac", () => {
    expect(kurzname("Ma\u0308rz")).toBe("maerz");
  });
  it("endet nach dem Kürzen nicht auf dem Trenner", () => {
    expect(kurzname("eins zwei", { laenge: 5, trenner: "_" })).toBe("eins");
  });
  it("lässt Schrägstriche nur auf Wunsch stehen und ist ohne Buchstaben leer", () => {
    expect(kurzname("Epochen/1815", { mitPfad: true })).toBe("epochen/1815");
    expect(kurzname("Epochen/1815")).toBe("epochen-1815");
    expect(kurzname("!!!")).toBe("");
  });
});

describe("Beträge", () => {
  it("stehen mit Komma und Tausenderpunkt", () => {
    expect(betragDe(1234.5)).toBe("1.234,50");
    expect(euro(12)).toBe("12,00\u00A0€");
  });
});

describe("Datum", () => {
  it("nimmt bei Zeitpunkten den Tag hierzulande, bei Kalendertagen den Tag selbst", () => {
    const kurzNachMitternacht = new Date(2026, 5, 2, 0, 30).toISOString();
    expect(datumDe(kurzNachMitternacht)).toBe("02.06.2026");
    expect(datumDe("2026-06-02")).toBe("02.06.2026");
    expect(alsDatum(kurzNachMitternacht).getHours()).toBe(0);
  });
  it("schreibt Zeitpunkte überall gleich", () => {
    const iso = new Date(2026, 0, 5, 9, 7).toISOString();
    expect(uhrzeitDe(iso)).toBe("09:07");
    expect(zeitpunktDe(iso)).toBe("05.01.2026, 09:07");
  });
  it("lässt Unlesbares stehen", () => {
    expect(datumDe("irgendwann")).toBe("irgendwann");
    expect(nachMuster("irgendwann", "d. MMMM")).toBe("irgendwann");
  });
});

describe("naechsterPlatz", () => {
  it("liegt hinter dem höchsten Platz, auch wenn die Liste nicht sortiert ist", () => {
    expect(naechsterPlatz([{ sort_order: 30 }, { sort_order: 10 }])).toBe(40);
    expect(naechsterPlatz([])).toBe(10);
  });
});

describe("merker", () => {
  it("scheitert nicht am gesperrten Speicher", () => {
    const sperre = vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => { throw new Error("gesperrt"); });
    expect(merker.lies("x")).toBeNull();
    expect(merker.liesJson("x")).toBeNull();
    sperre.mockRestore();
  });
});

describe("Beträge aus Eingabefeldern", () => {
  it.each([
    ["12,50", 12.5], ["12.50", 12.5], ["1.234,50", 1234.5], ["1.234", 1234], ["0.125", 0.125], [" 7 ", 7],
  ])("liest %s als %d", (eingabe, zahl) => expect(zahlAus(eingabe)).toBe(zahl));

  it("liefert ohne Zahl keine Null, damit sich nichts Leeres speichern lässt", () => {
    expect(zahlAus("")).toBeNaN();
    expect(zahlAus("zwölf")).toBeNaN();
  });
});

describe("Ein Dateiname für die Ablage", () => {
  it("verliert Umlaute und Leerzeichen, behält aber die Endung", () => {
    expect(sichererName("Beiträge für März (2).pdf")).toBe("Beitr_ge_f_r_M_rz_2_.pdf");
    expect(endungVon("Foto.JPG")).toBe("jpg");
    expect(endungVon("LIESMICH")).toBe("");
  });
});

describe("Warum eine Anmeldung scheitert", () => {
  it.each([
    [{ message: "Invalid login credentials", status: 400 }, "falsch"],
    [{ message: "User is banned", status: 400 }, "gesperrt"],
    [{ message: "Request rate limit reached", status: 429 }, "zu_oft"],
    [{ message: "Failed to fetch", name: "AuthRetryableFetchError", status: 0 }, "nicht_erreichbar"],
  ])("ordnet %o ein", (fehler, art) => expect(anmeldefehler(fehler)).toBe(art));
});
