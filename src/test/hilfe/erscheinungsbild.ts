import { readdirSync, readFileSync } from "node:fs";

/**
 * Der Quelltext der Seite „Vereinsangaben und Erscheinungsbild" – seit
 * Dezember 2026 die Hauptdatei und der Ordner erscheinungsbild/. Tests, die
 * nach einer Stelle im Code suchen, lesen alles zusammen.
 */
export function erscheinungsbildQuelltext(): string {
  const ordner = "src/components/admin/erscheinungsbild";
  return ["src/components/admin/ErscheinungsbildAdmin.tsx", ...readdirSync(ordner).map((d) => `${ordner}/${d}`)]
    .map((datei) => readFileSync(datei, "utf-8"))
    .join("\n");
}
