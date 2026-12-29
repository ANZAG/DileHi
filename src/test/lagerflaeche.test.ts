import { describe, expect, it } from "vitest";
import type { TentItem } from "@/components/evaluation/lagerzelte";
import {
  abstandZwischen, findeEngstellen, lesePlatz, ordneLager, passtAuf, standflaeche, stehenDrueber, stelleAuf, umrissDesLagers,
} from "@/components/evaluation/lagerflaeche";

const eckig = (id: string, w: number, h: number): TentItem =>
  ({ id, label: id, typeName: "", w, h, innerW: w, innerH: h, guyRope: 0, shape: "rect", category: "member" });
const rund = (id: string, d: number): TentItem => ({ ...eckig(id, d, d), shape: "circle" });

const lager = () => [
  eckig("kueche", 5, 8), rund("versorgung", 5), eckig("scheune", 11, 11),
  rund("a", 6), rund("b", 5), rund("c", 5), eckig("d", 3, 4), eckig("e", 2.5, 3), rund("f", 8),
];

describe("Weg zwischen den Zelten", () => {
  it("ist so breit wie eingestellt und nicht doppelt", () => {
    const zelte = [eckig("a", 3, 4), eckig("b", 3, 4)];
    const p = ordneLager(zelte, 1);
    expect(abstandZwischen(zelte[0], p.a, zelte[1], p.b)).toBeCloseTo(1);
  });

  it("zählt außen nicht mit: zwei Zelte 3 × 4 m mit 1 m Weg brauchen hintereinander 27 m²", () => {
    const zelte = [eckig("a", 3, 4), eckig("b", 3, 4)];
    expect(umrissDesLagers(zelte, ordneLager(zelte, 1)).flaeche).toBeCloseTo(27);
  });

  it.each([0, 0.5, 1, 2])("fehlt nach dem Anordnen nirgends (%s m)", (weg) => {
    const zelte = lager();
    expect(findeEngstellen(zelte, ordneLager(zelte, weg), weg)).toEqual([]);
  });
});

describe("abstandZwischen", () => {
  it("misst zwischen Kreisen von Rand zu Rand", () => {
    expect(abstandZwischen(rund("a", 4), { cx: 0, cy: 0, winkel: 0 }, rund("b", 2), { cx: 5, cy: 0, winkel: 0 })).toBeCloseTo(2);
  });

  it("misst vom Kreis zur Ecke eines eckigen Zeltes schräg", () => {
    const d = abstandZwischen(rund("a", 2), { cx: 0, cy: 0, winkel: 0 }, eckig("b", 2, 2), { cx: 4, cy: 4, winkel: 0 });
    expect(d).toBeCloseTo(Math.hypot(3, 3) - 1);
  });

  it("berücksichtigt die Drehung", () => {
    const a = eckig("a", 1, 6);
    const b = eckig("b", 1, 6);
    const pb = { cx: 3, cy: 0, winkel: 0 };
    expect(abstandZwischen(a, { cx: 0, cy: 0, winkel: 0 }, b, pb)).toBeCloseTo(2);
    expect(abstandZwischen(a, { cx: 0, cy: 0, winkel: 90 }, b, pb)).toBe(0);
  });

  it("ist 0, wenn ein Zelt ganz im anderen steht", () => {
    const p = { cx: 0, cy: 0, winkel: 0 };
    expect(abstandZwischen(eckig("a", 8, 8), p, eckig("b", 2, 2), p)).toBe(0);
    expect(abstandZwischen(eckig("a", 8, 8), p, rund("b", 2), p)).toBe(0);
  });
});

describe("findeEngstellen", () => {
  it("meldet bei Weg 0 nur Zelte, die ineinander stehen", () => {
    const zelte = [eckig("a", 2, 2), eckig("b", 2, 2)];
    const a = { cx: 0, cy: 0, winkel: 0 };
    expect(findeEngstellen(zelte, { a, b: { cx: 2, cy: 0, winkel: 0 } }, 0)).toEqual([]);
    expect(findeEngstellen(zelte, { a, b: { cx: 1.5, cy: 0, winkel: 0 } }, 0)).toHaveLength(1);
  });
});

describe("gespeicherte Standorte", () => {
  it("liest alte Pläne mit linker oberer Ecke samt Weg", () => {
    expect(lesePlatz(eckig("a", 2, 4), { x: 1, y: 1 }, 0.5)).toEqual({ cx: 2.5, cy: 3.5, winkel: 0 });
    expect(lesePlatz(eckig("a", 2, 4), { x: 0, y: 0, rotated: true }, 0)?.winkel).toBe(90);
  });

  it("rückt beim Ändern des Weges nichts, was von Hand steht", () => {
    const zelte = [eckig("a", 2, 2)];
    const fest = { a: { cx: 7, cy: 9, angle: 30 } };
    expect(stelleAuf(zelte, fest, 0)).toEqual(stelleAuf(zelte, fest, 2));
  });

  it("stellt ein neues Zelt neben die verschobenen statt hinein", () => {
    const zelte = lager();
    const p = ordneLager(zelte.slice(0, -1), 1);
    const fest = Object.fromEntries(Object.entries(p).map(([id, q]) => [id, { cx: q.cx + 20, cy: q.cy }]));
    const danach = stelleAuf(zelte, fest, 1);
    expect(findeEngstellen(zelte, danach, 1)).toEqual([]);
    expect(danach.a.cx).toBeCloseTo(p.a.cx + 20);
  });
});

