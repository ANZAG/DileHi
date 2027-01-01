import { describe, expect, it } from "vitest";
import { kapitelbloecke, kapitelMaengel } from "@/lib/bibliothekKapitel";
import { lageInWorten, standBei, uebungsMaengel, type Uebung, type Uebungsbuch } from "@/lib/uebungen";

const griff: Uebung = {
  id: "griff", name: "Griff", modell: "AAA/griffe.glb",
  schritte: [
    { kommando: "Hoch!", von: 0.5, los: 1, bis: 4, bewegungen: [{ von: 1, bis: 2 }, { von: 2.5, bis: 3 }] },
    { kommando: "Marsch!", von: 4, los: 5, bis: 8 },
  ],
};
const buch = (...uebungen: Uebung[]): Uebungsbuch => ({
  lagen: { ruf: "Ruf", bewegung: "Weg angenommen", stellung: "Stellung belegt", ablauf: "Tempo angenommen" },
  gruppen: [{ id: "g", name: "Griffe", uebungen }],
});

describe("Stand einer Übung", () => {
  it.each([
    [0, -1, -1, "anfang", ""],
    [0.5, 0, -1, "ruf", "Ruf"],
    [1.5, 0, 0, "bewegung", "Bewegung 1 von 2: Weg angenommen"],
    [2, 0, 0, "stellung", "Ende der Bewegung 1: Stellung belegt"],
    [2.7, 0, 1, "bewegung", "Bewegung 2 von 2: Weg angenommen"],
    [3.999, 1, -1, "ruf", "Ruf"],
    [6, 1, -1, "ablauf", "Tempo angenommen"],
  ])("bei %s Sekunden", (zeit, schritt, bewegung, lage, worte) => {
    const stand = standBei(griff, zeit);
    expect(stand).toEqual({ schritt, bewegung, lage });
    expect(lageInWorten(buch(griff), griff, stand)).toBe(worte);
  });

  it("nimmt den eigenen Satz einer Übung vor dem allgemeinen", () => {
    const eigen = { ...griff, stellung: "Nur geschätzt" };
    expect(lageInWorten(buch(eigen), eigen, standBei(eigen, 2))).toBe("Ende der Bewegung 1: Nur geschätzt");
  });
});

describe("Angaben prüfen", () => {
  it("ist mit vollständigen Angaben zufrieden", () => expect(uebungsMaengel(buch(griff))).toEqual([]));
  it("nennt doppelte Kennungen, fehlende Modelle und falsche Zeiten", () => {
    const verkehrt = { ...griff, name: "Verkehrt", modell: "", schritte: [...griff.schritte].reverse() };
    const maengel = uebungsMaengel(buch(griff, verkehrt)).join("\n");
    expect(maengel).toContain("„griff“ kommt zweimal vor");
    expect(maengel).toContain("Verkehrt braucht ein „modell“");
    expect(maengel).toContain("Bei Verkehrt passen die Zeiten nicht");
  });
  it("meldet im Kapitel den Block ohne Kopfdaten", () => {
    const bloecke = kapitelbloecke("```uebungen\n```");
    expect(kapitelMaengel(bloecke, { uebungen: buch(griff) })).toEqual([]);
    expect(kapitelMaengel(bloecke, {})).toHaveLength(1);
  });
});

describe("Modelle beim passenden Text", () => {
  const modelle = { gruppen: ["gewehr", "kessel"].map((id) => ({ id, name: id, stuecke: [{ id, name: id, ansichten: [{ name: "a", modell: `AAA/${id}.glb` }] }] })) };
  it("zeigt je Block nur die genannten Gruppen und meldet unbekannte", () => {
    const bloecke = kapitelbloecke("```modelle\ngewehr\n```\n\n```modelle\n```\n\n```modelle\nsaebel\n```");
    expect(bloecke).toEqual([["gewehr"], [], ["saebel"]].map((gruppen) => ({ art: "modelle", gruppen })));
    expect(kapitelMaengel(bloecke, { modelle })).toEqual([expect.stringContaining("„saebel“")]);
  });
});
