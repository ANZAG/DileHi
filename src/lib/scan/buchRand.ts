import type { Punkt, Viereck } from "./geometrie";

/** So weit (Anteil des Bildes) muss ein Rand mindestens weiter aussen liegen, damit er zählt. */
const MINDESTENS = 0.02;

/** So viel von dem Streifen dazwischen muss zum Buch gehören; eine Hand am Rand füllt höchstens ein Drittel. */
const GEFUELLT = 0.5;

/** Schritte, in denen der Streifen zwischen zwei Rändern abgetastet wird. */
const STUFEN = 24;

/** Wo schneidet die Gerade durch a und b die durch c und d? */
function schnittpunkt(a: Punkt, b: Punkt, c: Punkt, d: Punkt): Punkt | null {
  const nenner = (a.x - b.x) * (c.y - d.y) - (a.y - b.y) * (c.x - d.x);
  if (Math.abs(nenner) < 1e-9) return null;
  const ab = a.x * b.y - a.y * b.x, cd = c.x * d.y - c.y * d.x;
  return { x: (ab * (c.x - d.x) - (a.x - b.x) * cd) / nenner, y: (ab * (c.y - d.y) - (a.y - b.y) * cd) / nenner };
}

/**
 * Zieht die Ränder eines gefundenen Buches nach aussen, wo noch mehr Buch liegt.
 *
 * Eine farbige Abbildung am Seitenrand ist weder Papier noch hebt sie sich
 * immer von der Unterlage ab; der Rahmen sitzt dann mitten im Buch. Jeder der
 * vier Ränder wird für sich geprüft: Er rückt nur hinaus, wenn der Streifen
 * bis zum weiteren Rahmen gefüllt ist.
 *
 * @param eng     Der bisherige Rahmen, in Anteilen des Bildes.
 * @param weit    Ein Rahmen um alles, was nicht Unterlage ist – samt Hand und Ärmel.
 * @param istDing Liegt an dieser Stelle etwas anderes als die Unterlage?
 * @returns `eng` selbst, wenn kein Rand weiter aussen liegt.
 */
export function raenderErweitern(eng: Viereck, weit: Viereck, istDing: (x: number, y: number) => boolean): Viereck {
  const mitte = { x: eng.reduce((s, p) => s + p.x, 0) / 4, y: eng.reduce((s, p) => s + p.y, 0) / 4 };
  const zwischen = (a: Punkt, b: Punkt, t: number): Punkt => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
  let bewegt = false;
  const seiten = eng.map((a, i) => {
    const b = eng[(i + 1) % 4], wa = weit[i], wb = weit[(i + 1) % 4];
    const m = zwischen(a, b, 0.5), wm = zwischen(wa, wb, 0.5);
    const laenge = Math.hypot(b.x - a.x, b.y - a.y) || 1;
    const nachAussen = { x: (b.y - a.y) / laenge, y: -(b.x - a.x) / laenge };
    if ((m.x - mitte.x) * nachAussen.x + (m.y - mitte.y) * nachAussen.y < 0) { nachAussen.x *= -1; nachAussen.y *= -1; }
    if ((wm.x - m.x) * nachAussen.x + (wm.y - m.y) * nachAussen.y < MINDESTENS) return { a, b };
    let drin = 0;
    for (let k = 0; k < STUFEN; k++) for (let j = 0; j < STUFEN; j++) {
      const t = (k + 0.5) / STUFEN;
      const p = zwischen(zwischen(a, b, t), zwischen(wa, wb, t), (j + 0.5) / STUFEN);
      if (istDing(p.x, p.y)) drin++;
    }
    if (drin < STUFEN * STUFEN * GEFUELLT) return { a, b };
    bewegt = true;
    return { a: wa, b: wb };
  });
  if (!bewegt) return eng;
  const grenze = (v: number) => Math.max(0, Math.min(1, v));
  const ecken = seiten.map((s, i) => {
    const davor = seiten[(i + 3) % 4];
    const p = schnittpunkt(davor.a, davor.b, s.a, s.b) ?? eng[i];
    return { x: grenze(p.x), y: grenze(p.y) };
  });
  return [ecken[0], ecken[1], ecken[2], ecken[3]];
}
