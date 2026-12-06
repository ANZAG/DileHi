import { describe, expect, it } from "vitest";
import { antwortAlsText } from "@/components/event-forms/antwortText";
import type { FormField } from "@/components/event-forms/types";

/** Antworten als Text – Tabelle der Auswertung und CSV-Export (antwortText.ts). */
const feld = (type: string, settings: FormField["settings"] = {}): FormField => ({
  id: "f", type, label: "Feld", description: null, required: false, sort_order: 0, options: [], settings,
});

describe("antwortAlsText", () => {
  it("Helferaufgaben mit Namen – auch im Export, nicht mit internen Schlüsseln", () => {
    const f = feld("helper_tasks", { tasks: [{ key: "t-1", label: "Aufbau" }, { key: "t-2", label: "Küche" }] });
    expect(antwortAlsText(f, ["t-1", "t-2"])).toBe("Aufbau, Küche");
    expect(antwortAlsText(f, ["t-1", "t-2"], "export")).toBe("Aufbau; Küche");
  });

  it("Tage in der Tabelle kurz, im Export mit Jahr", () => {
    const f = feld("attendance_days");
    expect(antwortAlsText(f, { days: ["2026-07-03", "2026-07-04"] })).toBe("03.07., 04.07.");
    expect(antwortAlsText(f, { days: ["2026-07-03"] }, "export")).toBe("03.07.2026");
    expect(antwortAlsText(f, { all_days: true, days: [] })).toBe("Alle Tage");
  });

  it("Zelte als Liste und in der alten Form mit einem Zelt", () => {
    const f = feld("tent");
    const liste = { tents: [{ tent_type: "kegelzelt", diameter: 4, length: "", width: "", capacity: 2 }] };
    expect(antwortAlsText(f, liste)).toBe("Kegelzelt Ø4m, 2 Pl.");
    expect(antwortAlsText(f, { has_tent: true, tent_type: "a_tent", length: 3, width: 2 })).toBe("A-Tent 3×2m, 1 Pl.");
    expect(antwortAlsText(f, { tents: [] })).toBe("Kein Zelt");
  });

  it("Leeres als Strich, Abschnitte ohne Text", () => {
    expect(antwortAlsText(feld("text"), "")).toBe("–");
    expect(antwortAlsText(feld("text"), null)).toBe("–");
    expect(antwortAlsText(feld("section"), "x")).toBe("");
    expect(antwortAlsText(feld("checkbox"), true)).toBe("Ja");
  });
});
