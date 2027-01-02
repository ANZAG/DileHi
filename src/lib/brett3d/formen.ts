import { BoxGeometry, type BufferGeometry, CapsuleGeometry, CatmullRomCurve3, ConeGeometry, CylinderGeometry, ExtrudeGeometry, IcosahedronGeometry, LatheGeometry, Quaternion, Shape, SphereGeometry, TorusGeometry, TubeGeometry, Vector2, Vector3 } from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { Figurenart, Sache } from "@/lib/spiele/typen";

/** Ein Stück aus einem Stoff; ohne Farbe trägt es die Farbe seiner Seite, mit `nut` deren dunklere Rille. */
export interface Teil {
  form: BufferGeometry;
  farbe?: string;
  nut?: true;
}

type Punkt = [x: number, y: number, z: number];

// Alle Maße in Millimetern, unten steht auf 0, nach vorn zeigt +z.
const drehteil = (profil: [r: number, hoch: number][], mal = 1, seiten = 28) => new LatheGeometry(profil.map(([r, h]) => new Vector2(r * mal, h * mal)), seiten);
const kugel = (r: number, [x, y, z]: Punkt, [sx, sy, sz]: Punkt = [1, 1, 1]) => new SphereGeometry(r, 20, 14).scale(sx, sy, sz).translate(x, y, z);
const ring = (r: number, dick: number, hoch: number) => new TorusGeometry(r, dick, 8, 32).rotateX(Math.PI / 2).translate(0, hoch, 0);
const kasten = (b: number, h: number, t: number, [x, y, z]: Punkt, rund = 0.6) => new RoundedBoxGeometry(b, h, t, 3, rund).translate(x, y, z);
const eins = (...formen: BufferGeometry[]) => mergeGeometries(formen.map((f) => { const g = f.index ? f.toNonIndexed() : f; g.deleteAttribute("uv"); return g; }));

/** Ein runder Stab von einem Punkt zum anderen. */
function stab(von: Punkt, bis: Punkt, r: number, rEnde = r) {
  const [a, b] = [new Vector3(...von), new Vector3(...bis)];
  const weg = b.clone().sub(a);
  const mitte = a.add(b).multiplyScalar(0.5);
  return new CylinderGeometry(rEnde, r, weg.length(), 12).applyQuaternion(new Quaternion().setFromUnitVectors(new Vector3(0, 1, 0), weg.normalize())).translate(mitte.x, mitte.y, mitte.z);
}
const rohr = (punkte: Punkt[], r: number) => new TubeGeometry(new CatmullRomCurve3(punkte.map((p) => new Vector3(...p))), 40, r, 10);

/** Ein flacher Umriss von vorn, so dick wie angegeben. */
function platte(umriss: [number, number][], tief: number) {
  const form = new Shape(umriss.map(([x, y]) => new Vector2(x, y)));
  return new ExtrudeGeometry(form, { depth: tief, bevelThickness: 0.5, bevelSize: 0.5, bevelSegments: 2 }).translate(0, 0, -tief / 2);
}

/** Dicke eines runden Steins im Verhältnis zu seinem Halbmesser. */
const STEINDICKE = 0.5;
export const steinhoehe = (radius: number): number => radius * 2 * STEINDICKE * 0.72;

/** Ein flacher Stein mit zwei gedrehten Rillen. */
export function steinform(r: number): Teil[] {
  const h = steinhoehe(r);
  const rille = (a: number): [number, number][] => [[r * a + 0.5, h], [r * a, h - 0.45], [r * a - 0.5, h]];
  return [{ form: drehteil([[0, 0], [r - 0.6, 0], [r, 0.6], [r, h - 0.6], [r - 0.6, h], ...rille(0.76), ...rille(0.5), [0, h]], 1, 36) }];
}

