import { describe, expect, it } from "vitest";
import { aufnahmeStreichen, zusammenfuehren } from "@/lib/scan/zusammenfuehren";
import type { Aufnahme, Sitzung } from "@/lib/scan/speicher";

/** Zwei Geräte, ein Buch: Was gilt, wenn beide etwas geändert haben? */

const aufnahme = (id: string, extra: Partial<Aufnahme> = {}): Aufnahme => ({
  id, rohId: `r${id}`, zuschnitt: { drehung: 0 } as Aufnahme["zuschnitt"], stand: 1,
  seiten: [{ id: `s${id}`, bildId: `b${id}`, breite: 1, hoehe: 1, befund: { zeilen: 5 } as never }], ...extra,
});
const buch = (ids: string, extra: Partial<Sitzung> = {}): Sitzung => ({
  version: 1, weiche: null, zuschnitt: { bund: 0.5 } as Sitzung["zuschnitt"], schriftWahl: "auto", schrift: null,
  aufnahmen: [...ids].map((i) => aufnahme(i)), projekt: "p", ...extra,
});
const folge = (s: Sitzung) => s.aufnahmen.map((a) => a.id).join("");
const mit = (s: Sitzung, id: string, extra: Partial<Aufnahme>): Sitzung => ({ ...s, aufnahmen: s.aufnahmen.map((a) => (a.id === id ? { ...a, ...extra } : a)) });
const neuesBild = (id: string, bildId: string) => ({ seiten: [{ ...aufnahme(id).seiten[0], bildId }] });

