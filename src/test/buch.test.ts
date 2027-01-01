import { describe, expect, it } from "vitest";
import type { Bild, Darstellung, Tafel, Thema } from "@/lib/bibliothek";
import { einbaende, nachEpochen } from "@/neu/components/bibliothek/Regal";
import { aufmacher, bandAusPfad, buchkapitel, erstesJahr, kapitelbilder } from "@/neu/hooks/useBuch";

const band = (id: string, epoch: string | null, period: string | null) =>
  ({ id, title: id, epoch, period, chapters: [{ nr: 1, titel: "Region" }, { nr: 2, titel: "Zeitgeist" }] }) as Darstellung;
const thema = (id: string, chapter: number, plates: string[] = []) =>
  ({ id, title: id, presentation_id: "ZEB", chapter, parent_id: null, sort_order: 0, grp: null, roles: [], plates }) as unknown as Thema;
const tafel = (id: string, file: string | null) => ({ id, presentation_id: "ZEB", file, shows: [] }) as unknown as Tafel;

describe("Der Band zu einer Adresse", () => {
  it.each([
    ["/intern/bibliothek/NAS15", "NAS15"],
    ["/intern/bibliothek/PI21/pruefliste", "PI21"],
    ["/intern/bibliothek/thema/SPIEL-regel-muehle", "SPIEL"],
    ["/intern/bibliothek/karte/ZEB-0001", "ZEB"],
    ["/intern/bibliothek", null],
    ["/intern/bibliothek/quellen", null],
    ["/intern/bibliothek/quelle/canivez-2", null],
    ["/intern/bibliothek/seite/methode", null],
    ["/intern/forum", null],
  ])("%s → %s", (pfad, erwartet) => expect(bandAusPfad(pfad)).toBe(erwartet));
});

describe("Bilder der Kapitel", () => {
  const bilder = new Map<string, Bild>(["ZEB/T1.jpg", "ZEB/T2.jpg"].map((path) => [path, { path, width: 1, height: 1 }]));
  const tafeln = [tafel("ZEB-T1", "T1.jpg"), tafel("ZEB-T2", "T2.jpg"), tafel("ZEB-T3", "T3.jpg")];
  it("stellt jeder Themenseite ihr erstes vorhandenes Bild voran", () =>
    expect(aufmacher([thema("a", 1, ["ZEB-T1"]), thema("b", 2, ["ZEB-T3", "ZEB-T2"]), thema("c", 2)], tafeln, bilder)).toEqual(["ZEB/T1.jpg", "ZEB/T2.jpg"]));

  const kapitel = buchkapitel(band("ZEB", null, null), [thema("a", 1, ["ZEB-T1"]), thema("b", 2, ["ZEB-T3", "ZEB-T1", "ZEB-T2"])]);

  it("zeigen kein Bild doppelt und keines, das die Person nicht sehen darf", () => {
    const je = kapitelbilder(kapitel, tafeln, bilder, []);
    expect(je.get(1)?.pfad).toBe("ZEB/T1.jpg");
    expect(je.get(2)?.pfad).toBe("ZEB/T2.jpg");
  });

  it("wiederholen nicht das Titelbild", () => {
    expect(kapitelbilder(kapitel, tafeln, bilder, ["ZEB/T1.jpg"]).has(1)).toBe(false);
  });
});

describe("Das Regal", () => {
  it("ordnet nach Zeit und stellt dieselbe Epoche zusammen", () => {
    const gruppen = nachEpochen([band("PI21", "Erster Weltkrieg", "November 1916"), band("ZEB", "Spätmittelalter", "1290–1310"), band("SPIEL", "Spätmittelalter", "1250–1350"), band("X", null, null)]);
    expect(gruppen.map((g) => g.baende.map((b) => b.id))).toEqual([["SPIEL", "ZEB"], ["PI21"], ["X"]]);
  });

  it("gibt jedem Band eine eigene Farbe, solange welche frei sind", () => {
    const farben = [...einbaende(["ZEB", "PI21", "NAS15", "NHT", "SPIEL"]).values()].map((f) => f[0]);
    expect(new Set(farben).size).toBe(5);
  });

  it("liest das erste Jahr aus einem Zeitraum", () => {
    expect(erstesJahr("April bis Dezember 1815 (Schwerpunkt 16. bis 18. Juni 1815)")).toBe(1815);
    expect(erstesJahr("um das Ende des Mittelalters")).toBeNull();
  });
});