/** Aus den Zentimetern der nachgedrehten Figuren in die Felder der Bretter. */
const FIGURMASS = 5;
type Profil = [number, number][];
const SOCKEL: Profil = [[0, 0], [1.3, 0], [1.37, 0.12]];
const koerper = (profil: Profil, ...dazu: BufferGeometry[]) => eins(drehteil([...SOCKEL, ...profil]), ...dazu).scale(FIGURMASS, FIGURMASS, FIGURMASS);
const rillen = (...welche: [r: number, hoch: number][]) => eins(...welche.map(([r, h]) => ring(r, 0.07, h))).scale(FIGURMASS, FIGURMASS, FIGURMASS);

const KOENIG: Teil[] = [{ form: koerper([[1.05, 5.2], [1, 6], [0.85, 6.5], [0.5, 6.9], [0.24, 7.05], [0.24, 7.15], [0, 7.15]], kugel(0.46, [0, 7.5, 0])) }, { form: rillen([1.25, 2.6], [1.17, 3.7], [1.13, 4.3]), nut: true }];
const KOENIGIN: Teil[] = [{ form: koerper([[1.06, 4], [1, 4.7], [0.84, 5.15], [0.5, 5.5], [0.2, 5.65], [0.2, 5.75], [0, 5.75]], kugel(0.38, [0, 6.08, 0])) }, { form: rillen([1.23, 2.3], [1.15, 3.2]), nut: true }];
const ALTER: Teil[] = [{ form: koerper([[1.02, 3.9], [0.92, 4.5], [0.6, 4.85], [0, 5]], kugel(0.58, [-0.68, 5.3, 0]), kugel(0.58, [0.68, 5.3, 0])) }, { form: rillen([1.25, 1.9]), nut: true }];
const RITTER: Teil[] = [{ form: koerper([[1.05, 4], [1, 4.8], [0.8, 5.5], [0.45, 5.9], [0, 6]], new CapsuleGeometry(0.55, 0.9, 6, 16).rotateX(Math.PI / 2 - 0.35).translate(0, 4.75, 1.05)) }, { form: rillen([1.25, 1.9]), nut: true }];
const VENDE: Teil[] = [{ form: eins(drehteil([[0, 0], [1, 0], [1.07, 0.1], [0.72, 2.6], [0.5, 3], [0, 3.1]]), kugel(0.74, [0, 3.72, 0])).scale(FIGURMASS, FIGURMASS, FIGURMASS) }];
const RUMPF: Profil = [[1.05, 3.2], [0.95, 3.6], [0, 3.7]];

