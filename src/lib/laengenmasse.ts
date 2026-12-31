import type { Stufe } from "@/lib/bibliothek";

/**
 * Alte Längenmaße umrechnen. Die Werte stehen im Text der Themenseite, in
 * einem Block „```laengenrechner“ – siehe docs/wissensbibliothek-standard.md,
 * Abschnitt 7. Der YAML-Leser liegt in laengenmasseLesen.ts, damit ihn nur
 * Seiten mit Rechner laden.
 */

/** Ein Fuß und, wenn bekannt, eine Elle von einem Ort. */
export interface Laengenmass {
  ort: string;
  /** Herrschaft oder Gebiet, zu dem der Ort gehörte. */
  gebiet?: string;
  /** Länge des Fußes in Zentimetern. */
  fuss: number;
  /** Länge der Elle in Zentimetern. */
  elle?: number;
  /** Wofür der Beleg gilt, z. B. „Holzmuster von 1807“. */
  zeit: string;
  stufe: Stufe;
  quelle: string;
  karten: string[];
}

export type Einheit = "fuss" | "elle" | "zoll" | "hand" | "finger" | "m" | "cm";

/** Inhalt eines Rechner-Blocks. */
export interface Rechner {
  masse: Laengenmass[];
  /** Ort, der am Anfang gewählt ist. */
  auswahl: string;
  menge: number;
  einheit: Einheit;
  /** Vorbehalt, der bei jedem Ergebnis steht, z. B. „für 1300 nur angenommen“. */
  vorbehalt?: string;
}

/** `jeFuss` fehlt bei Einheiten, die nicht vom Fuß abhängen. */
export const EINHEITEN: Record<Einheit, { label: string; einzahl: string; mehrzahl: string; jeFuss?: number }> = {
  fuss: { label: "Fuß (Schuh)", einzahl: "Fuß", mehrzahl: "Fuß", jeFuss: 1 },
  elle: { label: "Elle", einzahl: "Elle", mehrzahl: "Ellen" },
  zoll: { label: "Zoll (12 je Fuß)", einzahl: "Zoll", mehrzahl: "Zoll", jeFuss: 12 },
  hand: { label: "Handbreit (4 je Fuß)", einzahl: "Handbreit", mehrzahl: "Handbreit", jeFuss: 4 },
  finger: { label: "Finger (16 je Fuß)", einzahl: "Finger", mehrzahl: "Finger", jeFuss: 16 },
  m: { label: "Meter", einzahl: "m", mehrzahl: "m" },
  cm: { label: "Zentimeter", einzahl: "cm", mehrzahl: "cm" },
};

export const istMetrisch = (einheit: Einheit) => einheit === "m" || einheit === "cm";

/** Eine Länge in Zentimetern; `null`, wenn der Ort keine Elle hat. */
export function inZentimeter(menge: number, einheit: Einheit, mass: Laengenmass): number | null {
  if (einheit === "m") return menge * 100;
  if (einheit === "cm") return menge;
  if (einheit === "elle") return mass.elle ? menge * mass.elle : null;
  return (menge * mass.fuss) / EINHEITEN[einheit].jeFuss!;
}

/** „3,45 m“ ab einem Meter, darunter „28,75 cm“. */
export function laengeText(cm: number): string {
  const [wert, einheit] = cm >= 100 ? [cm / 100, "m"] : [cm, "cm"];
  return `${wert.toLocaleString("de-DE", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ${einheit}`;
}

export const zahlText = (n: number) => n.toLocaleString("de-DE", { maximumFractionDigits: 3 });

/** Eine Länge in Fuß und Zoll, auf den halben Zoll gerundet. */
export function fussText(cm: number, mass: Laengenmass): string {
  const zoll = Math.round((cm / mass.fuss) * 24) / 2;
  const fuss = Math.floor(zoll / 12);
  const rest = zoll - fuss * 12;
  return [fuss || !rest ? `${fuss} Fuß` : null, rest ? `${zahlText(rest)} Zoll` : null].filter(Boolean).join(" ");
}

/**
 * Liest eine Eingabe mit Komma oder Punkt.
 *
 * @returns `null`, wenn es keine Zahl zwischen 0 und 100 000 ist.
 */
export function mengeLesen(eingabe: string): number | null {
  const text = eingabe.trim().replace(",", ".");
  const n = /^\d*\.?\d+$|^\d+\.$/.test(text) ? Number(text) : NaN;
  return n > 0 && n <= 100_000 ? n : null;
}

const BLOCK = /^```laengenrechner[ \t]*\r?\n([\s\S]*?)^```[ \t]*$/gm;

export type Textteil = { art: "text" | "rechner"; inhalt: string };

/** Trennt die Rechner-Blöcke vom übrigen Text. */
export function rechnerAbtrennen(text: string): Textteil[] {
  const teile: Textteil[] = [];
  let ende = 0;
  const textBis = (bis: number) => {
    const inhalt = text.slice(ende, bis);
    if (inhalt.trim()) teile.push({ art: "text", inhalt });
  };
  for (const fund of text.matchAll(BLOCK)) {
    textBis(fund.index);
    teile.push({ art: "rechner", inhalt: fund[1] });
    ende = fund.index + fund[0].length;
  }
  textBis(text.length);
  return teile;
}
