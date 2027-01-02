import { describe, expect, it } from "vitest";
import { BRETTSPIELE, type Brettspielart } from "@/lib/spiele";
import { anleitungMaengel, bilderfolge, loesungsbilder, stellungLesen, type Spielanleitung } from "@/lib/spiele/anleitung";
import { brettVon, istHausbrett, punktname } from "@/lib/spiele/bretter";
import { rechnerzug } from "@/lib/spiele/rechner";
import { schachziele } from "@/lib/spiele/gangarten";
import { schachaufgabe } from "@/lib/spiele/schach";
import { HAND, WARTET, WEG, ZIEL, aufBrett, type Brettspiel, type Farbe, type Figurenart, type Lage, type Stein } from "@/lib/spiele/typen";
import { WUERFELSPIELE, haeufigkeit, panquistErtrag, type Werfer, type Wuerfelspielart } from "@/lib/spiele/wuerfelspiele";

/** Ein Zufall, der bei jedem Lauf dieselben Zahlen gibt. */
function zufallAus(samen: number) {
  let s = samen;
  return () => ((s = (s * 1103515245 + 12345) % 2147483648) >>> 8) / 8388608;
}
const wurf = (zufall: () => number, n: number, flaechen = 6) => Array.from({ length: n }, () => 1 + Math.floor(zufall() * flaechen));

/** Spielt aufs Geratewohl, höchstens `hoechstens` halbe Züge, und prüft unterwegs. */
function spiele(spiel: Brettspiel, zufall: () => number, hoechstens: number, pruefe?: (lage: Lage) => void) {
  let lage = spiel.anfang();
  let wuerfe = 0;
  for (let n = 0; n < hoechstens && !spiel.ausgang(lage); n++) {
    const zuege = spiel.zuege(lage);
    if (!zuege.length) {
      expect(spiel.wuerfel, spiel.ansage(lage)).toBeGreaterThan(0);
      lage = spiel.wirf!(lage, wurf(zufall, spiel.wuerfel!, spiel.flaechen));
      wuerfe++;
    } else lage = spiel.ziehe(lage, zuege[Math.floor(zufall() * zuege.length)]);
    pruefe?.(lage);
  }
  return { lage, ausgang: spiel.ausgang(lage), wuerfe };
}
const ziehe = (spiel: Brettspiel, lage: Lage, von: string, nach: string) => {
  const zug = spiel.zuege(lage).find((z) => z.nach === nach && (z.stein === von || lage.steine.find((s) => s.id === z.stein)?.ort === von));
  if (!zug) throw new Error(`${von} nach ${nach} geht nicht: ${spiel.ansage(lage)}`);
  return spiel.ziehe(lage, zug);
};
const steine = (farbe: Farbe, ...orte: string[]): Stein[] => orte.map((ort, i) => ({ id: `${farbe}${i + 1}`, farbe, ort }));
const lageMit = (spiel: Brettspiel, hell: string[], dunkel: string[], mehr: Partial<Lage> = {}): Lage => ({ ...spiel.anfang(), steine: [...steine("hell", ...hell), ...steine("dunkel", ...dunkel)], gesehen: {}, ...mehr });
const figuren = (farbe: Farbe, liste: string): Stein[] => liste.split(", ").map((f, i) => { const [art, ort] = f.split(" "); return { id: `${farbe}${i + 1}`, farbe, art: art as Figurenart, ort }; });

describe("Bretter", () => {
  it("haben so viele Punkte, Wege und Mühlen wie auf dem Tisch", () => {
    const wege = (art: Parameters<typeof brettVon>[0]) => [...brettVon(art).nachbarn.values()].flat().length / 2;
    expect([brettVon("muehle").punkte.size, wege("muehle"), brettVon("muehle").reihen.length]).toEqual([24, 32, 16]);
    expect([brettVon("muehle-klein").punkte.size, wege("muehle-klein"), brettVon("muehle-klein").reihen.length]).toEqual([9, 16, 8]);
    expect([brettVon("alquerque").punkte.size, wege("alquerque")]).toEqual([25, 56]);
    expect([brettVon("zabel").punkte.size, brettVon("schach").punkte.size]).toEqual([24, 64]);
  });
});