/** Die Figuren um 1300 und die der großen Spiele; gleiche Gangart, gleiche Gestalt. */
const FIGUR: Record<Figurenart, () => Teil[]> = {
  "König": () => KOENIG, "Königin": () => KOENIGIN, Berater: () => KOENIGIN, Alter: () => ALTER, Elefant: () => ALTER, Ritter: () => RITTER, Pferd: () => RITTER, Vende: () => VENDE, Bauer: () => VENDE,
  Roch: () => [{ form: koerper([[1.1, 2.9], [0.98, 3.25], [0, 3.35]], platte([[-0.95, 2.9], [-1.5, 5.55], [-0.95, 5.95], [0, 4.25], [0.95, 5.95], [1.5, 5.55], [0.95, 2.9]], 1).scale(0.9, 1, 0.8)) }, { form: rillen([1.24, 1.5]), nut: true }],
  Turm: () => [{ form: koerper([[1, 0.9], [1, 4.3], [1.25, 4.5], [1.25, 5], [0, 5]], ...[0, 1, 2, 3].map((i) => kasten(0.62, 0.9, 0.62, [Math.cos((i * Math.PI) / 2) * 0.85, 5.3, Math.sin((i * Math.PI) / 2) * 0.85], 0.08))) }, { form: rillen([1.06, 1.4]), nut: true }],
  Kurier: () => [{ form: koerper([[1.05, 3], [1.08, 3.6], [0.8, 4.6], [0.3, 6.2], [0, 6.6]]) }, { form: rillen([1.24, 1.5], [1.12, 2.9]), nut: true }],
  Rat: () => [{ form: koerper([[1, 3.9], [0.75, 4.2], [0.75, 4.9], [1.3, 5], [1.3, 5.5], [0.9, 5.7], [0, 5.7]]) }, { form: rillen([1.22, 1.9]), nut: true }],
  Schleich: () => [{ form: koerper([[0.98, 3.6], [0.8, 4.2], [0, 4.5]], ...[-1, 0, 1].flatMap((s) => [stab([s * 0.3, 4, 0], [s * 1.15, s ? 5.5 : 6, 0], 0.42, 0.12), kugel(0.22, [s * 1.2, s ? 5.6 : 6.1, 0])])) }, { form: rillen([1.24, 1.6]), nut: true }],
  Anqa: () => [{ form: koerper(RUMPF, kugel(0.95, [0, 4.3, 0], [1, 1.1, 1.2]), stab([0, 4.6, 0.5], [0, 6.1, 0.9], 0.4, 0.28), kugel(0.48, [0, 6.2, 1]), new ConeGeometry(0.2, 0.8, 10).rotateX(Math.PI / 2).translate(0, 6.15, 1.7), ...[-1, 1].map((s) => platte([[0, 0], [s * 1.9, 1.9], [s * 1.5, 0.6], [s * 1.7, 0.4], [s * 1, -0.3], [s * 0.3, -0.8]], 0.1).scale(0.9, 0.9, 0.35).translate(s * 0.5, 4.5, -0.1))) }, { form: rillen([1.22, 1.5]), nut: true }],
  "Löwe": () => [{ form: koerper(RUMPF, kugel(0.85, [0, 4.1, -0.2], [1, 1, 1.4]), kugel(0.55, [0, 5.1, 1.15])) }, { form: eins(new TorusGeometry(0.72, 0.36, 10, 24).translate(0, 5.1, 0.75)).scale(FIGURMASS, FIGURMASS, FIGURMASS), farbe: "#b98339" }, { form: rillen([1.22, 1.5]), nut: true }],
  Nashorn: () => [{ form: koerper(RUMPF, kugel(0.95, [0, 4.2, -0.2], [1, 1, 1.35]), kugel(0.62, [0, 4.4, 1.2], [0.9, 0.9, 1.3])) }, { form: eins(new ConeGeometry(0.24, 1.5, 12).rotateX(0.35).translate(0, 5.4, 1.95)).scale(FIGURMASS, FIGURMASS, FIGURMASS), farbe: "#f1e6cb" }, { form: rillen([1.22, 1.5]), nut: true }],
  Giraffe: () => [{ form: koerper(RUMPF, kugel(0.8, [0, 4, -0.2], [1, 0.9, 1.3]), stab([0, 4.2, 0.4], [0, 7.2, 1], 0.42, 0.28), kugel(0.42, [0, 7.4, 1.25], [0.8, 0.8, 1.4]), stab([-0.18, 7.6, 1], [-0.22, 8.1, 0.95], 0.07), stab([0.18, 7.6, 1], [0.22, 8.1, 0.95], 0.07)) }, { form: rillen([1.22, 1.5]), nut: true }],
  Krokodil: () => [{ form: koerper(RUMPF, kugel(0.72, [0, 4.05, -0.3], [1, 0.7, 2.2]), kasten(0.85, 0.3, 1.7, [0, 4.45, 1.6], 0.12), kasten(0.8, 0.25, 1.5, [0, 3.95, 1.5], 0.1), ...[-1.2, -0.6, 0, 0.5].map((z) => new ConeGeometry(0.16, 0.4, 6).translate(0, 4.65, z))) }, { form: rillen([1.22, 1.5]), nut: true }],
};

