/** Ein Schritt im Pfad über einer Seite des Mitgliederbereichs. */
export interface Krume {
  label: string;
  /** Ohne Ziel ist es die Seite, auf der man steht. */
  to?: string;
}

const MITGLIEDERBEREICH: Krume = { label: "Mitgliederbereich", to: "/intern" };

/**
 * Vervollständigt den Pfad: vorne der Mitgliederbereich, hinten die aktuelle
 * Seite, und daraus die Elternseite für den Rückweg auf dem Handy.
 *
 * @param titel Wird als aktuelle Seite angehängt, wenn die letzte Krume ein
 *   Ziel hat und der Titel ein Text ist.
 * @param gast Lässt den Mitgliederbereich weg, in den ein Gast nicht kommt.
 *   Auf der obersten Seite gibt es dann keine Elternseite.
 */
export function pfadZu(krumen: Krume[], titel: unknown, gast = false): { pfad: Krume[]; eltern: Krume | undefined } {
  const pfad = gast ? [...krumen] : [MITGLIEDERBEREICH, ...krumen];
  if (pfad[pfad.length - 1]?.to && typeof titel === "string") pfad.push({ label: titel });
  return { pfad, eltern: [...pfad].reverse().find((k) => k.to) };
}

/**
 * Macht aus einem Rechteschlüssel etwas Lesbares, wenn der Katalog keinen
 * Namen kennt: „site.content_edit“ wird zu „site content edit“.
 */
export function rechtLesbar(schluessel: string): string {
  return schluessel.replace(/[._-]+/g, " ").trim();
}
