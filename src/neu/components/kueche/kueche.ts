import { parseISO } from "date-fns";
import type { AllergyNote, CateringDay } from "@/neu/components/evaluation/EvalCatering";

export interface Zutat {
  id: string;
  name: string;
  menge?: number;
  einheit?: string;
  /** Menge je Person und Tag; steht statt `menge` an Dingen, die jeden Tag gebraucht werden. */
  jeTag?: number;
}

export interface Mahlzeit {
  id: string;
  /** yyyy-MM-dd */
  tag: string;
  /** „Frühstück“, „Snack“, „Abend“ oder ein eigener Name. */
  art: string;
  gericht?: string;
  /** Abweichende Zahl der Portionen; ohne Angabe gelten die Anmeldungen des Tages. */
  portionen?: number;
  /** Kennung des Mitglieds, das kocht. */
  koch?: string;
  /** Für wie viele Personen die Mengen der Zutaten gedacht sind. */
  rezeptFuer?: number;
  zutaten?: Zutat[];
  /** Wie es gekocht wird. */
  zubereitung?: string;
  entfaellt?: boolean;
}

export interface Einkaufsstand {
  /** Selbst eingetragene Posten, die zu keinem Gericht gehören. */
  eigene?: Zutat[];
  /** Posten → gekaufte Menge; 1, wenn keine Menge dabeisteht. */
  da?: Record<string, number>;
  /** Posten → Kennung des Mitglieds, das ihn besorgt. */
  wer?: Record<string, string>;
}

/** Die üblichen Mahlzeiten in der Reihenfolge des Tages. */
export const REIHE = ["Frühstück", "Snack", "Abend"];

/**
 * Alle Mahlzeiten der Veranstaltung nach Tagen. Vorgeschlagen werden nur die,
 * die zwischen Beginn und Ende liegen; gespeicherte ersetzen den Vorschlag.
 */
export function mahlzeiten(tage: CateringDay[], gespeichert: Mahlzeit[] = [], beginn?: string, ende?: string | null): Mahlzeit[] {
  const von = beginn ? parseISO(beginn).getHours() : 0;
  const bis = ende ? parseISO(ende).getHours() : 24;
  return tages(tage).flatMap((tag, i, alle) => {
    const vorgabe = REIHE
      .filter((art) => i > 0 || art === "Abend" || von < (art === "Snack" ? 13 : 9))
      .filter((art) => i < alle.length - 1 || art === "Frühstück" || bis === 0 || bis > (art === "Snack" ? 12 : 18))
      .map((art): Mahlzeit => ({ id: `${tag}-${art}`, tag, art }));
    const hier = gespeichert.filter((m) => m.tag === tag);
    return [...vorgabe.map((v) => hier.find((m) => m.id === v.id) ?? v), ...hier.filter((m) => !vorgabe.some((v) => v.id === m.id))]
      .filter((m) => !m.entfaellt);
  });
}

const tages = (tage: CateringDay[]) => tage.map((t) => t.day);

const BRUECHE: Record<string, number> = { "½": 0.5, "¼": 0.25, "¾": 0.75 };

/** Liest „500 g Linsen“, „1,5 l Milch“ oder „Salz“; Kilo und Liter werden zu Gramm und Milliliter, damit sich Mengen addieren lassen. */
export function leseZutat(text: string): Omit<Zutat, "id"> | null {
  const roh = text.trim().replace(/[½¼¾]/g, (b) => String(BRUECHE[b]));
  if (!roh) return null;
  const t = roh.match(/^(\d+(?:[.,]\d+)?)\s*(?:(kg|g|l|ml|EL|TL|Bund|Dosen?|Gläser|Glas|Packungen|Packung|Zehen?|Flaschen?|Laibe?|Säcke|Sack|Kisten?|Stück)\.?\s+)?(.+)$/i);
  if (!t) return { name: roh };
  const zahl = Number(t[1].replace(",", "."));
  const einheit = t[2]?.toLowerCase();
  if (einheit === "kg" || einheit === "l") return { name: t[3], menge: zahl * 1000, einheit: einheit === "kg" ? "g" : "ml" };
  return { name: t[3], menge: zahl, einheit: einheit === "g" || einheit === "ml" ? einheit : t[2] };
}

