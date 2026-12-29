import { LEERER_PLAN, type FreierPlan } from "./freierPlan";
import type { GespeicherterPlatz } from "./lagerflaeche";
import type { EigenesZelt } from "./lagerzelte";

/**
 * Ein freier Zeltplan als Datei, zum Aufheben und Weitergeben. Das Bild vom
 * Platz steckt mit darin, damit eine einzige Datei genügt.
 */
interface Plandatei {
  art: typeof ART;
  plan: Omit<FreierPlan, "map_image_path">;
  /** Das Bild vom Platz als `data:`-Adresse. */
  bild: string | null;
}

const ART = "zeltplan";
const UNLESBAR = "In dieser Datei steckt kein Zeltplan.";

const alsDataUrl = (bild: Blob) =>
  new Promise<string>((ok, fehler) => {
    const leser = new FileReader();
    leser.onload = () => ok(String(leser.result));
    leser.onerror = () => fehler(leser.error);
    leser.readAsDataURL(bild);
  });

function ausDataUrl(adresse: unknown): File | null {
  const [, typ, inhalt] = /^data:(image\/[a-z0-9.+-]+);base64,([A-Za-z0-9+/=]+)$/.exec(String(adresse ?? "")) ?? [];
  if (!inhalt) return null;
  return new File([Uint8Array.from(atob(inhalt), (z) => z.charCodeAt(0))], "platz", { type: typ });
}

/** Packt Plan und Bild in eine Datei. */
export async function alsPlandatei({ map_image_path: _, ...plan }: FreierPlan, bild: Blob | null): Promise<Blob> {
  const datei: Plandatei = { art: ART, plan, bild: bild && (await alsDataUrl(bild)) };
  return new Blob([JSON.stringify(datei)], { type: "application/json" });
}

const alsObjekt = (wert: unknown): Record<string, unknown> =>
  wert && typeof wert === "object" && !Array.isArray(wert) ? (wert as Record<string, unknown>) : {};
const alsZahl = (wert: unknown) => (typeof wert === "number" && Number.isFinite(wert) ? wert : undefined);
const alsLaenge = (wert: unknown) => {
  const n = alsZahl(wert);
  return n !== undefined && n > 0 ? n : undefined;
};

function zeltAus(wert: unknown): EigenesZelt[] {
  const { id, name, art, shape, guyRope, diameter, length, width } = alsObjekt(wert);
  if (typeof id !== "string" || typeof name !== "string") return [];
  return [{
    id, name,
    art: typeof art === "string" ? art : undefined,
    shape: shape === "circle" ? "circle" : "rect",
    guyRope: alsLaenge(guyRope) ?? 0,
    diameter: alsLaenge(diameter), length: alsLaenge(length), width: alsLaenge(width),
  }];
}

function standorteAus(wert: unknown): Record<string, GespeicherterPlatz> | null {
  const standorte = Object.entries(alsObjekt(wert)).flatMap(([id, platz]) => {
    const p = alsObjekt(platz);
    const [cx, cy] = [alsZahl(p.cx), alsZahl(p.cy)];
    return cx === undefined || cy === undefined ? [] : [[id, { cx, cy, angle: alsZahl(p.angle) ?? 0 }] as const];
  });
  return standorte.length > 0 ? Object.fromEntries(standorte) : null;
}

/**
 * Liest einen Plan aus einer Datei. Sie kann von irgendwem kommen; übernommen
 * wird deshalb nur, was ein Plan braucht und was die erwartete Form hat.
 *
 * @returns Der Plan ohne Bild und das Bild, das noch abzulegen ist.
 * @throws Wenn in der Datei kein Zeltplan steckt.
 */
export function ausPlandatei(text: string): { plan: FreierPlan; bild: File | null } {
  let datei: Record<string, unknown>;
  try {
    datei = alsObjekt(JSON.parse(text));
  } catch {
    throw new Error(UNLESBAR);
  }
  if (datei.art !== ART) throw new Error(UNLESBAR);
  const plan = alsObjekt(datei.plan);
  const wiese = alsObjekt(plan.wiese);
  const [breite, tiefe] = [alsLaenge(wiese.breite), alsLaenge(wiese.tiefe)];
  const bild = ausDataUrl(datei.bild);
  return {
    plan: {
      ...LEERER_PLAN,
      titel: typeof plan.titel === "string" ? plan.titel : "",
      zelte: Array.isArray(plan.zelte) ? plan.zelte.flatMap(zeltAus) : [],
      club_tents: Array.isArray(plan.club_tents) ? plan.club_tents.filter((id) => typeof id === "string") : [],
      spacing_m: Math.max(0, alsZahl(plan.spacing_m) ?? LEERER_PLAN.spacing_m),
      wiese: breite && tiefe ? { breite, tiefe } : null,
      tent_positions: standorteAus(plan.tent_positions),
      map_scale: bild ? alsLaenge(plan.map_scale) ?? null : null,
    },
    bild,
  };
}
