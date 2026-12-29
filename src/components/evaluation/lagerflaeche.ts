import { layoutCamp, type LayoutProfile } from "./campLayout";
import type { TentItem } from "./lagerzelte";

/**
 * Rechnen mit dem Lagerplatz: wo die Zelte stehen, wie weit sie auseinander
 * sind und wie viel Wiese das Lager braucht.
 *
 * Breite und Tiefe eines Zeltes enthalten immer die Abspannseile, aber nie den
 * Weg. Der Weg liegt zwischen zwei Zelten und gehört keinem von beiden; zählte
 * man ihn an jedem Zelt ringsum dazu, wäre er doppelt so breit wie eingestellt.
 */

/** Standort eines Zeltes: Mitte in Metern, Drehung im Uhrzeigersinn in Grad. */
export interface Zeltplatz {
  cx: number;
  cy: number;
  winkel: number;
}

/**
 * Standort, wie er am Formular gespeichert ist. Die Mitte bleibt richtig, wenn
 * sich Weg oder Seile ändern. Bestehende Pläne tragen die linke obere Ecke
 * samt Weg und statt des Winkels mitunter nur `rotated`.
 */
export interface GespeicherterPlatz {
  cx?: number;
  cy?: number;
  x?: number;
  y?: number;
  rotated?: boolean;
  angle?: number;
}

/** Größe der vorhandenen Wiese in Metern. */
export interface Wiese {
  breite: number;
  tiefe: number;
}

export interface Umriss {
  minX: number;
  minY: number;
  breite: number;
  tiefe: number;
  flaeche: number;
}

/** Wo ein Zelt des Vereins im Standardaufbau steht. */
export interface Standardplatz {
  zelt: TentItem;
  platz: Zeltplatz;
}

export interface Engstelle {
  a: TentItem;
  b: TentItem;
  /** Lücke in Metern; 0 heißt, die Zelte stehen ineinander. */
  abstand: number;
}

type Punkt = { x: number; y: number };

/** Unter einem Zentimeter ist es Rundung, kein fehlender Weg. */
const TOLERANZ = 0.01;

/** Fläche eines Zeltes samt Seilen, ohne Weg. */
export const standflaeche = (z: Pick<TentItem, "shape" | "w" | "h">) =>
  z.shape === "circle" ? Math.PI * (z.w / 2) ** 2 : z.w * z.h;

/** Einen gespeicherten Standort lesen; `null`, wenn er nicht lesbar ist. */
export function lesePlatz(zelt: TentItem, platz: GespeicherterPlatz | undefined, weg: number): Zeltplatz | null {
  if (!platz) return null;
  const winkel = platz.angle ?? (platz.rotated ? 90 : 0);
  if (Number.isFinite(platz.cx) && Number.isFinite(platz.cy)) return { cx: platz.cx!, cy: platz.cy!, winkel };
  if (!Number.isFinite(platz.x) || !Number.isFinite(platz.y)) return null;
  return { cx: platz.x! + zelt.w / 2 + weg, cy: platz.y! + zelt.h / 2 + weg, winkel };
}

function ecken(z: TentItem, p: Zeltplatz): Punkt[] {
  const bogen = (p.winkel * Math.PI) / 180;
  const cos = Math.cos(bogen);
  const sin = Math.sin(bogen);
  return [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([sx, sy]) => {
    const dx = (sx * z.w) / 2;
    const dy = (sy * z.h) / 2;
    return { x: p.cx + dx * cos - dy * sin, y: p.cy + dx * sin + dy * cos };
  });
}

function punktZuStrecke(p: Punkt, a: Punkt, b: Punkt): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const laenge = dx * dx + dy * dy;
  const t = laenge ? Math.min(1, Math.max(0, ((p.x - a.x) * dx + (p.y - a.y) * dy) / laenge)) : 0;
  return Math.hypot(p.x - a.x - t * dx, p.y - a.y - t * dy);
}

const liegtDrin = (p: Punkt, form: Punkt[]) =>
  form.every((a, i) => {
    const b = form[(i + 1) % form.length];
    return (b.x - a.x) * (p.y - a.y) - (b.y - a.y) * (p.x - a.x) >= 0;
  });

const zuVieleck = (p: Punkt, form: Punkt[]) =>
  liegtDrin(p, form) ? 0 : Math.min(...form.map((a, i) => punktZuStrecke(p, a, form[(i + 1) % form.length])));

