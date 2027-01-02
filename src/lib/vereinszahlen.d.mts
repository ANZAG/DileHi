// Typen zu vereinszahlen.mjs. Die Datei selbst ist JavaScript, damit Node sie
// beim Bauen ohne Übersetzer lesen kann (scripts/vorabzug.mjs).

/** Antwort von `public_site_figures`. */
export interface Vereinszahlen {
  /** Mitglieder mit Rolle, ohne Ausgetretene. */
  members?: number | null;
  /** Jahresbeitrag; null ohne festen Beitrag. */
  contribution?: number | string | null;
  /** Zahl der gepflegten Kategorien, also der Zeiten. */
  periods?: number | null;
}

export type Platzhalterwerte = Partial<Record<"mitglieder" | "beitrag" | "zeiten", string>>;

export function platzhalterWerte(zahlen: Vereinszahlen | null | undefined, sprache?: string): Platzhalterwerte;
export function platzhalterEinsetzen<T>(inhalt: T, werte: Platzhalterwerte | null | undefined): T;
export function offenePlatzhalter(inhalt: unknown): string[];
