/**
 * Was beim Bauen schon über den Verein feststand.
 *
 * Ohne ihn kennt die Anwendung bis zur ersten Antwort weder Namen noch
 * Farben noch Menü des Vereins und zeigt die Vorgaben („Verein“, Orange, nur
 * die Startseite) – auf einer langsamen Leitung sekundenlang.
 *
 * `scripts/vorabzug.mjs` holt diese öffentlichen Angaben beim Bauen ab und
 * schreibt sie als Daten (`#vorab`) in die index.html. Die Anwendung beginnt
 * damit und fragt im Hintergrund trotzdem nach; was sich seit dem Bauen
 * geändert hat, erscheint ohne Umweg über die Vorgaben.
 */
export interface Vorabzug {
  branding?: Record<string, unknown>;
  menue?: { zeilen: unknown[]; seiten: Record<string, string> };
  /**
   * Die Bilder der Seite, Platz → Adresse. Ohne sie müsste die Anwendung
   * erst die Seite, dann die Bilder abfragen, bevor das Titelbild lädt – auf
   * dem Handy der grösste Teil der Wartezeit.
   */
  bilder?: Record<string, { src: string; alt: string; breite?: number | null; hoehe?: number | null; fassungen?: number[] }>;
  /**
   * Die Baukastenseite, in deren fertigem HTML dieser Stand steht. `sprache`
   * sagt, in welcher Sprache ihr Text ist (ohne Angabe: Deutsch), `sprachen`,
   * in welchen sie ausserdem vorliegt.
   */
  seite?: Record<string, unknown> & { slug?: string; sprache?: string; sprachen?: string[] };
  /** Die Sprachen neben Deutsch, in denen es übersetzte Seiten gibt. */
  sprachen?: string[];
  /** Das hochgeladene Symbol, dessen Links schon im HTML stehen (scripts/vorabSymbol.mjs). */
  symbol?: string;
  /** Übersetzte Menüpunkte und Rahmentexte je Sprache (useRahmentexte). */
  texte?: Record<string, Record<string, string>>;
}

let gelesen: { aus: Element; stand: Vorabzug | null } | undefined;

/** Liest den Stand vom Bauen; `null`, wenn er fehlt oder unbrauchbar ist. */
export function vorabzug(): Vorabzug | null {
  if (typeof document === "undefined") return null;
  const element = document.getElementById("vorab");
  if (!element) return null;
  // Immer dasselbe Objekt, sonst hielte React jeden Aufruf für neue Daten.
  if (gelesen?.aus !== element) gelesen = { aus: element, stand: lies(element.textContent) };
  return gelesen.stand;
}

function lies(text: string | null): Vorabzug | null {
  try {
    const v: unknown = JSON.parse(text ?? "");
    return v && typeof v === "object" ? (v as Vorabzug) : null;
  } catch {
    return null;
  }
}