export function mengeAlsText({ menge, einheit }: Pick<Zutat, "menge" | "einheit">): string {
  if (menge === undefined) return "";
  const gross = (einheit === "g" || einheit === "ml") && menge >= 1000;
  const zahl = (gross ? menge / 1000 : menge).toLocaleString("de-DE", { maximumFractionDigits: 1 });
  return [zahl, gross ? (einheit === "g" ? "kg" : "l") : einheit].filter(Boolean).join("\u00a0");
}

/**
 * Was bei jedem Lager auf die Liste gehört. Die Mengen je Person und Tag sind
 * aus den Einkaufslisten früherer Lager des Vereins gemittelt.
 */
export const GRUNDEINKAUF: Omit<Zutat, "id">[] = [
  { name: "Wasser", jeTag: 1500, einheit: "ml" }, { name: "Saft", jeTag: 400, einheit: "ml" }, { name: "Kaffee", menge: 1, einheit: "Packung" },
  { name: "Brot", jeTag: 0.1, einheit: "Laibe" }, { name: "Käse", jeTag: 40, einheit: "g" }, { name: "Wurst", jeTag: 40, einheit: "g" },
  { name: "Obst", jeTag: 90, einheit: "g" }, { name: "Haferflocken", jeTag: 40, einheit: "g" }, { name: "Hafermilch", jeTag: 150, einheit: "ml" },
  { name: "Honig", menge: 1, einheit: "Glas" }, { name: "Salz" }, { name: "Grillanzünder", menge: 1, einheit: "Packung" }, { name: "Feuerholz" },
  { name: "Müllbeutel", menge: 1, einheit: "Packung" }, { name: "Kernseife", menge: 1 },
];

/** Gerichte, für die niemand einkaufen muss. */
export const ohneEinkauf = (gericht = "") => /reste|außerhalb|bestell/i.test(gericht);

/** Rundet auf, was sich im Laden so kaufen und in der Küche so abwiegen lässt. */
function runde(menge: number, einheit?: string): number {
  const schritt = einheit !== "g" && einheit !== "ml" ? 1 : menge >= 1000 ? 100 : menge >= 100 ? 50 : 10;
  return Math.ceil(Math.round((menge / schritt) * 100) / 100) * schritt;
}

/** Menge einer Zutat für die Portionen, die wirklich gekocht werden. */
export const hochgerechnet = (z: Zutat, rezeptFuer: number, portionen: number) =>
  z.menge === undefined ? undefined : (z.menge / Math.max(1, rezeptFuer)) * portionen;

export const portionenVon = (m: Mahlzeit, tage: CateringDay[]) => m.portionen ?? tage.find((t) => t.day === m.tag)?.total ?? 0;

const GAENGE: [string, RegExp][] = [
  ["Gemüse und Obst", /zwiebel|möhre|karotte|lauch|sellerie|(?<!holz)kohl(?!e)|rübe|knoblauch|petersil|kräuter|apfel|äpfel|birne|beere|traube|feige|dattel|granat|kartoffel|salat|gurke|tomate|pilz|obst|gemüse|pastinak|kürbis/i],
  ["Brot", /brot|brötchen|semmel|fladen/i],
  ["Milch, Käse und Eier", /milch|käse|butter|sahne|quark|joghurt|schmand|eier|\bei\b/i],
  ["Fleisch und Fisch", /fleisch|wurst|speck|schinken|huhn|hähnchen|rind|schwein|lamm|fisch|hering/i],
  ["Vorrat", /mehl|linse|erbse|bohne|hirse|hafer|grieß|graupe|dinkel|reis|nudel|salz|pfeffer|gewürz|honig|zucker|öl\b|essig|schmalz|brühe|nuss|nüsse|mandel|rosine/i],
  ["Getränke", /wasser|(?<!zitronen)saft|bier|(?<!sch)wein(?!essig)|\bmost|\bmet\b|tee\b|kaffee|limo/i],
];

/** Regal im Laden. Getränke zuerst, sonst stünde der Apfelsaft beim Obst. */
const gangVon = (name: string) =>
  [...GAENGE].sort((a, b) => Number(b[0] === "Getränke") - Number(a[0] === "Getränke")).find(([, r]) => r.test(name))?.[0] ?? "Sonstiges";