/** Ob sich zwei gewölbte Vielecke schneiden: Eine Trennlinie läge immer parallel zu einer Kante. */
function schneiden(a: Punkt[], b: Punkt[]): boolean {
  for (const form of [a, b]) {
    for (let i = 0; i < form.length; i++) {
      const p = form[i];
      const q = form[(i + 1) % form.length];
      const achse = { x: q.y - p.y, y: p.x - q.x };
      const auf = (punkte: Punkt[]) => punkte.map((e) => e.x * achse.x + e.y * achse.y);
      const wa = auf(a);
      const wb = auf(b);
      if (Math.max(...wa) <= Math.min(...wb) || Math.max(...wb) <= Math.min(...wa)) return false;
    }
  }
  return true;
}

/** Lücke zwischen zwei Zelten von Seil zu Seil; 0, wenn sie sich berühren oder überdecken. */
export function abstandZwischen(a: TentItem, pa: Zeltplatz, b: TentItem, pb: Zeltplatz): number {
  if (a.shape === "circle" && b.shape === "circle") {
    return Math.max(0, Math.hypot(pa.cx - pb.cx, pa.cy - pb.cy) - a.w / 2 - b.w / 2);
  }
  if (a.shape === "circle") return Math.max(0, zuVieleck({ x: pa.cx, y: pa.cy }, ecken(b, pb)) - a.w / 2);
  if (b.shape === "circle") return abstandZwischen(b, pb, a, pa);
  const ea = ecken(a, pa);
  const eb = ecken(b, pb);
  if (schneiden(ea, eb)) return 0;
  return Math.min(...ea.map((p) => zuVieleck(p, eb)), ...eb.map((p) => zuVieleck(p, ea)));
}