/** Lange Spiele brauchen mehr Züge bis zum Ende, große Bretter mehr Zeit je Zug. */
const PROBE: Partial<Record<Brettspielart, { partien: number; zuege: number; endet?: false }>> = {
  "langes-spiel": { partien: 3, zuege: 3000 }, kaiser: { partien: 3, zuege: 3000 }, "die-welt": { partien: 3, zuege: 3000 },
  kurierspiel: { partien: 2, zuege: 250, endet: false }, "grosses-schach": { partien: 2, zuege: 120, endet: false },
};

describe("alle Brettspiele", () => {
  it.each(Object.keys(BRETTSPIELE) as Brettspielart[])("%s läuft durch, ohne dass zwei Steine auf einem Punkt stehen oder einer verschwindet", (art) => {
    const spiel: Brettspiel = BRETTSPIELE[art];
    const zufall = zufallAus(7);
    const anzahl = spiel.anfang().steine.length;
    const { partien, zuege, endet = true } = PROBE[art] ?? { partien: 12, zuege: 500 };
    let beendet = 0;
    for (let i = 0; i < partien; i++) {
      const { ausgang } = spiele(spiel, zufall, zuege, (lage) => {
        expect(lage.steine).toHaveLength(anzahl);
        if (istHausbrett(spiel.brett)) return;
        const belegt = lage.steine.filter((s) => ![HAND, WEG, WARTET, ZIEL].includes(s.ort));
        expect(aufBrett(belegt).size).toBe(belegt.length);
      });
      if (ausgang) beendet++;
    }
    if (endet) expect(beendet).toBeGreaterThan(0);
  });

  it("der Gegner am Gerät nimmt, was er sofort gewinnen kann", () => {
    const spiel = BRETTSPIELE["muehle-klein"];
    const danach = rechnerzug(spiel, lageMit(spiel, ["a1", "b1", HAND], ["a3", "c3", HAND]), () => 0);
    expect(spiel.ausgang(danach)?.sieger).toBe("hell");
  });
});

describe("Mühle", () => {
  const gross = BRETTSPIELE.muehle;

  it("klein: Der erste Stein darf nicht in die Mitte, schräg zählt", () => {
    const klein = BRETTSPIELE["muehle-klein"];
    expect(klein.zuege(klein.anfang()).map((z) => z.nach)).not.toContain("b2");
    expect(klein.ausgang(lageMit(klein, ["a1", "b2", "c3"], ["a3", "b3", HAND]))?.sieger).toBe("hell");
  });

  it("groß: Eine Reihe nimmt einen Stein, zwei Reihen nehmen zwei, auch aus einer Mühle", () => {
    const eine = ziehe(gross, lageMit(gross, ["a1", "d1", HAND], ["a7", "d7", "g7", HAND]), HAND, "g1");
    expect(eine.nimmt).toBe(1);
    expect(gross.zuege(eine)).toHaveLength(3);
    expect(gross.ziehe(eine, gross.zuege(eine)[0]).dran).toBe("dunkel");
    const zwei = ziehe(gross, lageMit(gross, ["a1", "d1", "g4", "g7", HAND], ["a7", "d7", "b4", HAND]), HAND, "g1");
    expect(zwei.nimmt).toBe(2);
  });

  it("groß: Mit drei Steinen springt niemand, mit zweien ist es aus", () => {
    const drei = lageMit(gross, ["a1", "g7", "d2"], ["a7", "d7", "b4", "e5"]);
    expect(gross.zuege(drei).filter((z) => z.stein === "hell1").map((z) => z.nach).sort()).toEqual(["a4", "d1"]);
    expect(gross.ausgang(lageMit(gross, ["a1", "g7", WEG], ["a7", "d7", "b4"]))?.sieger).toBe("dunkel");
  });

  it("mit Würfeln: Nur vier Würfe lassen springen, und beim Setzen gibt es keine Reihe", () => {
    const spiel = BRETTSPIELE["muehle-wuerfel"];
    const lage = lageMit(spiel, ["a1", "d1", "e5"], ["a7", "d7", "b4"], { wuerfel: null });
    expect(spiel.zuege(lage)).toEqual([]);
    const geht = (augen: number[]) => spiel.zuege(spiel.wirf!(lage, augen)).some((z) => z.stein === "hell3" && z.nach === "g1");
    expect([[6, 5, 4], [3, 6, 3], [2, 5, 2], [1, 4, 1]].every(geht)).toBe(true);
    expect([[6, 6, 6], [1, 2, 3]].some(geht)).toBe(false);
    expect(spiel.zuege(lageMit(spiel, ["a1", "d1", HAND], ["a7", HAND])).map((z) => z.nach)).not.toContain("g1");
  });
});