export interface Posten extends Zutat {
  gang: string;
  /** Gerichte, für die er gebraucht wird. */
  fuer: string[];
  gekauft: boolean;
  /** Fehlt noch, obwohl schon etwas gekauft ist, weil mehr Leute kommen. */
  rest?: number;
  wer?: string;
  eigen?: boolean;
}

/** Zählt die Zutaten aller Mahlzeiten zusammen, nach Regalen im Laden geordnet. */
export function einkaufsliste(alle: Mahlzeit[], tage: CateringDay[], stand: Einkaufsstand = {}): Posten[] {
  const summen = new Map<string, Zutat & { fuer: string[]; eigen?: boolean }>();
  const dazu = (z: Zutat, menge: number | undefined, fuer?: string) => {
    const id = `${z.name.toLowerCase()}|${z.einheit ?? ""}`;
    const da = summen.get(id) ?? { id, name: z.name, einheit: z.einheit, fuer: [] };
    if (menge !== undefined) da.menge = (da.menge ?? 0) + menge;
    if (fuer && !da.fuer.includes(fuer)) da.fuer.push(fuer);
    if (!fuer) da.eigen = true;
    summen.set(id, da);
  };
  for (const m of alle) for (const z of m.zutaten ?? []) dazu(z, hochgerechnet(z, m.rezeptFuer ?? 10, portionenVon(m, tage)), m.gericht || m.art);
  const personentage = tage.reduce((s, t) => s + t.total, 0);
  for (const z of stand.eigene ?? []) dazu(z, z.jeTag ? z.jeTag * personentage : z.menge);

  const platz = (gang: string) => { const i = GAENGE.findIndex(([g]) => g === gang); return i < 0 ? GAENGE.length : i; };
  return [...summen.values()].map((s): Posten => {
    const menge = s.menge === undefined ? undefined : runde(s.menge, s.einheit);
    const da = stand.da?.[s.id];
    return {
      ...s, menge, gang: gangVon(s.name),
      gekauft: da !== undefined && (menge === undefined || da >= menge),
      rest: da !== undefined && menge !== undefined && da < menge ? menge - da : undefined,
      wer: stand.wer?.[s.id] || undefined,
    };
  }).sort((a, b) => platz(a.gang) - platz(b.gang) || a.name.localeCompare(b.name, "de"));
}

const STECKT_IN: [RegExp, RegExp][] = [
  [/lakt|milch/i, /(?<!hafer|mandel|soja|reis|kokos)milch|käse|butter|sahne|quark|joghurt|schmand/i],
  [/glut|weizen|zöliak/i, /mehl|brot|brötchen|nudel|graupe|dinkel|weizen|grieß|gerste|hafer|roggen/i],
  [/n(uss|üss)/i, /n(uss|üss)|mandel/i],
  [/ei\b|eier/i, /\bei\b|eier/i],
  [/fisch/i, /fisch|hering/i],
  [/soja/i, /soja|tofu/i],
];

/**
 * Zutaten, die zu einer genannten Allergie passen könnten. Der Abgleich läuft
 * über Wörter und findet nicht alles; er erinnert nur ans Nachsehen.
 */
export function allergieHinweise(zutaten: Zutat[], allergien: AllergyNote[]): { name: string; allergie: string; zutat: string }[] {
  return allergien.flatMap((a) => zutaten
    .filter((z) => STECKT_IN.some(([wer, was]) => wer.test(a.text) && was.test(z.name))
      || a.text.split(/[\s,;]+/).some((wort) => wort.length > 3 && z.name.toLowerCase().includes(wort.toLowerCase().slice(0, 6))))
    .map((z) => ({ name: a.name, allergie: a.text, zutat: z.name })));
}

/** Gerichte, die schon einmal mit Zutaten eingetragen wurden, das jüngste je Name. */
export function kochbuch(alle: Mahlzeit[]): Mahlzeit[] {
  const buch = new Map<string, Mahlzeit>();
  for (const m of alle) if (m.gericht && m.zutaten?.length) buch.set(m.gericht.toLowerCase(), m);
  return [...buch.values()];
}