interface Kasten {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** Achsengerechtes Rechteck um ein gedrehtes Zelt. */
function kasten(z: TentItem, p: Zeltplatz): Kasten {
  if (z.shape === "circle") {
    return { x: p.cx - z.w / 2, y: p.cy - z.w / 2, w: z.w, h: z.w };
  }
  const e = ecken(z, p);
  const x = Math.min(...e.map((q) => q.x));
  const y = Math.min(...e.map((q) => q.y));
  return { x, y, w: Math.max(...e.map((q) => q.x)) - x, h: Math.max(...e.map((q) => q.y)) - y };
}

function umrissVon(k: Kasten[]): Umriss {
  if (k.length === 0) return { minX: 0, minY: 0, breite: 0, tiefe: 0, flaeche: 0 };
  const minX = Math.min(...k.map((r) => r.x));
  const minY = Math.min(...k.map((r) => r.y));
  const breite = Math.max(...k.map((r) => r.x + r.w)) - minX;
  const tiefe = Math.max(...k.map((r) => r.y + r.h)) - minY;
  return { minX, minY, breite, tiefe, flaeche: breite * tiefe };
}

/** Kleinstes Rechteck um alle Zelte, von Seil zu Seil: So viel Wiese braucht das Lager. */
export const umrissDesLagers = (zelte: TentItem[], plaetze: Record<string, Zeltplatz>): Umriss =>
  umrissVon(zelte.filter((z) => plaetze[z.id]).map((z) => kasten(z, plaetze[z.id])));

/**
 * Zeltpaare, zwischen denen der gewünschte Weg fehlt, engste zuerst. Was im
 * Standardaufbau enger steht, soll so stehen und fehlt nicht.
 */
export function findeEngstellen(
  zelte: TentItem[], plaetze: Record<string, Zeltplatz>, weg: number, standard: Standardplatz[] = [],
): Engstelle[] {
  const gewollt = Object.fromEntries(standard.map((s) => [s.zelt.id, s.platz]));
  const funde: Engstelle[] = [];
  zelte.forEach((a, i) => {
    for (const b of zelte.slice(i + 1)) {
      if (!plaetze[a.id] || !plaetze[b.id]) continue;
      const abstand = abstandZwischen(a, plaetze[a.id], b, plaetze[b.id]);
      const noetig = gewollt[a.id] && gewollt[b.id]
        ? Math.min(weg, abstandZwischen(a, gewollt[a.id], b, gewollt[b.id]))
        : weg;
      // Ohne Weg dürfen Zelte Seil an Seil stehen, aber nicht ineinander.
      if (noetig > 0 ? abstand < noetig - TOLERANZ : ueberdecken(a, plaetze[a.id], b, plaetze[b.id])) funde.push({ a, b, abstand });
    }
  });
  return funde.sort((x, y) => x.abstand - y.abstand);
}

/** Ob zwei Zelte ineinander stehen; bloßes Berühren zählt nicht. */
function ueberdecken(a: TentItem, pa: Zeltplatz, b: TentItem, pb: Zeltplatz): boolean {
  const kleiner = (z: TentItem): TentItem => ({ ...z, w: Math.max(0.01, z.w - TOLERANZ), h: Math.max(0.01, z.h - TOLERANZ) });
  return abstandZwischen(kleiner(a), pa, kleiner(b), pb) === 0;
}

/** Zelte, die ganz oder teilweise neben der Wiese stehen; deren linke obere Ecke liegt bei 0/0. */
export function stehenDrueber(zelte: TentItem[], plaetze: Record<string, Zeltplatz>, wiese: Wiese): TentItem[] {
  return zelte.filter((z) => {
    if (!plaetze[z.id]) return false;
    const k = kasten(z, plaetze[z.id]);
    return k.x < -TOLERANZ || k.y < -TOLERANZ || k.x + k.w > wiese.breite + TOLERANZ || k.y + k.h > wiese.tiefe + TOLERANZ;
  });
}

/** Seitenverhältnisse, die beim Anordnen durchprobiert werden – vom hohen bis zum breiten Platz. */
const VERHAELTNISSE = [0.6, 0.75, 0.9, 1.05, 1.2, 4 / 3, 1.5, 1.75, 2];

/** Wie viele Meter das Lager über die Wiese hinausragt, beide Richtungen zusammen. */
const ueberstand = (umriss: Umriss, wiese: Wiese) =>
  Math.max(0, umriss.breite - wiese.breite) + Math.max(0, umriss.tiefe - wiese.tiefe);

const verschiebe = (plaetze: Record<string, Zeltplatz>, dx: number, dy: number): Record<string, Zeltplatz> =>
  Object.fromEntries(Object.entries(plaetze).map(([id, p]) => [id, { ...p, cx: p.cx + dx, cy: p.cy + dy }]));

/** Rückt das Lager in die Mitte der Wiese; ohne Wiese beginnt es bei 0/0. */
function rueckeZurecht(zelte: TentItem[], plaetze: Record<string, Zeltplatz>, wiese?: Wiese): Record<string, Zeltplatz> {
  const umriss = umrissDesLagers(zelte, plaetze);
  return verschiebe(
    plaetze,
    (wiese ? Math.max(0, (wiese.breite - umriss.breite) / 2) : 0) - umriss.minX,
    (wiese ? Math.max(0, (wiese.tiefe - umriss.tiefe) / 2) : 0) - umriss.minY
  );
}

/**
 * Stellt die Zelte auf: die des Vereins so, wie der Standardaufbau es vorsieht,
 * alle weiteren in die Lücken und ringsum.
 *
 * Passt das nicht auf die Wiese, wird der ganze Aufbau gedreht; hilft auch das
 * nicht, geht Platz vor Ordnung.
 *
 * @param wiese Vorhandener Platz; das Lager steht mittig darin.
 * @returns Standorte nach Zelt-ID; ohne `wiese` beginnt das Lager bei 0/0.
 */
export function ordneLager(
  zelte: TentItem[], weg: number, wiese?: Wiese, standard: Standardplatz[] = [],
): Record<string, Zeltplatz> {
  if (zelte.length === 0) return {};
  const nachStandard = ordneNachStandard(zelte, weg, standard, wiese);
  if (nachStandard && (!wiese || ueberstand(umrissDesLagers(zelte, nachStandard), wiese) <= TOLERANZ)) return nachStandard;
  const frei = ordneFrei(zelte, weg, wiese);
  if (!nachStandard || !wiese) return frei;
  const engerAls = (a: Record<string, Zeltplatz>, b: Record<string, Zeltplatz>) =>
    ueberstand(umrissDesLagers(zelte, a), wiese) < ueberstand(umrissDesLagers(zelte, b), wiese) - TOLERANZ;
  return engerAls(frei, nachStandard) ? frei : nachStandard;
}

/** @returns `null`, wenn keines der Zelte im Standardaufbau vorkommt. */
function ordneNachStandard(
  zelte: TentItem[], weg: number, standard: Standardplatz[], wiese?: Wiese
): Record<string, Zeltplatz> | null {
  const dabei = zelte.filter((z) => standard.some((s) => s.zelt.id === z.id));
  if (dabei.length === 0) return null;
  const alle = standard.map((s) => s.zelt);
  const weitere = zelte.filter((z) => !dabei.includes(z)).sort((a, b) => b.w * b.h - a.w * a.h);

  let beste: { plaetze: Record<string, Zeltplatz>; zuViel: number } | null = null;
  for (const drehung of wiese ? [0, 90, 180, 270] : [0]) {
    // Auch die Plätze fehlender Zelte gehören zum Aufbau: Dort kommen andere hin.
    const aufbau = rueckeZurecht(alle, Object.fromEntries(standard.map((s) => [s.zelt.id, dreheUmNull(s.platz, drehung)])), wiese);
    const frei = alle.filter((z) => !zelte.some((x) => x.id === z.id)).map((z) => kasten(z, aufbau[z.id]));
    const plaetze = Object.fromEntries(dabei.map((z) => [z.id, aufbau[z.id]]));
    for (const z of weitere) {
      plaetze[z.id] = naechsteLuecke(z, zelte.filter((s) => plaetze[s.id]), plaetze, weg, wiese, frei);
    }
    const zuViel = wiese ? ueberstand(umrissDesLagers(zelte, plaetze), wiese) : 0;
    if (!beste || zuViel < beste.zuViel - TOLERANZ) beste = { plaetze, zuViel };
    if (zuViel <= TOLERANZ) break;
  }
  return rueckeZurecht(zelte, beste!.plaetze, wiese);
}

function dreheUmNull(p: Zeltplatz, grad: number): Zeltplatz {
  const bogen = (grad * Math.PI) / 180;
  return {
    cx: p.cx * Math.cos(bogen) - p.cy * Math.sin(bogen),
    cy: p.cx * Math.sin(bogen) + p.cy * Math.cos(bogen),
    winkel: (p.winkel + grad) % 360,
  };
}

/** Nimmt von mehreren Aufstellungen die, die am wenigsten Wiese braucht. */
function ordneFrei(zelte: TentItem[], weg: number, wiese?: Wiese): Record<string, Zeltplatz> {
  const profile: LayoutProfile[] = VERHAELTNISSE.map((aspect) => ({ aspect }));
  if (wiese) {
    const aufWiese = { aspect: 1, fieldWidth: wiese.breite + weg };
    profile.push(aufWiese, { ...aufWiese, amRand: true });
  }
  let beste: { plaetze: Record<string, Zeltplatz>; note: number } | null = null;

  for (const profil of profile) {
    // Je ein halber Weg ringsum: Zwischen zwei Nachbarn ergibt das genau einen.
    const kopien = zelte.map((z) => ({ ...z, w: z.w + weg, h: z.h + weg, x: 0, y: 0 }));
    layoutCamp(kopien, profil);
    const plaetze = Object.fromEntries(
      kopien.map((k) => [k.id, { cx: k.x + k.w / 2, cy: k.y + k.h / 2, winkel: 0 }])
    );
    const umriss = umrissDesLagers(zelte, plaetze);
    const lang = Math.max(umriss.breite, umriss.tiefe) / Math.max(0.1, Math.min(umriss.breite, umriss.tiefe));
    let note = umriss.flaeche * (1 + Math.max(0, lang - 2) * 0.2);
    if (wiese) note += ueberstand(umriss, wiese) * 10_000;
    if (profil.amRand) note *= 1.5;
    if (!beste || note < beste.note - TOLERANZ) beste = { plaetze, note };
  }
  return rueckeZurecht(zelte, beste!.plaetze, wiese);
}

/**
 * Standorte aller Zelte: gespeicherte bleiben, neue kommen in die nächste Lücke.
 *
 * Ohne eigene Suche landete ein später angemeldetes Zelt dort, wo die
 * automatische Aufstellung es sieht – und damit oft mitten in einem
 * verschobenen.
 */
export function stelleAuf(
  zelte: TentItem[],
  gespeichert: Record<string, GespeicherterPlatz> | null | undefined,
  weg: number,
  wiese?: Wiese,
  standard: Standardplatz[] = []
): Record<string, Zeltplatz> {
  const plaetze: Record<string, Zeltplatz> = {};
  const neu: TentItem[] = [];
  for (const z of zelte) {
    const platz = lesePlatz(z, gespeichert?.[z.id] ?? (z.alteId ? gespeichert?.[z.alteId] : undefined), weg);
    if (platz) plaetze[z.id] = platz;
    else neu.push(z);
  }
  if (neu.length === zelte.length) return ordneLager(zelte, weg, wiese, standard);

  for (const z of [...neu].sort((a, b) => b.w * b.h - a.w * a.h)) {
    plaetze[z.id] = naechsteLuecke(z, zelte.filter((s) => plaetze[s.id]), plaetze, weg, wiese);
  }
  return plaetze;
}

/**
 * Der freie Platz, der dem Lager am nächsten liegt.
 *
 * @param frei Plätze, die zum Lager zählen, obwohl dort niemand steht.
 */
function naechsteLuecke(
  z: TentItem, stehende: TentItem[], plaetze: Record<string, Zeltplatz>, weg: number, wiese?: Wiese, frei: Kasten[] = []
): Zeltplatz {
  const kaesten = stehende.map((s) => kasten(s, plaetze[s.id]));
  const u = umrissVon([...kaesten, ...frei]);
  const mitte = { x: u.minX + u.breite / 2, y: u.minY + u.tiefe / 2 };
  const xs = new Set([
    ...kaesten.flatMap((k) => [k.x, k.x + k.w + weg, k.x - weg - z.w]),
    ...frei.flatMap((k) => [k.x, k.x + (k.w - z.w) / 2, k.x + k.w - z.w]),
  ]);
  const ys = new Set([
    ...kaesten.flatMap((k) => [k.y, k.y + k.h + weg, k.y - weg - z.h]),
    ...frei.flatMap((k) => [k.y, k.y + (k.h - z.h) / 2, k.y + k.h - z.h]),
  ]);
  let beste: { platz: Zeltplatz; note: number } | null = null;
  const schlechter = (note: number) => beste !== null && note >= beste.note - 0.001;
  for (const x of xs) {
    const cx = x + z.w / 2;
    if (schlechter(Math.abs(cx - mitte.x))) continue;
    const inDerSpalte = kaesten.filter((k) => x < k.x + k.w + weg - TOLERANZ && x + z.w > k.x - weg + TOLERANZ);
    for (const y of ys) {
      const cy = y + z.h / 2;
      const mehr = Math.max(0, u.minX - x) + Math.max(0, x + z.w - u.minX - u.breite)
        + Math.max(0, u.minY - y) + Math.max(0, y + z.h - u.minY - u.tiefe);
      const draussen = wiese
        ? Math.max(0, -x) + Math.max(0, -y) + Math.max(0, x + z.w - wiese.breite) + Math.max(0, y + z.h - wiese.tiefe)
        : 0;
      const note = Math.hypot(cx - mitte.x, cy - mitte.y) + mehr * 3 + draussen * 100;
      // Der Vergleich mit den anderen Zelten kostet am meisten: nur für Stellen, die besser wären.
      if (schlechter(note)) continue;
      if (inDerSpalte.some((k) => y < k.y + k.h + weg - TOLERANZ && y + z.h > k.y - weg + TOLERANZ)) continue;
      beste = { platz: { cx, cy, winkel: 0 }, note };
    }
  }
  return beste?.platz ?? { cx: u.minX + z.w / 2, cy: u.minY + u.tiefe + weg + z.h / 2, winkel: 0 };
}

/** Antwort auf „Passt das Lager auf die Wiese?“, mit dem fehlenden Maß, wenn nicht. */
export function passtAuf(umriss: Umriss, wiese: Wiese): { passt: boolean; satz: string } {
  const meter = (n: number) => (Math.ceil(n * 10) / 10).toString().replace(".", ",");
  const groesse = `${meter(wiese.breite)} × ${meter(wiese.tiefe)} m`;
  const breite = umriss.breite - wiese.breite;
  const tiefe = umriss.tiefe - wiese.tiefe;
  const fehlt = [breite > TOLERANZ && `${meter(breite)} m in der Breite`, tiefe > TOLERANZ && `${meter(tiefe)} m in der Tiefe`].filter(Boolean);
  const verb = fehlt.length === 1 && String(fehlt[0]).startsWith("1 m") ? "fehlt" : "fehlen";
  return fehlt.length > 0
    ? { passt: false, satz: `Für ${groesse} ${verb} ${fehlt.join(" und ")}.` }
    : { passt: true, satz: `Das Lager passt auf ${groesse}.` };
}
