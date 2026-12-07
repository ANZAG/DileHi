/**
 * Ziele von Links, die jemand im Seitenbaukasten oder im Menü einträgt.
 *
 * Seiten bearbeiten darf nicht nur der Vorstand. Ein Skript als Ziel liefe
 * beim Klick im Browser jedes Besuchers, auch eines angemeldeten Vorstands,
 * und hätte dessen Sitzung in der Hand. Erlaubt sind deshalb nur Adressen
 * ohne Schema (eigene Seiten wie `/kontakt`, Anker wie `#termine`) und die
 * Schemata http, https, mailto und tel – dieselbe Liste, die das Vorabrendern
 * (`auffindbarkeit.mjs`) für Fliesstext-Links benutzt.
 */

const ERLAUBTE_SCHEMATA = new Set(["http", "https", "mailto", "tel"]);

/**
 * Das eingetragene Ziel, wenn es harmlos ist.
 *
 * Browser übergehen beim Erkennen des Schemas Leer- und Steuerzeichen
 * (`java\tscript:` wirkt wie das Schema ohne Tab). Geprüft wird deshalb die
 * Fassung ohne diese Zeichen; zurück kommt das Ziel, wie es eingetragen ist.
 *
 * @returns Das Ziel ohne Leerraum am Rand, oder `null`, wenn es leer ist oder
 *          ein nicht erlaubtes Schema hat.
 */
export function sicheresZiel(ziel: string | null | undefined): string | null {
  if (typeof ziel !== "string") return null;
  const eingetragen = ziel.trim();
  if (!eingetragen) return null;
  // eslint-disable-next-line no-control-regex
  const ohneUnsichtbares = eingetragen.replace(/[\u0000- \u007f]/g, "");
  const schema = /^([a-z][a-z0-9+.-]*):/i.exec(ohneUnsichtbares);
  if (schema && !ERLAUBTE_SCHEMATA.has(schema[1].toLowerCase())) return null;
  return eingetragen;
}

/** Führt das Ziel aus der eigenen Website hinaus? Dann kein Router-Link. */
export function istFremdeAdresse(ziel: string): boolean {
  return /^https?:/i.test(ziel);
}