describe("Alquerque und Hasenjagd", () => {
  it("Alquerque: Der erste Zug muss in die Mitte, danach wird geschlagen", () => {
    const spiel = BRETTSPIELE.alquerque;
    const anfang = spiel.anfang();
    expect(new Set(spiel.zuege(anfang).map((z) => z.nach))).toEqual(new Set(["c3"]));
    const danach = spiel.ziehe(anfang, spiel.zuege(anfang)[0]);
    expect(spiel.zuege(danach).every((z) => z.schlaegt)).toBe(true);
  });

  it("Alquerque: Nach einem Sprung darf man weiterspringen oder aufhören", () => {
    const spiel = BRETTSPIELE.alquerque;
    const danach = ziehe(spiel, lageMit(spiel, ["a1"], ["a2", "a4", "e5"]), "a1", "a3");
    expect(danach).toMatchObject({ dran: "hell", springt: "hell1" });
    expect(spiel.aufhoeren!(danach).dran).toBe("dunkel");
    expect(ziehe(spiel, danach, "a3", "a5").dran).toBe("dunkel");
  });

  it("Hasenjagd: Nur der Hase springt, und er verliert, wenn er festsitzt", () => {
    const spiel = BRETTSPIELE.hasenjagd;
    expect(spiel.anfang().steine.filter((s) => s.farbe === "dunkel")).toHaveLength(12);
    expect(BRETTSPIELE["hasenjagd-10"].anfang().steine).toHaveLength(11);
    const jaeger = lageMit(spiel, ["c3"], ["c4", "b2", "a1", "a2", "a3", "a4", "a5", "e1", "e2", "e3"], { dran: "dunkel" });
    expect(spiel.zuege(jaeger).some((z) => z.schlaegt)).toBe(false);
    const fest = lageMit(spiel, ["a1"], ["a2", "b1", "b2", "a3", "c1", "c3", "e1", "e2", "e3", "e4"]);
    expect(spiel.ausgang(fest)?.sieger).toBe("dunkel");
    expect(spiel.ausgang(lageMit(spiel, ["c3"], ["a1", "a2", "a3", "a4", "a5", "e1", "e2", "e3", "e4"]))?.sieger).toBe("hell");
  });
});

describe("Wurfzabel", () => {
  const spiel = BRETTSPIELE["alle-steine"];
  const mitWurf = (hell: string[], dunkel: string[], augen: number[], dran: Farbe = "hell") => spiel.wirf!(lageMit(spiel, hell, dunkel, { dran }), augen);

  it("steht wie beim Backgammon und lässt nicht auf zwei fremde Steine", () => {
    const lage = spiel.wirf!(spiel.anfang(), [5, 1]);
    const wege = spiel.zuege(lage).map((z) => `${lage.steine.find((s) => s.id === z.stein)?.ort}>${z.nach}`);
    expect(wege.sort()).toEqual(["1>2", "12>17", "17>18", "17>22", "19>20", "19>24"].filter((w) => w !== "19>24").sort());
  });

  it("schlägt einen einzelnen Stein; der kommt mit der Eins auf Haus 24 wieder herein", () => {
    const danach = ziehe(spiel, mitWurf(["1", "1"], ["4", "20"], [3, 6]), "1", "4");
    expect(danach.steine.find((s) => s.id === "dunkel1")?.ort).toBe(WARTET);
    const wieder = mitWurf(["1"], [WARTET, "10"], [1, 2], "dunkel");
    expect(new Set(spiel.zuege(wieder).map((z) => z.nach))).toEqual(new Set(["24", "23"]));
    expect(spiel.zuege(wieder).every((z) => z.stein === "dunkel1")).toBe(true);
  });

  it("würfelt erst hinaus, wenn alle im letzten Feld stehen, und mit zu hoher Zahl den hintersten", () => {
    expect(spiel.zuege(mitWurf(["18", "24"], ["1"], [1, 1])).some((z) => z.nach === ZIEL)).toBe(false);
    const ende = mitWurf(["21", "23"], ["1"], [6, 2]);
    expect(spiel.zuege(ende).filter((z) => z.nach === ZIEL).map((z) => z.stein)).toEqual(["hell1", "hell2"]);
  });

  it("gibt einen Wurf weiter, der nicht geht", () => {
    const fest = mitWurf([WARTET], ["1", "1", "2", "2"], [1, 2]);
    expect(fest).toMatchObject({ dran: "dunkel", wuerfel: null, meldung: "Hell kann die 1 und die 2 nicht ziehen." });
  });

  it("Doblet dauert im Mittel 16 bis 17 Würfe, und der andere nutzt, was übrig bleibt", () => {
    const zufall = zufallAus(3);
    const mittel = Array.from({ length: 1500 }, () => spiele(BRETTSPIELE.doblet, zufall, 400).wuerfe).reduce((a, b) => a + b, 0) / 1500;
    expect(mittel).toBeGreaterThan(16);
    expect(mittel).toBeLessThan(17);
  });
});

