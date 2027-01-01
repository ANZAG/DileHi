import { describe, expect, it } from "vitest";
import { AnimationClip, BoxGeometry, Group, Mesh, MeshStandardMaterial, NumberKeyframeTrack } from "three";
import { bewegungVon } from "@/lib/modellbewegung";

/** Modelle, die von einer Gestalt in die andere übergehen. */

const modell = (angaben: object) => {
  const gruppe = new Group();
  gruppe.userData = angaben;
  const deckel = new Mesh(new BoxGeometry(), new MeshStandardMaterial());
  deckel.name = "deckel";
  deckel.userData.blende = { offen: [[0, 1], [0.5, 1], [1, 0]] };
  gruppe.add(deckel);
  return { gruppe, deckel };
};
const clip = new AnimationClip("offen", 1, [new NumberKeyframeTrack("deckel.position[y]", [0, 1], [0, 10])]);

describe("Modellbewegung", () => {
  it("gibt es nur, wenn das Modell Gestalten nennt", () => {
    expect(bewegungVon(modell({}).gruppe, [clip])).toBeNull();
    expect(bewegungVon(modell({ gestalten: { auf: { offen: 1 } } }).gruppe, [])).toBeNull();
  });

  it("läuft gleichmäßig zum Ziel und hält dort an", () => {
    const { gruppe, deckel } = modell({ gestalten: { auf: { offen: 1 } } });
    const bewegung = bewegungVon(gruppe, [clip])!;
    bewegung.zu("auf");
    expect(bewegung.bis("auf")).toBe(1);
    expect(bewegung.ruecke(0.75)).toBe(true);
    expect(deckel.position.y).toBeCloseTo(7.5);
    expect((deckel.material as MeshStandardMaterial).opacity).toBeCloseTo(0.5);
    expect(bewegung.ruecke(0.75)).toBe(false);
    expect(deckel.position.y).toBeCloseTo(10);
    expect(deckel.visible).toBe(false);
    bewegung.zu(undefined);
    bewegung.springe();
    expect(deckel.position.y).toBeCloseTo(0);
    expect(deckel.visible).toBe(true);
  });

  it("federt schnell los und kommt trotzdem an", () => {
    const { gruppe, deckel } = modell({ gestalten: { auf: { offen: 1 } }, federt: 5 });
    const bewegung = bewegungVon(gruppe, [clip])!;
    bewegung.zu("auf");
    bewegung.ruecke(0.2);
    expect(deckel.position.y).toBeGreaterThan(5);
    let schritte = 0;
    while (bewegung.ruecke(0.1) && schritte < 100) schritte += 1;
    expect(schritte).toBeLessThan(100);
    expect(deckel.position.y).toBeCloseTo(10);
  });

  it("misst am Ziel, ohne sich zu bewegen", () => {
    const { gruppe, deckel } = modell({ gestalten: { auf: { offen: 1 } }, wand: { offen: [[0, 1], [1, 0]] } });
    const bewegung = bewegungVon(gruppe, [clip])!;
    bewegung.zu("auf");
    expect(bewegung.wand()).toBe(1);
    expect(bewegung.amZiel(() => [deckel.position.y, bewegung.wand()])).toEqual([10, 0]);
    expect(deckel.position.y).toBeCloseTo(0);
  });
});
