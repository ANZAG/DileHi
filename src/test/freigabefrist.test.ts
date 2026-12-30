import { describe, expect, it } from "vitest";
import { ablaufTag, endeDesTages, istAbgelaufen } from "@/lib/freigabefrist";

describe("Fristen der Freigabelinks", () => {
  it("rechnet ab heute, auch über Monats- und Jahreswechsel", () => {
    expect(ablaufTag("1-woche", "2026-12-30")).toBe("2027-01-06");
    expect(ablaufTag("4-wochen", "2026-12-30")).toBe("2027-01-27");
    expect(ablaufTag("3-monate", "2026-11-30")).toBe("2027-02-28");
    expect(ablaufTag("unbegrenzt", "2026-12-30")).toBeNull();
  });

  it("gilt am letzten Tag noch bis zum Abend", () => {
    const ende = endeDesTages("2027-01-06");
    expect(istAbgelaufen(ende, new Date(2027, 0, 6, 23, 0).getTime())).toBe(false);
    expect(istAbgelaufen(ende, new Date(2027, 0, 7, 0, 0).getTime())).toBe(true);
  });
});
