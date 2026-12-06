/** Ein Schritt im Pfad über einer Seite des Mitgliederbereichs. */
export interface Krume {
  label: string;
  /** Ohne Ziel ist es die Seite, auf der man steht. */
  to?: string;
}

export const MITGLIEDERBEREICH: Krume = { label: "Mitgliederbereich", to: "/intern" };

/**
 * Vervollständigt den Pfad: vorne der Mitgliederbereich, hinten die aktuelle
 * Seite, und daraus die Elternseite für den Rückweg auf dem Handy.
 *
 * @param titel Wird als aktuelle Seite angehängt, wenn die letzte Krume ein
 *   Ziel hat und der Titel ein Text ist.
 */
export function pfadZu(krumen: Krume[], titel: unknown): { pfad: Krume[]; eltern: Krume } {
  const pfad = [MITGLIEDERBEREICH, ...krumen];
  if (pfad[pfad.length - 1].to && typeof titel === "string") pfad.push({ label: titel });
  const eltern = [...pfad].reverse().find((k) => k.to) ?? MITGLIEDERBEREICH;
  return { pfad, eltern };
}

/**
 * Macht aus einem Rechteschlüssel etwas Lesbares, wenn der Katalog keinen
 * Namen kennt: „site.content_edit“ wird zu „site content edit“.
 */
export function rechtLesbar(schluessel: string): string {
  return schluessel.replace(/[._-]+/g, " ").trim();
}
