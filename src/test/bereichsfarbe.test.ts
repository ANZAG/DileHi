import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { BEREICHE } from "@/neu/hooks/useBereiche";

describe("Farbe je Bereich", () => {
  it("gibt es für jeden Bereich der Leiste außer dem goldenen ersten", () => {
    const stil = readFileSync("src/neu/stil/start.css", "utf8");
    const ohne = BEREICHE.map((b) => b.pfad.replace("/intern/", "").split("?")[0]).filter((b) => !stil.includes(`[data-bereich=${b}]:has(`));
    expect(ohne).toEqual(["veranstaltungen"]);
  });
});
