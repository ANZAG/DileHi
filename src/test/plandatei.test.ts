import { describe, expect, it } from "vitest";
import { LEERER_PLAN, type FreierPlan } from "@/components/evaluation/freierPlan";
import { alsPlandatei, ausPlandatei } from "@/components/evaluation/plandatei";

const PLAN: FreierPlan = {
  titel: "Lager im Juni",
  zelte: [{ id: "a", name: "Küche", shape: "rect", length: 4, width: 3, guyRope: 1 }],
  club_tents: ["scheune"],
  spacing_m: 1.5,
  wiese: { breite: 30, tiefe: 20 },
  tent_positions: { "eigen-a": { cx: 5, cy: 6, angle: 90 } },
  map_image_path: "bild-1",
  map_scale: 12.5,
};

const alsText = (datei: Blob) =>
  new Promise<string>((ok) => {
    const leser = new FileReader();
    leser.onload = () => ok(String(leser.result));
    leser.readAsText(datei);
  });

describe("Zeltplan als Datei", () => {
  it("kommt samt Bild und Maßstab wieder heraus", async () => {
    const bild = new Blob([new Uint8Array([1, 2, 250])], { type: "image/webp" });
    const { plan, bild: gelesen } = ausPlandatei(await alsText(await alsPlandatei(PLAN, bild)));
    expect(plan).toEqual({ ...PLAN, map_image_path: null });
    expect(gelesen).toMatchObject({ type: "image/webp", size: 3 });
  });

  it("lässt den Maßstab weg, wenn das Bild fehlt", async () => {
    const { plan, bild } = ausPlandatei(await alsText(await alsPlandatei(PLAN, null)));
    expect(bild).toBeNull();
    expect(plan.map_scale).toBeNull();
  });

  it("weist fremde Dateien ab", () => {
    for (const text of ["kein json", "[]", "null", '{"zelte":[]}']) {
      expect(() => ausPlandatei(text)).toThrow("kein Zeltplan");
    }
  });

  it("übergeht, was nicht die erwartete Form hat", () => {
    const { plan, bild } = ausPlandatei(JSON.stringify({
      art: "zeltplan",
      plan: { titel: 7, zelte: [null, { id: "x" }, { id: "b", name: "B", shape: "stern", width: "3" }], club_tents: ["gibtsnicht", 3], spacing_m: "viel", wiese: { breite: -1, tiefe: 2 }, tent_positions: { a: { cx: "1" } } },
      bild: "https://example.org/bild.png",
    }));
    expect(bild).toBeNull();
    expect(plan).toEqual({ ...LEERER_PLAN, club_tents: ["gibtsnicht"], zelte: [{ id: "b", name: "B", shape: "rect", guyRope: 0 }] });
  });
});