const HAUT = "#f0cda6";
const HAAR = "#6b4a2f";
const HOLZ = "#b98b57";
const BEIN = "#f1e6cb";
const DUNKEL = "#3a2516";

/** Ein Mensch im knielangen Rock, wie aus Holz gedrechselt. */
const leib = (): Teil[] => [
  { form: eins(drehteil([[0, 4], [5, 4], [5.2, 4.6], [3.1, 11.5], [3.3, 16], [2.4, 17.6], [0, 18]]), stab([-3, 16.2, 0], [-5.6, 9.6, 1.4], 1.3, 1), stab([3, 16.2, 0], [5.6, 9.6, 1.4], 1.3, 1)) },
  { form: eins(stab([-1.9, 0.6, 0], [-1.9, 5, 0], 1.3), stab([1.9, 0.6, 0], [1.9, 5, 0], 1.3), new SphereGeometry(3.7, 20, 12, 0, Math.PI * 2, 0, Math.PI * 0.56).rotateX(-0.42).translate(0, 21.2, -0.2)), farbe: HAAR },
  { form: eins(kugel(3.4, [0, 20.8, 0]), kugel(1, [-5.7, 9, 1.6]), kugel(1, [5.7, 9, 1.6])), farbe: HAUT },
];
const mal = (teile: Teil[], n: number): Teil[] => teile.map((t) => ({ ...t, form: t.form.clone().scale(n, n, n) }));

const vogel = (leibfarbe: string, schwanz?: string): Teil[] => [
  { form: eins(kugel(4.6, [0, 7, 0], [1.25, 1, 0.9]), stab([3.4, 8, 0], [5.4, 12.6, 0], 2.3, 1.4), kugel(1.9, [5.6, 13, 0])), farbe: leibfarbe },
  { form: eins(kugel(1, [5, 15, 0]), kugel(0.9, [6, 14.8, 0]), kugel(0.8, [6.6, 11.4, 0])), farbe: "#c4473a" },
  { form: eins(new ConeGeometry(0.8, 2.4, 8).rotateZ(-Math.PI / 2).translate(8.2, 13, 0), stab([-0.8, 0, 1.2], [-0.4, 4, 1], 0.5), stab([0.8, 0, -1.2], [0.4, 4, -1], 0.5)), farbe: "#d9a13a" },
  { form: eins(...[-0.5, 0, 0.5].map((w) => stab([-4.4, 7.6, 0], [-8.6, 12 + w * 4, w * 4], 1.5, 0.5))), farbe: schwanz ?? leibfarbe },
];
const tier = (farbe: string, hoch: number, lang: number, ...dazu: Teil[]): Teil[] => [
  { form: eins(kugel(3.2, [0, hoch, 0], [lang / 3.2, 1, 0.85]), ...[-1, 1].flatMap((x) => [-1, 1].map((z) => stab([x * lang * 0.66, 0, z * 1.6], [x * lang * 0.6, hoch, z * 1.5], 0.8, 1.1))), stab([lang * 0.7, hoch + 1, 0], [lang * 1.05, hoch + 5.6, 0], 1.9, 1.3), kugel(2, [lang * 1.15, hoch + 6.2, 0], [1.4, 1, 0.9])), farbe },
  ...dazu,
];
const halm = (lang: number): Teil[] => [{ form: eins(stab([0, 0.7, lang / 2], [0, 0.7, -lang / 2], 0.7), ...[-1, 0, 1].map((s) => stab([0, 0.7, -lang / 2], [s * 2, 1.2, -lang / 2 - 5.4], 0.5, 0.2))), farbe: "#d1a63f" }];

