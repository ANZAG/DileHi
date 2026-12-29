/** Ein Rechteck, das einen Platz bekommen soll; `x` und `y` setzt die Anordnung. */
export interface Stellflaeche {
  id: string;
  w: number;
  h: number;
  x: number;
  y: number;
}

/**
 * Anordnung eines Lagers, für das es keinen Standardaufbau gibt: das größte
 * Zelt vorne, alle anderen ringsum.
 *
 * Bewusst keine Suche über alle Anordnungen: Die kostet schon bei 20 Zelten
 * Millionen Rechenschritte, und die Aufstellung läuft synchron im Render bei
 * jeder Änderung.
 */
export interface LayoutProfile {
  /** Verhältnis Breite zu Höhe des angestrebten Platzes. */
  aspect: number;
  /** Feste Breite des Platzes in Metern; geht vor `aspect`. */
  fieldWidth?: number;
  /** Stellt auch das größte Zelt an den linken Rand; das spart auf einer engen Wiese Platz. */
  amRand?: boolean;
}

interface Rect { x: number; y: number; w: number; h: number }

const overlaps = (a: Rect, b: Rect, eps = 0.001) =>
  a.x < b.x + b.w - eps && a.x + a.w > b.x + eps &&
  a.y < b.y + b.h - eps && a.y + a.h > b.y + eps;

const uniqueSorted = (values: number[]) => {
  const out: number[] = [];
  for (const v of [...values].sort((a, b) => a - b)) {
    if (out.length === 0 || Math.abs(out[out.length - 1] - v) > 0.001) out.push(v);
  }
  return out;
};

/** Verteilt die Zelte auf dem Platz; verändert dabei die x/y-Werte der übergebenen Objekte. */
export function layoutCamp(items: Stellflaeche[], profile: LayoutProfile): void {
  if (items.length === 0) return;

  // Zelte stehen nie lückenlos; der Zuschlag bildet die Wege dazwischen ab.
  const totalArea = items.reduce((sum, t) => sum + t.w * t.h, 0) * 1.25;
  const widest = Math.max(...items.map((t) => t.w));
  const fieldWidth = Math.max(profile.fieldWidth ?? Math.sqrt(totalArea * profile.aspect), widest);

  // Große Zelte zuerst: Sie finden später schlechter einen Platz.
  const [erstes, ...uebrige] = [...items].sort((a, b) => b.w * b.h - a.w * a.h);
  erstes.x = profile.amRand ? 0 : (fieldWidth - erstes.w) / 2;
  erstes.y = 0;
  const placed: Rect[] = [erstes];
  const anchor = profile.amRand
    ? { x: fieldWidth / 2, y: 0 }
    : { x: fieldWidth / 2, y: erstes.h / 2 };

  for (const item of uebrige) {
    // Mögliche Ecken: Kanten aller bereits gesetzten Zelte plus der Rand.
    const xs = uniqueSorted([0, ...placed.flatMap((r) => [r.x, r.x + r.w])]);
    const ys = uniqueSorted([0, ...placed.flatMap((r) => [r.y, r.y + r.h])]);

    let best: { x: number; y: number; score: number } | null = null;

    for (const x of xs) {
      // Über den angestrebten Rand hinaus nur, wenn es nicht anders geht.
      const overhang = Math.max(0, x + item.w - fieldWidth);
      for (const y of ys) {
        const cx = x + item.w / 2;
        const cy = y + item.h / 2;
        const distance = Math.hypot(cx - anchor.x, cy - anchor.y);
        // Überhang wiegt schwer, damit der Platz nicht ausfranst.
        const score = distance + overhang * 10;

        // Der Vergleich mit allen Zelten ist das Teure: nur für Stellen, die besser wären.
        if (best && score >= best.score - 0.001) continue;
        const candidate: Rect = { x, y, w: item.w, h: item.h };
        if (!placed.some((r) => overlaps(candidate, r))) best = { x, y, score };
      }
    }

    // Unterhalb von allem ist immer frei; diese Ecke steht in der Kandidatenliste.
    item.x = best!.x;
    item.y = best!.y;
    placed.push(item);
  }
}
