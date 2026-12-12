import { describe, expect, it } from "vitest";
import { aufsFormat, buchVerhaeltnis } from "@/lib/scan/buchformat";

/**
 * Buchformat: Seiten, die nur seitlich gestaucht oder gestreckt sind, kommen
 * aufs Format des Buches; Querformat und grosse Abweichungen bleiben.
 */
describe("Buchformat", () => {
  it("nimmt den Median der hochkanten Seiten", () => {
    expect(buchVerhaeltnis([{ breite: 100, hoehe: 130 }, { breite: 100, hoehe: 140 }, { breite: 100, hoehe: 160 }, { breite: 300, hoehe: 200 }])).toBe(1.4);
    expect(buchVerhaeltnis([{ breite: 100, hoehe: 130 }, { breite: 100, hoehe: 150 }])).toBe(1.4);
    expect(buchVerhaeltnis([{ breite: 300, hoehe: 200 }])).toBeNull();
    expect(buchVerhaeltnis([])).toBeNull();
  });

  it("zieht gestauchte und gestreckte Seiten aufs Format, Ausnahmen nicht", () => {
    expect(aufsFormat({ breite: 1000, hoehe: 1130 }, 1.34)).toBe(true);
    expect(aufsFormat({ breite: 1000, hoehe: 1630 }, 1.34)).toBe(true);
    expect(aufsFormat({ breite: 1000, hoehe: 2200 }, 1.34)).toBe(false);
    expect(aufsFormat({ breite: 2600, hoehe: 2100 }, 1.34)).toBe(false);
    expect(aufsFormat({ breite: 1000, hoehe: 1400 }, null)).toBe(false);
  });
});