/** Was auf einer Wiese oder einem Tisch steht. */
const SACHE: Record<Sache, () => Teil[]> = {
  Mensch: leib,
  Kind: () => mal(leib(), 0.74),
  Blinder: () => [...leib(), { form: ring(3.6, 0.8, 21), farbe: "#ffffff" }],
  Reiter: () => [...leib(), { form: eins(stab([1, 1, -4], [1, 14, 7], 0.7), kugel(2.1, [1, 15, 8.6], [0.8, 0.9, 1.6]), stab([0.3, 16, 7.4], [0.1, 18.4, 7], 0.5, 0.2), stab([1.7, 16, 7.4], [1.9, 18.4, 7], 0.5, 0.2)), farbe: HOLZ }, { form: eins(new SphereGeometry(5, 20, 8, 0, Math.PI * 2, 0, 0.9).scale(1, 0.5, 1.2).rotateZ(1.45).translate(-5.2, 12, 1)), farbe: "#ffc124" }],
  Kugel: () => [{ form: kugel(5.6, [0, 5.6, 0]) }, { form: ring(5.6, 0.25, 5.6), nut: true }],
  Ziel: () => [{ form: kugel(4, [0, 4, 0]), farbe: "#c4473a" }],
  Kegel: () => [{ form: drehteil([[0, 0], [1.5, 0], [1.72, 0.25], [1.95, 1.9], [1.75, 3.5], [1.05, 5], [0.82, 5.5], [1.12, 6.2], [1.05, 6.8], [0.6, 7.25], [0, 7.4]], 2.5), farbe: "#b9854e" }],
  Ball: () => [{ form: kugel(5, [0, 5, 0]), farbe: "#b9824f" }, { form: eins(ring(5, 0.22, 5), new TorusGeometry(5, 0.22, 8, 32).translate(0, 5, 0)), farbe: "#6a4020" }],
  Feldstein: () => [{ form: new IcosahedronGeometry(5.4, 1).scale(1.15, 0.62, 0.95).translate(0, 3, 0), farbe: "#a9a49a" }],
  "Münze": () => [{ form: new CylinderGeometry(3.9, 3.9, 0.9, 28).translate(0, 0.45, 0), farbe: "#cfcfc8" }, { form: eins(new BoxGeometry(4.6, 0.3, 0.7).translate(0, 0.95, 0), new BoxGeometry(0.7, 0.3, 4.6).translate(0, 0.95, 0), ring(3.3, 0.22, 0.9)), farbe: "#8d8d86" }],
  Ei: () => [{ form: new SphereGeometry(5, 24, 18).scale(1, 1, 1.3).translate(0, 5, 0) }],
  Hahn: () => [{ form: eins(stab([0, 0, 0], [0, 18, 0], 1), new CylinderGeometry(4, 4.6, 1.2, 20).translate(0, 0.6, 0)), farbe: HOLZ }, ...vogel("#a65a2e", "#3c4a3a").map((t) => ({ ...t, form: t.form.translate(0, 15, 0) }))],
  Huhn: () => vogel("#f2e3c6"),
  Hirsch: () => tier("#a9713f", 9, 6, { form: eins(...[-1, 1].flatMap((z) => [stab([6.4, 16.6, z], [4.6, 23, z * 4], 0.5, 0.3), stab([5.6, 20, z * 2.4], [8.4, 22.6, z * 4], 0.4, 0.2)])), farbe: BEIN }),
  Hase: () => [{ form: eins(kugel(3.6, [-1, 4, 0], [1.35, 1, 0.9]), kugel(2.3, [4, 7.4, 0], [1.1, 1, 0.9]), kugel(1.2, [-5.8, 4.6, 0]), kugel(0.9, [3, 12, 1], [0.8, 3, 0.6]), kugel(0.9, [3, 12, -1], [0.8, 3, 0.6]), kugel(1, [3, 1, 1.6], [1.6, 1, 1]), kugel(1, [3, 1, -1.6], [1.6, 1, 1])), farbe: "#b49a78" }],
  Fisch: () => [{ form: eins(kugel(3.4, [0, 2.6, 0], [2.2, 0.75, 1]), new ConeGeometry(3.6, 5, 4).rotateZ(-Math.PI / 2).scale(1, 0.35, 1).translate(8.6, 2.6, 0)), farbe: "#8fa9b0" }, { form: new TorusGeometry(2, 0.45, 8, 20).translate(-9, 2.6, 0), farbe: HOLZ }],
  Halm: () => halm(23),
  Langhalm: () => halm(43),
  Ringlein: () => [{ form: ring(5.6, 1.1, 1.1), farbe: "#d9a13a" }],
  "Knöchel": () => [{ form: eins(kugel(2.4, [-3.6, 2.2, 0], [1, 0.9, 1.4]), kugel(2.6, [3.6, 2.3, 0], [1, 0.9, 1.3]), new CapsuleGeometry(1.9, 6, 6, 14).rotateZ(Math.PI / 2).translate(0, 2.2, 0)), farbe: BEIN }],
  Kreisel: () => [{ form: drehteil([[0, 0], [0.18, 0.1], [0.35, 0.5], [1.5, 2.6], [2, 3.6], [2.05, 4.3], [1.95, 4.7], [1.7, 5], [0, 5]], 3.2), farbe: HOLZ }, { form: eins(ring(5.5, 0.28, 9.57), ring(6.4, 0.28, 11.4)), farbe: "#c4473a" }],
  Bohne: () => [{ form: kugel(2.3, [0, 1.7, 0], [1.6, 0.75, 1]), farbe: "#8a5a34" }],
  Schnurritter: () => [{ form: eins(drehteil([[0, 0], [5, 0], [5.2, 0.5], [3.3, 11], [3.3, 14.6], [0, 15]]), stab([-3, 13.4, 0], [-5.6, 8.6, 1], 1.1), stab([3, 13.4, 0], [6.4, 12.4, 1], 1.1)) }, { form: eins(drehteil([[0, 15], [3, 15], [3.1, 21.4], [2.9, 21.8], [0, 21.8]]), stab([6.4, 12.4, 1], [15, 20, 1], 0.6, 0.3)), farbe: "#b9bdbd" }, { form: new BoxGeometry(4.4, 0.7, 0.8).translate(0, 19.2, 2.7), farbe: DUNKEL }],
  Faust: () => [{ form: eins(kasten(14, 9, 10, [0, 6, -1], 3.4), ...[-5.1, -1.7, 1.7, 5.1].map((x) => new CapsuleGeometry(1.9, 4.6, 6, 12).rotateX(0.2).translate(x, 6, 4)), new CapsuleGeometry(1.8, 6, 6, 12).rotateZ(1.25).translate(-1, 3.2, 6.4), stab([0, 6, -5], [0, 6, -14], 4.4, 4)), farbe: HAUT }],
  Korb: () => [{ form: eins(drehteil([[0, 0], [6, 0], [8, 8.4], [7.4, 8.4], [5.6, 1], [0, 1]]), new TorusGeometry(7.6, 0.5, 8, 28, Math.PI).translate(0, 8.2, 0)), farbe: HOLZ }, { form: eins(ring(6.7, 0.35, 2.8), ring(7.3, 0.35, 5.6)), farbe: "#7d5a34" }],
  Kranz: () => [{ form: ring(6.4, 1.6, 1.6), farbe: "#6f8a4a" }, { form: eins(...[0, 2.1, 4.2].map((w) => kugel(1.5, [Math.cos(w) * 6.4, 2.9, Math.sin(w) * 6.4]))), farbe: "#c4473a" }, { form: eins(...[1, 3.1, 5.2].map((w) => kugel(1.4, [Math.cos(w) * 6.4, 2.9, Math.sin(w) * 6.4]))), farbe: "#ffc124" }],
  Horn: () => [{ form: eins(rohr([[-11, 2, -5], [-9, 2, 1], [-3, 2, 4.4], [5, 2, 5]], 1.5), new ConeGeometry(3, 9, 20, 1, true).rotateZ(Math.PI / 2).translate(6, 2.6, 5)), farbe: "#e8dcc0" }],
  Fiedel: () => [{ form: eins(new CylinderGeometry(6, 6, 2.6, 30).scale(0.82, 1, 1.3).translate(0, 1.4, 2), stab([0, 2.6, -4], [0, 2.6, -17], 1)), farbe: HOLZ }, { form: eins(stab([-13, 3.6, 3], [12, 3.6, -3], 0.5), new CylinderGeometry(1, 1, 0.3, 16).translate(0, 2.8, 2)), farbe: DUNKEL }],
};