describe("Schach um 1300", () => {
  const ziele = (art: Figurenart, ort: string, zeit: "1300" | "heute", mehr: Partial<Stein> = {}) =>
    schachziele({ id: "x", farbe: "hell", art, ort, ...mehr }, new Map(), zeit).map((z) => z.feld).sort();

  it("zieht die Königin ein Feld schräg und den Alten genau zwei", () => {
    expect(ziele("Königin", "d4", "1300", { gezogen: true })).toEqual(["c3", "c5", "e3", "e5"]);
    expect(ziele("Alter", "d4", "1300")).toEqual(["b2", "b6", "f2", "f6"]);
    expect(ziele("Königin", "d4", "heute")).toHaveLength(27);
    expect(ziele("Alter", "d4", "heute")).toHaveLength(13);
  });

  it("gibt König und Königin beim ersten Zug einen Sprung", () => {
    expect(ziele("Königin", "d1", "1300")).toEqual(["b1", "b3", "c2", "d3", "e2", "f1", "f3"]);
    expect(ziele("König", "e1", "1300")).toEqual(expect.arrayContaining(["c1", "g1", "e3", "d3", "g2"]));
    expect(ziele("König", "e1", "1300", { gezogen: true })).toHaveLength(5);
  });

  it("lässt am Anfang auch Alte, Königin und König springen und verwandelt den Venden in eine Königin", () => {
    const spiel = BRETTSPIELE.schach;
    const anfang = spiel.anfang();
    const jeFigur: Record<string, number> = {};
    for (const z of spiel.zuege(anfang)) { const art = anfang.steine.find((s) => s.id === z.stein)!.art!; jeFigur[art] = (jeFigur[art] ?? 0) + 1; }
    expect(jeFigur).toEqual({ Vende: 16, Ritter: 4, Alter: 4, "Königin": 3, "König": 5 });
    const lage = { ...spiel.anfang(), steine: [...figuren("hell", "König a1, Vende h7"), ...figuren("dunkel", "König a8, Roch b8")] };
    expect(ziehe(spiel, lage, "h7", "h8").steine.find((s) => s.ort === "h8")).toMatchObject({ art: "Königin", gezogen: false });
  });

  const aufgaben: [string, Farbe, string, string, string[]][] = [
    ["Niederrhein 7", "hell", "König h1, Roch a1, Ritter a4, Königin e5", "König a8", ["a4 c5", "a8 b8", "e5 d6", "b8 c8", "a1 a8"]],
    ["Niederrhein 21", "hell", "König d1, Roch c1, Roch g1", "König d3", ["g1 g4", "d3 e3", "c1 c3", "e3 f2", "c3 b3", "f2 f1", "b3 f3"]],
  ];
  it.each(aufgaben)("die Aufgabe %s geht auf", (_, dran, hell, dunkel, loesung) => {
    const spiel = schachaufgabe([...figuren("hell", hell), ...figuren("dunkel", dunkel)], dran);
    const ende = loesung.reduce((lage, zug) => ziehe(spiel, lage, zug.split(" ")[0], zug.split(" ")[1]), spiel.anfang());
    expect(spiel.ausgang(ende)).toMatchObject({ sieger: dran });
    expect(spiel.ausgang(ende)?.grund).toContain("matt");
  });

  it("mit Würfeln zieht die gewürfelte Figur, und wer nicht kann, setzt aus", () => {
    const spiel = BRETTSPIELE["schach-wuerfel"];
    const ritter = spiel.wirf!(spiel.anfang(), [3]);
    expect(new Set(spiel.zuege(ritter).map((z) => ritter.steine.find((s) => s.id === z.stein)?.art))).toEqual(new Set(["Ritter"]));
    expect(spiel.wirf!(spiel.anfang(), [4])).toMatchObject({ dran: "dunkel", wuerfel: null });
  });
});

