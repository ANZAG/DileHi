import { TENT_TYPES } from "@/lib/formularfelder";
import { zahlAus } from "@/lib/geld";
import { merker } from "@/lib/merker";
import type { GespeicherterPlatz, Wiese } from "./lagerflaeche";
import type { EigenesZelt } from "./lagerzelte";

/** Ein Lagerplan ohne Veranstaltung. Er liegt nur auf dem Gerät, auf dem er entsteht. */
export interface FreierPlan {
  titel: string;
  zelte: EigenesZelt[];
  /** Kennungen der Vereinszelte, die mitkommen. */
  club_tents: string[];
  spacing_m: number;
  wiese: Wiese | null;
  tent_positions: Record<string, GespeicherterPlatz> | null;
  /** Das Bild vom Platz, siehe `ablageAufDemGeraet`. */
  map_image_path: string | null;
  /** Bildpunkte je Meter. */
  map_scale: number | null;
}

export const LEERER_PLAN: FreierPlan = {
  titel: "", zelte: [], club_tents: [], spacing_m: 1, wiese: null, tent_positions: null, map_image_path: null, map_scale: null,
};

const SCHLUESSEL = "zeltplaner";

export const liesPlan = (): FreierPlan => ({ ...LEERER_PLAN, ...merker.liesJson<Partial<FreierPlan>>(SCHLUESSEL) });

/** Ob schon etwas im Plan steht, das jemand vermissen würde. */
export const hatInhalt = (plan: FreierPlan) =>
  !!(plan.titel || plan.zelte.length > 0 || plan.club_tents.length > 0 || plan.wiese || plan.map_image_path);

/** Merkt sich den Plan; ein leerer wird vergessen. */
export const merkePlan = (plan: FreierPlan) =>
  merker.setze(SCHLUESSEL, hatInhalt(plan) ? JSON.stringify(plan) : null);

/** Eine Zeltart zur Auswahl; Form und übliche Seillänge füllen das Formular vor. */
export interface Zeltart {
  value: string;
  label: string;
  shape: "circle" | "rect";
  guyRope: number;
}

/** Die Zeltarten des Vereins und zwei allgemeine für alles, was nicht historisch ist. */
export const ZELTARTEN: Zeltart[] = [
  ...TENT_TYPES,
  { value: "eckig", label: "Anderes Zelt, eckig", shape: "rect", guyRope: 0.5 },
  { value: "rund", label: "Anderes Zelt, rund", shape: "circle", guyRope: 0.5 },
];

/** Das Formular für ein Zelt, wie es getippt wird. */
export interface Zelteingabe {
  art: string;
  name: string;
  /** Durchmesser oder Länge. */
  laenge: string;
  breite: string;
  seile: string;
}

const alsText = (n: number) => String(n).replace(".", ",");

/** Übernimmt Form und Seillänge der gewählten Zeltart; Name und Maße bleiben stehen. */
export const mitArt = (eingabe: Zelteingabe, value: string): Zelteingabe => {
  const art = ZELTARTEN.find((a) => a.value === value) ?? ZELTARTEN[0];
  return { ...eingabe, art: art.value, seile: alsText(art.guyRope) };
};

export const NEUES_ZELT: Zelteingabe = mitArt({ art: "", name: "", laenge: "", breite: "", seile: "" }, ZELTARTEN[0].value);

/** Ein eingetragenes Zelt zurück ins Formular, zum Ändern. */
export const eingabeAus = (zelt: EigenesZelt): Zelteingabe => {
  const art = ZELTARTEN.find((a) => a.value === zelt.art) ?? ZELTARTEN.find((a) => a.value === (zelt.shape === "circle" ? "rund" : "eckig"))!;
  return {
    art: art.value, name: zelt.name, laenge: alsText(Number(zelt.diameter ?? zelt.length)), breite: zelt.width ? alsText(Number(zelt.width)) : "",
    seile: alsText(zelt.guyRope),
  };
};

/** Setzt das Zelt anstelle dessen mit derselben Kennung ein, sonst ans Ende. */
export const mitZelt = (zelte: EigenesZelt[], zelt: EigenesZelt) =>
  zelte.some((z) => z.id === zelt.id) ? zelte.map((z) => (z.id === zelt.id ? zelt : z)) : [...zelte, zelt];

export const ohneZelt = (zelte: EigenesZelt[], id: string) => zelte.filter((z) => z.id !== id);

const meter = (text: string) => {
  const n = zahlAus(text);
  return Number.isFinite(n) && n > 0 ? n : 0;
};

/**
 * Macht aus der Eingabe ein Zelt.
 *
 * @param nummer Zählt namenlose Zelte durch, damit der Plan sie unterscheidet.
 * @returns `null`, solange ein Maß fehlt.
 */
export function zeltAus(eingabe: Zelteingabe, id: string, nummer: number): EigenesZelt | null {
  const art = ZELTARTEN.find((a) => a.value === eingabe.art);
  const laenge = meter(eingabe.laenge);
  const breite = meter(eingabe.breite);
  if (!art || !laenge || (art.shape === "rect" && !breite)) return null;
  return {
    id,
    name: eingabe.name.trim() || `${art.label.replace("Anderes Zelt, ", "Zelt ")} ${nummer}`,
    art: art.value,
    shape: art.shape,
    guyRope: meter(eingabe.seile),
    ...(art.shape === "circle" ? { diameter: laenge } : { length: laenge, width: breite }),
  };
}
