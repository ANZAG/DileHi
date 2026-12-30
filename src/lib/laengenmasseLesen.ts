import { parse as yamlLesen } from "yaml";
import { EINHEITEN, type Einheit, type Laengenmass, type Rechner } from "@/lib/laengenmasse";
import type { Stufe } from "@/lib/bibliothek";

const text = (wert: unknown) => (wert == null ? "" : String(wert).trim());
const laenge = (wert: unknown) => (typeof wert === "number" && wert > 0 ? wert : null);

/**
 * Liest einen Block „```laengenrechner“.
 *
 * @returns Der Rechner mit allen brauchbaren Maßen, oder `null`, wenn keines
 *   übrig bleibt; dazu, was an dem Block nicht stimmt.
 */
export function rechnerLesen(block: string): { rechner: Rechner | null; meldungen: string[] } {
  let daten: Record<string, unknown>;
  try {
    const gelesen = yamlLesen(block) as unknown;
    if (!gelesen || typeof gelesen !== "object" || Array.isArray(gelesen)) throw new Error("kein Feld „masse“");
    daten = gelesen as Record<string, unknown>;
  } catch (e) {
    return { rechner: null, meldungen: [`nicht lesbar: ${(e as Error).message.split("\n")[0]}`] };
  }

  const meldungen: string[] = [];
  const masse: Laengenmass[] = [];
  const zeilen = Array.isArray(daten.masse) ? (daten.masse as (Record<string, unknown> | null)[]) : [];
  for (const [i, z] of zeilen.entries()) {
    const ort = text(z?.ort);
    const name = ort || `Maß ${i + 1}`;
    const fuss = laenge(z?.fuss);
    const elle = laenge(z?.elle);
    const stufe = text(z?.stufe);
    const karten = Array.isArray(z?.karten) ? z.karten.map(text).filter(Boolean) : [];
    if (z?.elle != null && !elle) meldungen.push(`${name}: elle ist keine Länge in Zentimetern.`);
    if (!karten.length) meldungen.push(`${name}: ohne Karte.`);
    const fehlt = [
      !ort && "ort", !fuss && "fuss (Zahl in Zentimetern)", !["Q", "F", "A"].includes(stufe) && "stufe (Q, F oder A)",
      !text(z?.zeit) && "zeit", !text(z?.quelle) && "quelle",
    ].filter(Boolean);
    if (masse.some((m) => m.ort === ort)) fehlt.push("ein eigener Name; der Ort kommt zweimal vor");
    if (fehlt.length) {
      meldungen.push(`${name} erscheint nicht, es fehlt: ${fehlt.join(", ")}.`);
      continue;
    }
    masse.push({
      ort, fuss: fuss!, elle: elle ?? undefined, stufe: stufe as Stufe, karten,
      gebiet: text(z?.gebiet) || undefined, zeit: text(z?.zeit), quelle: text(z?.quelle),
    });
  }
  if (!masse.length) return { rechner: null, meldungen: [...meldungen, "kein brauchbares Maß unter „masse“."] };

  const auswahl = text(daten.auswahl);
  if (auswahl && !masse.some((m) => m.ort === auswahl)) meldungen.push(`auswahl: „${auswahl}“ steht nicht unter „masse“.`);
  const einheit = text(daten.einheit);
  if (einheit && !(einheit in EINHEITEN)) meldungen.push(`einheit: „${einheit}“ gibt es nicht.`);
  return {
    rechner: {
      masse,
      auswahl: masse.find((m) => m.ort === auswahl)?.ort ?? masse[0].ort,
      menge: laenge(daten.menge) ?? 1,
      einheit: einheit in EINHEITEN ? (einheit as Einheit) : "fuss",
      vorbehalt: text(daten.vorbehalt) || undefined,
    },
    meldungen,
  };
}