describe("Würfelspiele", () => {
  const ablauf = (art: Wuerfelspielart, ...wuerfe: number[][]) => wuerfe.reduce((stand, augen) => WUERFELSPIELE[art].wirf(stand, augen), WUERFELSPIELE[art].anfang("erster"));

  it("Azar: erste Zahl für den anderen, zweite für mich", () => {
    expect(ablauf("azar", [6, 6, 3]).sieger).toBe("erster");
    expect(ablauf("azar", [4, 4, 2], [6, 6, 6]).sieger).toBe("zweiter");
    expect(ablauf("azar", [4, 4, 2], [5, 3, 2]).chance).toEqual({});
    expect(ablauf("azar", [4, 4, 2], [4, 4, 1], [1, 1, 1]).sieger).toBeUndefined();
    expect(ablauf("azar", [4, 4, 2], [4, 4, 1], [3, 3, 3]).sieger).toBe("erster");
    expect(ablauf("azar", [4, 4, 2], [4, 4, 1], [5, 5, 1], [6, 3, 1]).sieger).toBe("zweiter");
  });

  it("Riffa und die anderen enden, wie die Regel es sagt", () => {
    expect(ablauf("riffa", [1, 2], [3, 3], [4], [5, 5], [1]).sieger).toBe("zweiter");
    expect(ablauf("riffa", [3, 3], [4], [4, 4], [2]).sieger).toBeNull();
    expect(ablauf("pasch-mit-eins", [1, 1, 2], [4, 4, 1]).sieger).toBe("zweiter");
    expect(ablauf("eins-wie-zwei", [5], [2, 3]).sieger).toBe("erster");
    expect(ablauf("triga", [2, 2, 2]).sieger).toBe("erster");
  });

  it("gibt dem, der anfängt, so viel Vorteil, wie in den Regeln steht", () => {
    const zufall = zufallAus(11);
    const vorteil = (art: Wuerfelspielart, spielezahl: number) => {
      let siege = 0;
      for (let i = 0; i < spielezahl; i++) {
        let stand = WUERFELSPIELE[art].anfang("erster");
        while (stand.sieger === undefined) stand = WUERFELSPIELE[art].wirf(stand, wurf(zufall, stand.anzahl));
        if (stand.sieger === ("erster" satisfies Werfer)) siege++;
      }
      return Math.round((100 * siege) / spielezahl);
    };
    const nahe = (wert: number, soll: number) => expect(Math.abs(wert - soll)).toBeLessThanOrEqual(2);
    nahe(vorteil("azar", 20000), 52);
    nahe(vorteil("triga", 20000), 56);
    nahe(vorteil("guirguiesca", 20000), 57);
    nahe(vorteil("eins-wie-zwei", 20000), 57);
    nahe(vorteil("marlota", 20000), 50);
    nahe(vorteil("halber-azar", 20000), 62);
  });

  it("Marlota und Panquist zählen nur 7 bis 14, und der Wurf sagt, wie viel er bringt", () => {
    expect(ablauf("marlota", [6, 5, 5], [4, 3, 1], [4, 3, 1], [5, 4, 2], [6, 6, 1], [6, 4, 1])).toMatchObject({ sieger: "erster", chance: { erster: 11, zweiter: 8 } });
    expect(ablauf("panquist", [4, 3, 2], [6, 4, 1])).toMatchObject({ dran: "zweiter" });
    expect(ablauf("panquist", [4, 3, 2], [6, 4, 1], [5, 5, 1])).toMatchObject({ sieger: "erster", ertrag: 3 });
    const wuerfe = [1, 2, 3, 4, 5, 6].flatMap((a) => [1, 2, 3, 4, 5, 6].flatMap((b) => [1, 2, 3, 4, 5, 6].map((c) => [a, b, c]))).filter((w) => { const n = w[0] + w[1] + w[2]; return n >= 7 && n <= 14; });
    expect(wuerfe.every((w) => panquistErtrag(w) >= 1)).toBe(true);
  });

  it("Halber Azar: vier Punkte nach der fremden Zahl, und der Treffer bringt alles oder nimmt alles", () => {
    const punkte = (...wuerfe: number[][]) => ablauf("halber-azar", ...wuerfe).punkte;
    expect(punkte([6, 6, 3], [5, 3, 2], [2, 1, 1], [1, 1, 1], [4, 4, 3])).toEqual({ erster: 9, zweiter: 0 });
    const zweiterDran = [[5, 3, 2], [4, 4, 3]];
    expect(punkte(...zweiterDran, [5, 3, 2], [6, 3, 1], [6, 6, 5])).toEqual({ erster: 0, zweiter: 6 });
    expect(punkte(...zweiterDran, [5, 3, 2], [6, 3, 1], [5, 4, 1])).toEqual({ erster: 3, zweiter: 0 });
  });

  it("zählt, wie oft jede Summe fällt", () => {
    const drei = haeufigkeit(3);
    expect([drei.get(3), drei.get(7), drei.get(10), drei.get(18)]).toEqual([1, 15, 27, 1]);
  });
});