describe("Standardaufbau", () => {
  const kueche = eckig("kueche", 5, 8);
  const scheune = eckig("scheune", 11, 11);
  const versorgung = eckig("versorgung", 4, 6);
  const standard = [
    { zelt: kueche, platz: { cx: 2.5, cy: 4, winkel: 0 } },
    { zelt: scheune, platz: { cx: 11.5, cy: 5.5, winkel: 0 } },
    { zelt: versorgung, platz: { cx: 2, cy: 12, winkel: 0 } },
  ];
  const vereinszelte = standard.map((s) => s.zelt);
  const mitglieder = [rund("a", 6), rund("b", 5), eckig("c", 3, 4), eckig("d", 2.5, 3)];

  it("stellt die Zelte des Vereins genau so auf und alle weiteren daneben", () => {
    const zelte = [...mitglieder, ...vereinszelte];
    const p = ordneLager(zelte, 1, undefined, standard);
    expect(p.scheune.cx - p.kueche.cx).toBeCloseTo(9);
    expect(p.versorgung.cy - p.kueche.cy).toBeCloseTo(8);
    expect(findeEngstellen(zelte, p, 1, standard)).toEqual([]);
  });

  it("füllt mit weiteren Zelten den Platz eines Vereinszelts, das nicht mitkommt", () => {
    const zelte = [kueche, versorgung, rund("gast", 9)];
    const p = ordneLager(zelte, 1, undefined, standard);
    expect(p.versorgung.cy - p.kueche.cy).toBeCloseTo(8);
    expect(Math.abs(p.gast.cx - p.kueche.cx - 9)).toBeLessThanOrEqual(1);
    expect(p.gast.cy - p.kueche.cy).toBeLessThanOrEqual(2.5);
    expect(findeEngstellen(zelte, p, 1, standard)).toEqual([]);
  });

  it("dreht den ganzen Aufbau, wenn er nur so auf die Wiese passt", () => {
    const wiese = { breite: 15.5, tiefe: 17.5 };
    const p = ordneLager(vereinszelte, 1, wiese, standard);
    expect(stehenDrueber(vereinszelte, p, wiese)).toEqual([]);
    expect(Math.abs(p.scheune.cy - p.kueche.cy)).toBeCloseTo(9);
    expect(p.kueche.winkel).toBe(90);
  });

  it("gibt den Aufbau auf, wenn das Lager sonst nicht auf die Wiese passt", () => {
    const zelte = [kueche, scheune];
    const lang = [{ zelt: kueche, platz: { cx: 0, cy: 0, winkel: 0 } }, { zelt: scheune, platz: { cx: 30, cy: 0, winkel: 0 } }];
    const wiese = { breite: 18, tiefe: 12 };
    expect(stehenDrueber(zelte, ordneLager(zelte, 1, wiese, lang), wiese)).toEqual([]);
  });

  it("meldet nicht, was im Aufbau enger stehen soll, aber was hineingeschoben wird", () => {
    const eng = [{ zelt: kueche, platz: { cx: 0, cy: 0, winkel: 0 } }, { zelt: versorgung, platz: { cx: 4.7, cy: 0, winkel: 0 } }];
    const zelte = eng.map((s) => s.zelt);
    const p = ordneLager(zelte, 1, undefined, eng);
    expect(findeEngstellen(zelte, p, 1)).toHaveLength(1);
    expect(findeEngstellen(zelte, p, 1, eng)).toEqual([]);
    expect(findeEngstellen(zelte, { ...p, versorgung: p.kueche }, 1, eng)).toHaveLength(1);
  });

  it("rührt verschobene Zelte nicht an", () => {
    const fest = { kueche: { cx: 40, cy: 40, angle: 15 } };
    expect(stelleAuf(vereinszelte, fest, 1, undefined, standard).kueche).toEqual({ cx: 40, cy: 40, winkel: 15 });
  });
});

describe("Platzbedarf", () => {
  it("rechnet ein rundes Zelt als Kreis, seinen Bedarf auf der Wiese aber als Quadrat", () => {
    const zelte = [rund("a", 4)];
    expect(standflaeche(zelte[0])).toBeCloseTo(12.57, 1);
    expect(umrissDesLagers(zelte, ordneLager(zelte, 2)).flaeche).toBeCloseTo(16);
  });

  it("stellt das Lager auf eine schmale Wiese, wenn es dort hinpasst", () => {
    const zelte = Array.from({ length: 6 }, (_, i) => eckig(`z${i}`, 3, 3));
    const wiese = { breite: 7, tiefe: 30 };
    const p = ordneLager(zelte, 1, wiese);
    expect(stehenDrueber(zelte, p, wiese)).toEqual([]);
  });

  it("stellt das größte Zelt an den Rand, wenn daneben sonst nichts mehr passt", () => {
    const zelte = [eckig("kueche", 5, 8), eckig("scheune", 11, 11)];
    const wiese = { breite: 17, tiefe: 11 };
    expect(stehenDrueber(zelte, ordneLager(zelte, 1, wiese), wiese)).toEqual([]);
  });

  it("nennt Zelte, die über den Rand der Wiese stehen", () => {
    const zelte = [eckig("a", 4, 4)];
    expect(stehenDrueber(zelte, { a: { cx: 1, cy: 5, winkel: 0 } }, { breite: 10, tiefe: 10 })).toHaveLength(1);
  });
});

describe("passtAuf", () => {
  const umriss = { minX: 0, minY: 0, breite: 18, tiefe: 12, flaeche: 216 };
  it("sagt ja, wenn beide Maße reichen", () => {
    expect(passtAuf(umriss, { breite: 18, tiefe: 12 })).toMatchObject({ passt: true });
  });
  it("nennt das fehlende Maß", () => {
    expect(passtAuf(umriss, { breite: 15.5, tiefe: 40 })).toEqual({ passt: false, satz: "Für 15,5 × 40 m fehlen 2,5 m in der Breite." });
  });
});
