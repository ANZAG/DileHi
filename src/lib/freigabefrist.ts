import { alsDatum, alsIso, heuteIso, plusMonate } from "@/lib/datum";

/** Wie lange ein Freigabelink gelten kann. */
export const FRISTEN = {
  "1-woche": "1 Woche",
  "4-wochen": "4 Wochen",
  "3-monate": "3 Monate",
  "datum": "Bis zu einem Datum",
  "unbegrenzt": "Unbegrenzt",
} as const;

export type Frist = keyof typeof FRISTEN;

function plusTage(iso: string, tage: number): string {
  const tag = alsDatum(iso);
  tag.setDate(tag.getDate() + tage);
  return alsIso(tag);
}

/** Der letzte Tag, an dem ein heute erstellter Link gilt; `null` ohne feste Frist. */
export function ablaufTag(frist: Frist, heute = heuteIso()): string | null {
  switch (frist) {
    case "1-woche": return plusTage(heute, 7);
    case "4-wochen": return plusTage(heute, 28);
    case "3-monate": return plusMonate(heute, 3);
    default: return null;
  }
}

/** Der Zeitpunkt, an dem ein Kalendertag hierzulande endet, für die Datenbank. */
export function endeDesTages(iso: string): string {
  const tag = alsDatum(iso);
  tag.setHours(23, 59, 59, 0);
  return tag.toISOString();
}

export const istAbgelaufen = (zeitpunkt: string, jetzt = Date.now()): boolean => new Date(zeitpunkt).getTime() <= jetzt;
