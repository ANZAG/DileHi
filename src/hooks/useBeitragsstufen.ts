import { useQuery } from "@tanstack/react-query";
import { beitragsstufenSchluessel, ladeBeitragsstufen, ladeBeitragsstufenStatus } from "@/daten/beitragsstufen";

/**
 * Die Beitragsstufen: „Aktives Mitglied“, „Student“, „Rentner“.
 *
 * Zwei Sichten auf dieselbe Tabelle:
 *
 *   useBeitragsstufen()       Alle Stufen mit Namen, auch nicht mehr angebotene
 *                             – um zu einem gespeicherten Schlüssel den Namen
 *                             zu finden.
 *   useBeitragsstufenStatus() Was an jeder Stufe hängt: Mitglieder, letztes
 *                             Jahr mit einem Satz, Löschvermerk. Nur für die
 *                             Verwaltung; die Datenbank prüft das Recht.
 *
 * Welche Stufen der Aufnahmeantrag anbietet, sagt `useBeitragsmodell()` aus der
 * Datenbank, damit die Regel nur an einer Stelle steht.
 */

/** Alle Stufen mit Namen, sortiert. */
export function useBeitragsstufen() {
  const { data } = useQuery({
    queryKey: beitragsstufenSchluessel.stufen(),
    queryFn: ladeBeitragsstufen,
    staleTime: 10 * 60 * 1000,
  });
  return data ?? [];
}

export function useBeitragsstufenStatus(aktiv = true) {
  return useQuery({
    queryKey: beitragsstufenSchluessel.status(),
    queryFn: ladeBeitragsstufenStatus,
    enabled: aktiv,
  });
}

