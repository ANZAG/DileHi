import { useQuery, type QueryClient } from "@tanstack/react-query";
import { kategorieAuswahl, leereAuswahlMerker } from "@/components/sitebuilder/auswahl";
import { kategorieSchluessel } from "@/daten/kategorien";

export interface Kategorie {
  value: string;
  label: string;
}

/**
 * Bewusst leer: Wer noch keine Kategorien gepflegt hat, soll eine leere Auswahl
 * sehen und den Weg zur Verwaltung, keine vorgegebenen Werte, die danach in
 * seinen Daten stünden.
 */
const NOTNAGEL: Kategorie[] = [];

/**
 * Der Schlüssel, unter dem die Liste liegt.
 *
 * Nach aussen gegeben, damit die Verwaltung ihn nicht abschreiben muss – sonst
 * bleibt die Auswahl nach einer Änderung stehen, bis die Seite neu lädt.
 */
export const KATEGORIEN_SCHLUESSEL = kategorieSchluessel.auswahl();

/**
 * Die gepflegten Kategorien (bei uns: die Epochen), dieselbe Liste für Galerie,
 * Quellen und Besucher-Highlights.
 */
export function useKategorien(): Kategorie[] {
  const { data } = useQuery({
    queryKey: KATEGORIEN_SCHLUESSEL,
    queryFn: kategorieAuswahl,
    staleTime: 5 * 60 * 1000,
  });
  return data && data.length > 0 ? data : NOTNAGEL;
}

/**
 * Nach einer Änderung an den Kategorien: überall neu laden.
 *
 * Zwei Zwischenspeicher liegen übereinander, und beide müssen weg.
 *
 *   1. `merker` in auswahl.ts — hält die Antwort 60 Sekunden fest, damit
 *      `resolveFields` im Seiteneditor nicht bei jedem Tastendruck fragt.
 *   2. die Abfrage hier — hält sie fünf Minuten.
 *
 * Wer nur einen von beiden leert, wartet trotzdem; jede Maske, die Kategorien
 * ändert, ruft deshalb diese Funktion auf.
 */
export function kategorienAktualisieren(qc: QueryClient) {
  leereAuswahlMerker("kategorien");
  // Die Auswahl, die Liste der Verwaltung und die Zählung der Verwendung.
  qc.invalidateQueries({ queryKey: kategorieSchluessel.alle });
}
