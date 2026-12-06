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
export interface Beitragsstufe {
  key: string;
  label: string;
  description: string | null;
  sort_order: number;
  is_active: boolean;
  /** Erstes Jahr ohne diese Stufe. null = wird angeboten. */
  removed_from: number | null;
}

export interface BeitragsstufeStatus extends Beitragsstufe {
  offered: boolean;
  /** Aktive Mitglieder in dieser Stufe. */
  members: number;
  /** Ausgetretene, deren Profil noch auf die Stufe zeigt. */
  former_members: number;
  /** Letztes Jahr, für das ein Beitragssatz hinterlegt ist. */
  last_data_year: number | null;
  /** Ab diesem Jahr ist die Aufbewahrungsfrist abgelaufen. */
  deletable_from: number | null;
}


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

/**
 * Welche Stufen bei der Ansicht eines Jahres gezeigt werden.
 *
 * Gezeigt wird eine Stufe, wenn sie in diesem Jahr gilt oder es für das Jahr
 * einen Satz gibt – an dem hängen die Zahlungen von damals, auch wenn die Stufe
 * inzwischen ausgelaufen ist.
 */
export function stufenFuerJahr<T extends { key: string; is_active: boolean; removed_from: number | null }>(
  stufen: T[],
  jahr: number,
  hatSatz: (key: string) => boolean
): T[] {
  return stufen.filter((s) =>
    s.is_active && (s.removed_from == null || jahr < s.removed_from)
      ? true
      : hatSatz(s.key)
  );
}