describe("Ein Buch auf zwei Geräten zusammenführen", () => {
  it("behält die neuen Seiten beider Geräte, die gesicherten zuerst", () => {
    expect(folge(zusammenfuehren(buch("abc"), buch("abcxy"), buch("abcuv")))).toBe("abcuvxy");
  });

  it("setzt eine eingefügte Aufnahme hinter ihre Vorgängerin", () => {
    expect(folge(zusammenfuehren(buch("abc"), buch("axbc"), buch("abcu")))).toBe("axbcu");
    expect(folge(zusammenfuehren(buch("abc"), buch("xabc"), buch("abc")))).toBe("xabc");
  });

  it("übernimmt eine neue Reihenfolge, gleich auf welchem Gerät", () => {
    expect(folge(zusammenfuehren(buch("abc"), buch("bac"), buch("abcu")))).toBe("bacu");
    expect(folge(zusammenfuehren(buch("abc"), buch("abcx"), buch("bac")))).toBe("bacx");
  });

  it("löscht nur, was jemand gelöscht hat", () => {
    expect(folge(zusammenfuehren(buch("abc"), aufnahmeStreichen(buch("abc"), "b"), buch("abcu")))).toBe("acu");
    expect(folge(zusammenfuehren(buch("abc"), buch("abcx"), aufnahmeStreichen(buch("abc"), "b")))).toBe("acx");
    // Ging ein Stand unterwegs verloren, kommen die Seiten zurück.
    expect(folge(zusammenfuehren(buch("abc"), buch("abc"), buch("a")))).toBe("abc");
    expect(folge(zusammenfuehren(buch("abc"), buch("a"), buch("abc")))).toBe("abc");
  });

  it("nimmt je Aufnahme die Änderung des Geräts, das sie gemacht hat", () => {
    const basis = buch("ab");
    const e = zusammenfuehren(basis, mit(basis, "a", neuesBild("a", "hier")), mit(basis, "b", neuesBild("b", "dort")));
    expect(e.aufnahmen.map((a) => a.seiten[0].bildId)).toEqual(["hier", "dort"]);
  });

  it("zieht von Hand Zugeschnittenes dem neu Gerechneten vor und übernimmt Lesewerte", () => {
    const basis = buch("a");
    const gerechnet = mit(basis, "a", { ...neuesBild("a", "g"), stand: 2 });
    const zugeschnitten = mit(basis, "a", { ...neuesBild("a", "z"), zuschnitt: { drehung: 90 } as never });
    expect(zusammenfuehren(basis, gerechnet, zugeschnitten).aufnahmen[0].seiten[0].bildId).toBe("z");
    expect(zusammenfuehren(basis, zugeschnitten, gerechnet).aufnahmen[0].seiten[0].bildId).toBe("z");

    const gelesen = mit(basis, "a", { seiten: [{ ...aufnahme("a").seiten[0], befund: { zeilen: 5, lesbarkeit: 80 } as never }] });
    const e = zusammenfuehren(basis, gelesen, mit(basis, "a", { ausgerichtet: true })).aufnahmen[0];
    expect(e).toMatchObject({ ausgerichtet: true, seiten: [{ befund: { lesbarkeit: 80 } }] });
  });

  it("führt Angaben je Feld zusammen und lässt die Kamera hier, wie sie steht", () => {
    const basis = buch("a", { angaben: { titel: "Alt", jahr: "1900" } });
    const e = zusammenfuehren(basis, buch("a", { angaben: { titel: "Neu", jahr: "1900" }, zuschnitt: { bund: 0.4 } as never }), buch("a", { angaben: { titel: "Alt", autor: "Wacker" } }));
    expect(e.angaben).toEqual({ titel: "Neu", autor: "Wacker" });
    expect(e.zuschnitt).toEqual({ bund: 0.4 });
  });

  it("bleibt gleich, wenn hier nichts beizutragen ist", () => {
    const dort = aufnahmeStreichen(buch("abcu", { angaben: { titel: "T" } }), "b");
    expect(JSON.stringify({ ...zusammenfuehren(buch("abc"), buch("abc"), dort), zuschnitt: 0 })).toBe(JSON.stringify({ ...dort, zuschnitt: 0 }));
  });

  it("kommt bei beliebigem Hin und Her auf beiden Geräten zum selben Buch, ohne etwas zu verlieren", () => {
    let saat = 7;
    const zufall = (n: number) => (saat = (saat * 48271) % 2147483647) % n;
    for (let lauf = 0; lauf < 300; lauf++) {
      let oben = buch("abcd"), nummer = 0;
      const geraete = [0, 1].map(() => ({ hier: oben, basis: oben }));
      const alle = new Set("abcd"), geloescht = new Set<string>();
      const abgleichen = (g: { hier: Sitzung; basis: Sitzung }) => {
        g.hier = zusammenfuehren(g.basis, g.hier, oben);
        const geschrieben = JSON.stringify(g.hier) !== JSON.stringify(oben);
        g.basis = oben = g.hier;
        return geschrieben;
      };
      for (let schritt = 0; schritt < 25; schritt++) {
        const g = geraete[zufall(2)], liste = g.hier.aufnahmen, art = zufall(5);
        const ziel = liste[zufall(liste.length || 1)]?.id;
        if (art === 0) abgleichen(g);
        else if (art === 1 && ziel) { g.hier = aufnahmeStreichen(g.hier, ziel); geloescht.add(ziel); }
        else if (art === 2 && ziel) g.hier = mit(g.hier, ziel, neuesBild(ziel, `n${schritt}`));
        else if (art === 3 && liste.length > 1) {
          const [erste, ...rest] = liste;
          g.hier = { ...g.hier, aufnahmen: [...rest, erste] };
        } else {
          const id = `n${nummer++}`;
          alle.add(id);
          g.hier = { ...g.hier, aufnahmen: [...liste, aufnahme(id)] };
        }
      }
      for (const g of [...geraete, ...geraete]) abgleichen(g);
      expect(geraete[0].hier).toEqual(geraete[1].hier);
      expect(geraete[0].hier.aufnahmen.map((a) => a.id).sort()).toEqual([...alle].filter((id) => !geloescht.has(id)).sort());
      // Danach ist Ruhe: Keines schreibt mehr.
      expect(geraete.map(abgleichen)).toEqual([false, false]);
    }
  });
});
