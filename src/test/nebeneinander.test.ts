import { describe, expect, it } from "vitest";
import { nebeneinander } from "@/lib/nebeneinander";

const warten = () => new Promise((r) => setTimeout(r, 1));

describe("nebeneinander", () => {
  it("arbeitet alles ab, nie mehr als erlaubt zugleich", async () => {
    let gerade = 0, hoechstens = 0;
    const fertig: number[] = [];
    await nebeneinander([1, 2, 3, 4, 5, 6, 7], 3, async (n) => {
      hoechstens = Math.max(hoechstens, ++gerade);
      await warten();
      gerade--;
      fertig.push(n);
    });
    expect(hoechstens).toBe(3);
    expect(fertig.sort()).toEqual([1, 2, 3, 4, 5, 6, 7]);
  });

  it("lässt nach einem Fehler Laufendes fertig werden und beginnt nichts Neues", async () => {
    const begonnen: number[] = [], fertig: number[] = [];
    await expect(nebeneinander([1, 2, 3, 4], 2, async (n) => {
      begonnen.push(n);
      if (n === 1) throw new Error("kaputt");
      await warten();
      fertig.push(n);
    })).rejects.toThrow("kaputt");
    expect(begonnen).toEqual([1, 2]);
    expect(fertig).toEqual([2]);
  });

  it("kommt mit einer leeren Liste zurecht", async () => {
    await expect(nebeneinander([], 3, async () => undefined)).resolves.toBeUndefined();
  });
});
