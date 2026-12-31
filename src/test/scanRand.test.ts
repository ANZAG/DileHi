// @vitest-environment node
import { describe, expect, it } from "vitest";
import { abstandVierecke, seitenFinden } from "@/lib/scan/seitenFinden";
import type { Pixel } from "@/lib/scan/geometrie";

/**
 * Den Rand des Buches finden. Was nicht passieren darf: auf einem weissen
 * Tisch einen Rahmen melden, der eine Seite abschneidet – dann lieber gar
 * keinen, und das Viereck bleibt, wie es von Hand gezogen ist.
 */

type Farbe = [number, number, number];
const KARTON: Farbe = [125, 98, 82];
const PAPIER: Farbe = [236, 229, 214];
const TISCH: Farbe = [242, 242, 244];

type Rechteck = { x0: number; y0: number; x1: number; y1: number };
const drin = (r: Rechteck | null | undefined, x: number, y: number, b: number, h: number) =>
  !!r && x >= r.x0 * b && x < r.x1 * b && y >= r.y0 * h && y < r.y1 * h;

function szene(grund: Farbe, buch: Rechteck | null, breite = 600, hoehe = 800, bild?: { r: Rechteck; farbe: Farbe }): Pixel {
  const daten = new Uint8ClampedArray(breite * hoehe * 4);
  for (let y = 0; y < hoehe; y++) {
    for (let x = 0; x < breite; x++) {
      const imBuch = drin(buch, x, y, breite, hoehe);
      // Zeilen dunkler Schrift auf der Seite
      const schrift = imBuch && y % 16 < 3 && x % 9 < 6;
      const f: Farbe = imBuch && drin(bild?.r, x, y, breite, hoehe) ? bild!.farbe
        : schrift ? [40, 40, 40] : imBuch ? PAPIER : grund;
      daten.set([...f, 255], (y * breite + x) * 4);
    }
  }
  return { breite, hoehe, daten };
}

