/**
 * Wohin es nach der Anmeldung geht: die Seite aus `?weiter=`, wenn es eine
 * Adresse dieser Website ist, sonst der Mitgliederbereich.
 *
 * Nur Pfade mit genau einem führenden Schrägstrich, damit niemand über einen
 * Anmeldelink auf eine fremde Seite weiterleiten kann („//fremd.de“).
 */
export function weiterNachAnmeldung(suche: string): string {
  const ziel = new URLSearchParams(suche).get("weiter") ?? "";
  return /^\/(?![/\\])/.test(ziel) ? ziel : "/intern";
}