const gebaut = new Map<string, Teil[]>();
const einmal = (name: string, baue: () => Teil[]) => {
  const teile = gebaut.get(name) ?? baue();
  gebaut.set(name, teile);
  return teile;
};

export const figurform = (art: Figurenart): Teil[] => einmal(art, FIGUR[art]);
export const sachform = (sache: Sache): Teil[] => einmal(`sache ${sache}`, SACHE[sache]);
export const rundform = (radius: number): Teil[] => einmal(`rund ${radius}`, () => steinform(radius));

/** Was flach liegt, dreht sich auf der Stelle; alles andere kippt um. */
export const LIEGT: readonly Sache[] = ["Halm", "Langhalm", "Fisch", "Knöchel", "Horn", "Fiedel", "Münze", "Bohne", "Ringlein", "Faust", "Feldstein", "Ei", "Kranz"];

/** Wo die Augen eines Würfels sitzen. */
const AUGEN: Record<number, [number, number][]> = {
  1: [[0, 0]], 2: [[-1, 1], [1, -1]], 3: [[-1, 1], [0, 0], [1, -1]], 4: [[-1, 1], [1, 1], [-1, -1], [1, -1]], 5: [[-1, 1], [1, 1], [0, 0], [-1, -1], [1, -1]],
  6: [[-1, 1], [-1, 0], [-1, -1], [1, 1], [1, 0], [1, -1]], 7: [[-1, 1], [-1, 0], [-1, -1], [0, 0], [1, 1], [1, 0], [1, -1]], 8: [[-1, 1], [-1, 0], [-1, -1], [0, 1], [0, -1], [1, 1], [1, 0], [1, -1]],
};