it("punktname zählt Spalten als Buchstaben und Reihen ab eins", () => expect(punktname(6, 0)).toBe("g1"));

describe("Anleitung", () => {
  const anleitung = (mehr: Partial<Spielanleitung>): Spielanleitung => ({ id: "x", name: "Ball", text: "", schritte: [{ titel: "", text: "" }], ...mehr });

  it("bewegt auf einer freien Fläche Leute und Dinge bei ihrem Namen", () => {
    const [[anfang, wurf]] = bilderfolge([{ stellung: "hell: Mensch=anna 20-60, Ball=ball 25-60; dunkel: Kind=ben 80-60", ablauf: ["ball nach 76-60, ben wird Blinder | Ben fängt"] }], "platz");
    expect(anfang.steine.map((s) => [s.name, s.sache, s.ort])).toEqual([["anna", "Mensch", "20-60"], ["ball", "Ball", "25-60"], ["ben", "Kind", "80-60"]]);
    expect(wurf.text).toBe("Ben fängt");
    expect(wurf.steine.find((s) => s.name === "ball")?.ort).toBe("76-60");
    expect(wurf.steine.find((s) => s.name === "ben")?.sache).toBe("Blinder");
  });

  it("zählt weiter, wenn eine Farbe zweimal vorkommt, sonst lägen zwei Dinge aufeinander", () => {
    const ids = stellungLesen("dunkel: Hirsch 10-10; hell: Kind 20-20; dunkel: Kind 30-30", "platz").map((s) => s.id);
    expect(new Set(ids).size).toBe(3);
  });

  it("kommt ohne Brett aus, wenn nur gewürfelt wird", () => {
    expect(bilderfolge([{ ablauf: ["wurf 3 5 6"] }], undefined)[0][1].wurf).toEqual([3, 5, 6]);
    const [[, gestellt]] = bilderfolge([{ stellung: "hell: hand x6", ablauf: ["hell setzt 6 x5"] }], "zabel");
    expect(gestellt.steine.filter((s) => s.ort === "6")).toHaveLength(5);
  });

  it("meldet, was nicht geht, mit Namen und Grund", () => {
    const grund = (mehr: Partial<Spielanleitung>) => anleitungMaengel(anleitung(mehr)).join();
    const schritt = (stellung: string, ablauf: string[] = []) => [{ titel: "", text: "", stellung, ablauf }];
    expect(grund({ brett: "platz", schritte: schritt("hell: Drache 20-20") })).toContain("Ball, Schritte: „Drache 20-20“");
    expect(grund({ brett: "platz", schritte: schritt("hell: Kind=a 20-20", ["b nach 30-30"]) })).toContain("Auf „b“ steht kein Stein");
    expect(grund({ brett: "muehle", schritte: schritt("hell: z9") })).toContain("gibt es auf diesem Brett nicht");
    expect(grund({ schritte: [{ titel: "", text: "", ablauf: ["a1 nach a2"] }] })).toContain("braucht ein Brett");
    expect(grund({ regeln: "halma" })).toContain("kennt das Gerät nicht");
    expect(grund({ schritte: [] })).toContain("mindestens einen Schritt");
    expect(grund({ brett: "platz", schritte: schritt("hell: Kind=a 20-20", ["a nach 30-30"]) })).toBe("");
  });

  it("spielt die Lösung eines Rätsels Zug für Zug vor", () => {
    const bilder = loesungsbilder({ id: "a", name: "A", text: "", zuege: 1, stellung: "hell: Roch a1; dunkel: König a8", loesung: ["a1 nach b1", "a8 nach a7"] });
    expect(bilder).toHaveLength(3);
    expect(bilder[2].steine.map((s) => s.ort).sort()).toEqual(["a7", "b1"]);
  });
});
