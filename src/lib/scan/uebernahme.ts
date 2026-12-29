import { istTiff, nachName } from "./ordner";
import type { Aufnahme } from "./speicher";

/**
 * „Bilder übernehmen“ für ein ganzes Buch: Welche Bilder kommen dazu, wie
 * weit ist es, was ging schief. Den Ablauf steuert die Seite „Scannen“.
 */

/** So viele Bilder dürfen nacheinander scheitern; dann liegt es nicht am einzelnen Bild. */
export const MAX_FEHLER_IN_FOLGE = 3;

export interface Uebernahme {
  zustand: "laeuft" | "prueft" | "angehalten" | "fertig";
  gesamt: number;
  erledigt: number;
  /** Bilder der Auswahl, die schon im Buch waren. */
  schonDa: number;
  /** Namen der Bilder, die sich nicht verarbeiten liessen. */
  misslungen: string[];
  /** Kennungen der entstandenen Aufnahmen. */
  aufnahmen: string[];
  /** Beginn in Millisekunden, für die Restzeit. */
  beginn: number;
}

/**
 * Woran ein schon übernommenes Bild wiederzuerkennen ist. Ohne Änderungszeit:
 * Das iPhone setzt sie bei jeder Auswahl neu.
 */
export const dateiKennung = (d: Pick<File, "name" | "size">) => `${d.name}|${d.size}`;

/**
 * Die Bilder einer Auswahl in der Reihenfolge ihrer Namen, ohne die schon
 * übernommenen: Wer nach einer Unterbrechung noch einmal alles auswählt,
 * macht beim Rest weiter.
 */
export function bilderAuswaehlen<T extends Pick<File, "name" | "size" | "type">>(
  dateien: T[], aufnahmen: Pick<Aufnahme, "dateien">[],
): { neu: T[]; schonDa: number } {
  const bekannt = new Set(aufnahmen.flatMap((a) => a.dateien ?? []));
  const bilder = dateien.filter((d) => d.type.startsWith("image/") || istTiff(d.name)).sort((a, b) => nachName(a.name, b.name));
  const neu = bilder.filter((d) => !bekannt.has(dateiKennung(d)));
  return { neu, schonDa: bilder.length - neu.length };
}

/** „IMG_0123.jpeg“ gehört als 123 zur Reihe „IMG_“; ein Name ohne Nummer am Ende gehört zu keiner. */
function reihe(kennung: string): { name: string; nummer: number } | null {
  const [, name, nummer] = kennung.split("|")[0].match(/^(.*?)(\d+)(?:\.\w+)?$/) ?? [];
  return nummer ? { name: name.toLowerCase(), nummer: Number(nummer) } : null;
}

/**
 * Eine Aufnahme anfügen – vor das erste Bild derselben Nummernreihe, das eine
 * höhere Nummer hat. So stimmt die Reihenfolge auch, wenn ein Buch in
 * mehreren Portionen kommt und die hinteren Seiten zuerst dran waren.
 */
export function einreihen(aufnahmen: Aufnahme[], neu: Aufnahme): Aufnahme[] {
  const eigene = neu.dateien ? reihe(neu.dateien[0]) : null;
  const stelle = eigene ? aufnahmen.findIndex((a) => {
    const andere = a.dateien ? reihe(a.dateien[0]) : null;
    return andere?.name === eigene.name && andere.nummer > eigene.nummer;
  }) : -1;
  return stelle < 0 ? [...aufnahmen, neu] : [...aufnahmen.slice(0, stelle), neu, ...aufnahmen.slice(stelle)];
}

let mitgebracht: File[] = [];

/** Bilder für die Seite „Scannen“ hinterlegen, die anderswo schon ausgewählt sind. */
export const bilderMitgeben = (dateien: File[]) => { mitgebracht = dateien; };

/** Die hinterlegten Bilder abholen; danach sind keine mehr da. */
export function mitgebrachteBilder(): File[] {
  const dateien = mitgebracht;
  mitgebracht = [];
  return dateien;
}

/** „noch etwa 5 Minuten“ – erst, wenn genug Bilder für eine Schätzung durch sind. */
export function restzeit(u: Pick<Uebernahme, "gesamt" | "erledigt" | "beginn">, jetzt: number): string | null {
  if (u.erledigt < 3) return null;
  const minuten = ((jetzt - u.beginn) / u.erledigt) * (u.gesamt - u.erledigt) / 60_000;
  if (minuten < 1) return "noch weniger als eine Minute";
  const rund = Math.round(minuten);
  return rund === 1 ? "noch etwa eine Minute" : `noch etwa ${rund} Minuten`;
}
