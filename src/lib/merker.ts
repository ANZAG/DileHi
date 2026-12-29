/**
 * Kleine Merker im Browser. Im privaten Fenster oder bei gesperrtem Speicher
 * wirft schon der Zugriff; dann gilt die Wahl nur, solange die Seite offen ist.
 */
const merkerIn = (speicher: () => Storage) => ({
  lies(schluessel: string): string | null {
    try {
      return speicher().getItem(schluessel);
    } catch {
      return null;
    }
  },
  /** Merkt sich den Wert; `null` vergisst ihn. */
  setze(schluessel: string, wert: string | null) {
    try {
      if (wert === null) speicher().removeItem(schluessel);
      else speicher().setItem(schluessel, wert);
    } catch {
      // Ohne Speicher gilt der Wert nur auf dieser Seite.
    }
  },
  /** Liest einen Wert, der als JSON abgelegt ist; Unlesbares zählt als nicht vorhanden. */
  liesJson<T>(schluessel: string): T | null {
    try {
      return JSON.parse(this.lies(schluessel) ?? "null") as T | null;
    } catch {
      return null;
    }
  },
});

/** Bleibt auf diesem Gerät, auch über den Besuch hinaus. */
export const merker = merkerIn(() => localStorage);

/** Gilt nur in diesem Reiter und nur bis er geschlossen wird. */
export const sitzungsmerker = merkerIn(() => sessionStorage);
