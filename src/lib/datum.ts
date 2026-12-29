/**
 * Kalendertage ohne Uhrzeit.
 *
 * `new Date("2026-09-15")` ist Mitternacht in UTC, und je nach Rechnung rutscht
 * der Tag. Deshalb werden Daten hier immer in Ortszeit gebaut.
 */

const TAG = 24 * 60 * 60 * 1000;

/**
 * Der Kalendertag als Mitternacht in Ortszeit.
 *
 * Ein Zeitpunkt aus der Datenbank steht in UTC; kurz nach Mitternacht ist das
 * dort noch der Vortag. Deshalb zählt bei ihm der Tag hierzulande.
 */
export function alsDatum(iso: string): Date {
  if (iso.length > 10) {
    const zeitpunkt = new Date(iso);
    return new Date(zeitpunkt.getFullYear(), zeitpunkt.getMonth(), zeitpunkt.getDate());
  }
  const [j, m, t] = iso.split("-").map(Number);
  return new Date(j, m - 1, t);
}

export function alsIso(d: Date): string {
  const zwei = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${zwei(d.getMonth() + 1)}-${zwei(d.getDate())}`;
}

export function heuteIso(heute = new Date()): string {
  return alsIso(heute);
}

const TAG_DE = new Intl.DateTimeFormat("de-DE", { day: "2-digit", month: "2-digit", year: "numeric" });
const UHRZEIT_DE = new Intl.DateTimeFormat("de-DE", { hour: "2-digit", minute: "2-digit" });

/** Formatiert als „15.09.2026“; Unlesbares bleibt stehen, wie es ist. */
export function datumDe(iso: string): string {
  const tag = alsDatum(iso);
  return Number.isNaN(tag.getTime()) ? iso : TAG_DE.format(tag);
}

/** Formatiert einen Zeitpunkt als „14:30“. */
export const uhrzeitDe = (zeitpunkt: string | number): string => UHRZEIT_DE.format(new Date(zeitpunkt));

/** Formatiert einen Zeitpunkt als „15.09.2026, 14:30“. */
export const zeitpunktDe = (iso: string): string => `${datumDe(iso)}, ${uhrzeitDe(iso)}`;

/** Tage von heute bis zu einem Datum: 0 = heute, negativ = vorbei. */
export function tageBis(iso: string, heute = new Date()): number {
  const mitternacht = new Date(heute.getFullYear(), heute.getMonth(), heute.getDate());
  // Gerundet: Beim Wechsel der Sommerzeit hat ein Tag 23 oder 25 Stunden.
  return Math.round((alsDatum(iso).getTime() - mitternacht.getTime()) / TAG);
}

/**
 * Derselbe Kalendertag n Monate später. Gibt es den Tag im Zielmonat nicht –
 * 31. März plus elf Monate –, dann der letzte Tag des Monats.
 */
export function plusMonate(iso: string, monate: number): string {
  const von = alsDatum(iso);
  const ziel = new Date(von.getFullYear(), von.getMonth() + monate, 1);
  const letzterTag = new Date(ziel.getFullYear(), ziel.getMonth() + 1, 0).getDate();
  ziel.setDate(Math.min(von.getDate(), letzterTag));
  return alsIso(ziel);
}