/**
 * Ein Würfel, der oben die geworfene Zahl zeigt; der Mittelpunkt liegt auf 0.
 * Gegenüber liegt, was zur Sieben fehlt. Würfel mit sieben oder acht Flächen
 * sehen hier genauso aus, nur die obere Seite hat mehr Augen.
 */
export function wuerfelform(oben: number, kante: number): Teil[] {
  return einmal(`wuerfel ${oben} ${kante}`, () => {
    const gegen = oben > 6 ? 1 : 7 - oben;
    const [a, b] = [1, 2, 3].filter((z) => z !== oben && z !== gegen && 7 - z !== oben);
    const halb = kante / 2;
    const seiten: [zahl: number, dreh: (g: BufferGeometry) => BufferGeometry][] = [
      [oben, (g) => g], [gegen, (g) => g.rotateX(Math.PI)], [a, (g) => g.rotateX(Math.PI / 2)], [7 - a, (g) => g.rotateX(-Math.PI / 2)], [b, (g) => g.rotateZ(-Math.PI / 2)], [7 - b, (g) => g.rotateZ(Math.PI / 2)],
    ];
    const augen = seiten.flatMap(([zahl, dreh]) => AUGEN[zahl].map(([x, z]) => dreh(new CylinderGeometry(kante * 0.085, kante * 0.085, kante * 0.02, 16).translate(x * kante * 0.27, halb, z * kante * 0.27))));
    return [{ form: new RoundedBoxGeometry(kante, kante, kante, 3, kante * 0.09), farbe: BEIN }, { form: eins(...augen), farbe: DUNKEL }];
  });
}
