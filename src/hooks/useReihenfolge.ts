import { useMutation } from "@tanstack/react-query";
import { speichereReihenfolge, type Platz, type SortierbareTabelle } from "@/daten/reihenfolge";

/**
 * Speichert, was in einer `SortierbareListe` gezogen wurde.
 *
 * @param danach Läuft auch nach einem Fehler: Dann springt die Liste auf den
 *   Stand der Datenbank zurück.
 */
export function useReihenfolge(tabelle: SortierbareTabelle, danach: () => void): (plaetze: Platz[]) => void {
  return useMutation({
    mutationFn: (plaetze: Platz[]) => speichereReihenfolge(tabelle, plaetze),
    onSettled: danach,
    meta: { fehler: "Reihenfolge nicht gespeichert" },
  }).mutate;
}