describe("Rand des Buches finden", () => {
  it("findet ein Buch auf dunkler Unterlage, mit etwas Luft", () => {
    const buch = { x0: 0.15, y0: 0.3, x1: 0.85, y1: 0.7 };
    const v = seitenFinden(szene(KARTON, buch));
    expect(v).not.toBeNull();
    const erwartet = [{ x: 0.15, y: 0.3 }, { x: 0.85, y: 0.3 }, { x: 0.85, y: 0.7 }, { x: 0.15, y: 0.7 }] as const;
    expect(abstandVierecke(v!, [...erwartet] as never)).toBeLessThan(0.04);
    // Luft nach aussen, nie nach innen
    expect(v![0].x).toBeLessThanOrEqual(0.15);
    expect(v![2].y).toBeGreaterThanOrEqual(0.7);
  });

  it("nimmt einen Einband mit Abbildung bis an den Rand ganz, nicht nur das weisse Papier", () => {
    // Eine grüne Abbildung füllt das untere linke Viertel bis an die Kante.
    const buch = { x0: 0.2, y0: 0.2, x1: 0.8, y1: 0.85 };
    const FILZ: Farbe = [88, 82, 80];
    const v = seitenFinden(szene(FILZ, buch, 600, 800, { r: { x0: 0.2, y0: 0.55, x1: 0.5, y1: 0.85 }, farbe: [40, 120, 60] }));
    expect(v).not.toBeNull();
    // Die Ecke unten links liegt an der Buchecke, nicht innen an der Abbildung.
    expect(v![3].x).toBeLessThan(0.22);
    expect(v![3].y).toBeGreaterThan(0.83);
  });

  describe("Doppelseite mit einer randlosen farbigen Seite", () => {
    const TUCH: Farbe = [40, 38, 36], OCKER: Farbe = [165, 140, 70], HOLZ: Farbe = [92, 74, 48];
    /** Links Text, rechts ein Gemälde; am linken Bildrand auf Wunsch eine Hand. */
    const buch = (hand = false): Pixel => {
      const b = szene(TUCH, { x0: 0.12, y0: 0.1, x1: 0.93, y1: 0.9 }, 800, 600);
      for (let y = 0; y < 600; y++) for (let x = 0; x < 800; x++) {
        const f = x >= 420 && x < 744 && y >= 60 && y < 540 ? ((x >> 4) + (y >> 4)) % 3 ? OCKER : HOLZ
          : hand && x < 96 && y > 220 && y < 360 ? [150, 105, 85] as Farbe : null;
        if (f) b.daten.set([...f, 255], (y * 800 + x) * 4);
      }
      // Etwas in der Farbe des Bildes ragt über den Bildrand: Ohne Gegenmittel gälte das Bild als Tisch.
      for (let y = 560; y < 600; y++) for (let x = 0; x < 160; x++) b.daten.set([...(x % 32 < 16 ? OCKER : HOLZ), 255], (y * 800 + x) * 4);
      return b;
    };

    it("rahmt das ganze Buch, nicht nur die Textseite", () => {
      const v = seitenFinden(buch(), { doppel: true });
      expect(v![1].x).toBeGreaterThan(0.9);
      expect(v![0].x).toBeLessThan(0.13);
    });

    it("lässt eine Hand am Rand draussen", () => {
      const v = seitenFinden(buch(true), { doppel: true });
      expect(v![0].x).toBeGreaterThan(0.08);
    });
  });

  it("Einzelseite: lässt die Nachbarseite hinter dem Bund weg (dunklere Stufe am Rand)", () => {
    // Seite 0,05–0,85, dahinter bis zum Bildrand die Nachbarseite im Schatten.
    const bild = szene(KARTON, { x0: 0.05, y0: 0.15, x1: 0.85, y1: 0.85 });
    for (let y = Math.round(800 * 0.15); y < 800 * 0.85; y++) for (let x = Math.round(600 * 0.85); x < 600; x++) {
      bild.daten.set([170, 165, 155, 255], (y * 600 + x) * 4);
    }
    const einzeln = seitenFinden(bild);
    expect(einzeln).not.toBeNull();
    expect(einzeln![1].x).toBeLessThan(0.88);
    expect(einzeln![1].x).toBeGreaterThan(0.82);
    // Eine helle Seite ohne Stufe bleibt ganz (siehe oben); bei Doppelseite wird nicht geschnitten.
    const doppelt = seitenFinden(bild, { doppel: true });
    expect(doppelt === null || doppelt[1].x > 0.95).toBe(true);
  });

  it("findet einen farbigen Einband ohne Papier (Gegenstand auf der Unterlage)", () => {
    // Einband auf dunklem Stoff – darf nicht „Kein Buch erkannt“ melden.
    const STOFF: Farbe = [34, 38, 62];
    const buch = { x0: 0.12, y0: 0.2, x1: 0.8, y1: 0.85 };
    const bild = szene(STOFF, buch, 600, 800, { r: buch, farbe: [150, 105, 70] });
    const v = seitenFinden(bild);
    expect(v).not.toBeNull();
    expect(v![0].x).toBeGreaterThan(0.07);
    expect(v![0].x).toBeLessThan(0.14);
    expect(v![2].x).toBeGreaterThan(0.78);
    expect(v![2].x).toBeLessThan(0.85);
    expect(v![2].y).toBeGreaterThan(0.83);
  });

  it("Doppelseite: nimmt die Seite im Schatten mit (warmes Licht, kein helles Papier)", () => {
    // Linke Seite bräunlich im Schatten – der Rahmen darf nicht mitten im Buch
    // sitzen und nur die helle rechte Seite fassen.
    const STOFF: Farbe = [34, 38, 62];
    const buch = { x0: 0.08, y0: 0.3, x1: 0.92, y1: 0.7 };
    const bild = szene(STOFF, buch, 600, 800, { r: { x0: 0.08, y0: 0.3, x1: 0.5, y1: 0.7 }, farbe: [172, 138, 104] });
    const v = seitenFinden(bild, { doppel: true });
    expect(v).not.toBeNull();
    expect(v![0].x).toBeLessThan(0.11);
    expect(v![1].x).toBeGreaterThan(0.89);
    expect(v![0].y).toBeGreaterThan(0.26);
    expect(v![3].y).toBeLessThan(0.74);
  });

  it("Einzelseite: nimmt den Teil der Seite im Schatten mit (weicher Verlauf, keine Stufe)", () => {
    // Die linken 40 % der Seite liegen im warmen Schatten, mit weichem Übergang.
    const STOFF: Farbe = [34, 38, 62];
    const buch = { x0: 0.15, y0: 0.15, x1: 0.85, y1: 0.85 };
    const bild = szene(STOFF, buch);
    for (let y = 0; y < 800; y++) for (let x = 0; x < 600; x++) {
      if (!drin(buch, x, y, 600, 800)) continue;
      const t = (x / 600 - buch.x0) / (buch.x1 - buch.x0);
      const s = 1 / (1 + Math.exp((t - 0.4) * 14));
      const i = (y * 600 + x) * 4;
      bild.daten[i] *= 1 - 0.22 * s; bild.daten[i + 1] *= 1 - 0.33 * s; bild.daten[i + 2] *= 1 - 0.46 * s;
    }
    const v = seitenFinden(bild);
    expect(v).not.toBeNull();
    expect(v![0].x).toBeLessThan(0.18);
    expect(v![0].x).toBeGreaterThan(0.1);
    expect(v![1].x).toBeGreaterThan(0.82);
  });

  it("Einband mit Bild und grosser Schrift: schneidet nichts ab", () => {
    // Heller Einband auf dunklem Stoff. Links ein graues Haus über die halbe
    // Höhe, unten eine rosa Brüstung, darauf grosse schwarze Schrift, darunter
    // wieder hell. Beides macht Stufen, ist aber Teil des Bildes.
    const STOFF: Farbe = [34, 38, 62];
    const buch = { x0: 0.1, y0: 0.1, x1: 0.9, y1: 0.85 };
    const bild = szene(STOFF, buch);
    for (let y = 0; y < 800; y++) for (let x = 0; x < 600; x++) {
      const bx = x / 600, by = y / 800;
      if (bx < buch.x0 || bx >= buch.x1 || by < buch.y0 || by >= buch.y1) continue;
      const haus = bx < 0.3 && by >= 0.25 && by < 0.65;
      const bruestung = by >= 0.55 && by < 0.75;
      const schrift = by >= 0.62 && by < 0.7 && bx >= 0.2 && bx < 0.85 && x % 40 < 24;
      const f: Farbe | null = schrift ? [25, 25, 25] : haus ? [150, 145, 140] : bruestung ? [205, 140, 128] : null;
      if (f) bild.daten.set([...f, 255], (y * 600 + x) * 4);
    }
    const v = seitenFinden(bild);
    expect(v).not.toBeNull();
    expect(v![0].x).toBeLessThan(0.11);
    expect(v![1].x).toBeGreaterThan(0.89);
    expect(v![2].y).toBeGreaterThan(0.84);
  });

  it("Einband mit hellem Bild in der Mitte: nimmt den Einband, nicht das Bild", () => {
    const TUCH: Farbe = [90, 86, 84], ROT: Farbe = [150, 35, 40];
    const bild = { x0: 0.32, y0: 0.35, x1: 0.68, y1: 0.7 };
    const szeneMit = szene(TUCH, null);
    for (let y = 0; y < 800; y++) for (let x = 0; x < 600; x++) {
      const f = drin(bild, x, y, 600, 800) ? PAPIER : drin({ x0: 0.2, y0: 0.15, x1: 0.8, y1: 0.85 }, x, y, 600, 800) ? ROT : null;
      if (f) szeneMit.daten.set([...f, 255], (y * 600 + x) * 4);
    }
    const gemeldet: unknown[] = [];
    const v = seitenFinden(szeneMit, { erweitert: (vorher) => gemeldet.push(vorher) });
    expect(v![0].x).toBeLessThan(0.22);
    expect(v![0].y).toBeLessThan(0.17);
    expect(v![2].x).toBeGreaterThan(0.78);
    expect(v![2].y).toBeGreaterThan(0.83);
    expect(gemeldet).toHaveLength(1);
  });

  it("findet das Buch auf einem weissen Tisch, auch im Lichtverlauf", () => {
    const erwartet = [{ x: 0.1, y: 0.2 }, { x: 0.9, y: 0.2 }, { x: 0.9, y: 0.8 }, { x: 0.1, y: 0.8 }] as const;
    const b = szene(TISCH, { x0: 0.1, y0: 0.2, x1: 0.9, y1: 0.8 });
    for (const licht of [0, 0.25]) {
      const daten = b.daten.map((v, i) => (i % 4 === 3 ? v : v * (1 - licht * (((i >> 2) % b.breite) / b.breite))));
      const v = seitenFinden({ ...b, daten }, { doppel: true });
      expect(v).not.toBeNull();
      expect(abstandVierecke(v!, [...erwartet] as never)).toBeLessThan(0.05);
      expect(v![0].x).toBeLessThanOrEqual(0.1);
      expect(v![2].y).toBeGreaterThanOrEqual(0.8);
    }
  });

  it("füllt eine Seite das ganze Bild, bleibt es dabei: Der Rahmen um den Text schnitte die Seitenzahl weg", () => {
    const b = szene(PAPIER, { x0: 0.15, y0: 0.12, x1: 0.85, y1: 0.8 });
    for (let y = 736; y < 748; y++) for (let x = 290; x < 312; x++) if (x % 9 < 6) b.daten.set([40, 40, 40], (y * b.breite + x) * 4);
    expect(seitenFinden(b)).toBeNull();
  });

  it("meldet nichts, wenn gar kein Buch im Bild ist", () => {
    expect(seitenFinden(szene(KARTON, null))).toBeNull();
  });
});
