/**
 * Ein Dateiname, den die Dateiablage annimmt: Umlaute und Leerzeichen in einem
 * Pfad lehnt sie ab.
 *
 * @param vorgabe Was stehen bleibt, wenn vom Namen nichts übrig ist.
 */
export const sichererName = (name: string, vorgabe = "datei"): string =>
  name.replace(/[^A-Za-z0-9._-]+/g, "_").replace(/^_+|_+$/g, "").slice(-80) || vorgabe;

/** Die Endung in Kleinbuchstaben, ohne Punkt; leer, wenn der Name keine hat. */
export const endungVon = (name: string): string => {
  const stelle = name.lastIndexOf(".");
  return stelle < 0 ? "" : name.slice(stelle + 1).toLowerCase();
};
