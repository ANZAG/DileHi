import daten from "./umrisse.json";

/** Ein Umriss zum Zeichnen. */
export interface Umriss {
  genau: Path2D;
  /** Vereinfacht für die Übersicht; dort sieht man die Feinheiten nicht, sie kosten nur Zeit. */
  grob: Path2D;
  /** Lange Linien in Stücken mit ihrem Rahmen, damit nur gezeichnet wird, was im Bild liegt. */
  stuecke?: { weg: Path2D; x0: number; y0: number; x1: number; y1: number }[];
}

/** Flüsse und Grenzen, die weit über den Bildausschnitt hinausreichen. */
const ZERLEGT = new Set(["g1815", "g1916", "p1916", "fluss", "flg", "flk"]);

/** Bis zu dieser Abweichung darf der grobe Umriss vom genauen abgehen, in Kartenpunkten. */
const ABWEICHUNG = 0.3;

interface Linie { punkte: number[]; geschlossen: boolean }

/**
 * Liest einen gespeicherten Umriss. Mit „~“ beginnen gepackte: erster Punkt,
 * danach Abstände, alles in Hundertsteln, „z“ schließt die Fläche. Die übrigen
 * sind SVG-Pfade nur aus M, L und Z.
 */
export function leseLinien(text: string): Linie[] {
  if (!text.startsWith("~")) {
    return text.split(/(?=M)/).map((teil) => ({
      punkte: (teil.match(/-?\d+(\.\d+)?/g) ?? []).map(Number),
      geschlossen: teil.includes("Z"),
    }));
  }
  return text.slice(1).split(";").filter(Boolean).map((teil) => {
    const zahlen = (teil.match(/-?\d+/g) ?? []).map(Number);
    for (let i = 2; i < zahlen.length; i++) zahlen[i] += zahlen[i - 2];
    return { punkte: zahlen.map((x) => x / 100), geschlossen: teil.includes("z") };
  });
}

/** Lässt Punkte weg, die weniger als `abweichung` neben der Linie ihrer Nachbarn liegen (Douglas-Peucker). */
export function vereinfache(p: number[], abweichung: number): number[] {
  const anzahl = p.length / 2;
  const bleibt = new Uint8Array(anzahl);
  bleibt[0] = bleibt[anzahl - 1] = 1;
  const offen = [[0, anzahl - 1]];
  while (offen.length) {
    const [a, b] = offen.pop()!;
    const x = p[2 * a], y = p[2 * a + 1];
    const dx = p[2 * b] - x, dy = p[2 * b + 1] - y;
    const laenge = Math.hypot(dx, dy);
    let weitester = abweichung, k = 0;
    for (let i = a + 1; i < b; i++) {
      const u = p[2 * i] - x, v = p[2 * i + 1] - y;
      const abstand = laenge ? Math.abs(u * dy - v * dx) / laenge : Math.hypot(u, v);
      if (abstand > weitester) { weitester = abstand; k = i; }
    }
    if (k) { bleibt[k] = 1; offen.push([a, k], [k, b]); }
  }
  return p.filter((_, i) => bleibt[i >> 1]);
}

function zeichneIn(weg: Path2D, p: number[], geschlossen: boolean) {
  for (let i = 0; i < p.length; i += 2) {
    if (i) weg.lineTo(p[i], p[i + 1]);
    else weg.moveTo(p[0], p[1]);
  }
  if (geschlossen) weg.closePath();
}

/** Alle Umrisse der Karte, fertig zum Zeichnen. */
export function ladeUmrisse(): Record<string, Umriss> {
  return Object.fromEntries(Object.entries(daten as Record<string, string>).map(([name, text]) => {
    const linien = leseLinien(text);
    const umriss: Umriss = { genau: new Path2D(), grob: new Path2D() };
    for (const { punkte, geschlossen } of linien) {
      zeichneIn(umriss.genau, punkte, geschlossen);
      zeichneIn(umriss.grob, vereinfache(punkte, ABWEICHUNG), geschlossen);
    }
    if (ZERLEGT.has(name)) {
      umriss.stuecke = linien.map(({ punkte, geschlossen }) => {
        const weg = new Path2D();
        zeichneIn(weg, punkte, geschlossen);
        const x = punkte.filter((_, i) => i % 2 === 0), y = punkte.filter((_, i) => i % 2);
        return { weg, x0: Math.min(...x), y0: Math.min(...y), x1: Math.max(...x), y1: Math.max(...y) };
      });
    }
    return [name, umriss];
  }));
}
