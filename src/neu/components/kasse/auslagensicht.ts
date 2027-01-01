import { useQuery } from "@tanstack/react-query";
import { auslagenSchluessel, ladeAlleAuslagen } from "@/daten/auslagen";
import { ladeAuslagenZuTerminen, ladeVerantworteteTermine } from "@/daten/planung";
import { useAuth } from "@/hooks/useAuth";

/** Was jemand unter „Auslagen“ sehen darf. */
export interface Auslagensicht {
  /** Kasse und Vorstand: alles, und sie entscheiden darüber. */
  alles: boolean;
  /** Veranstaltungen, für die jemand verantwortlich ist, weil er sie leitet oder dort die Küche macht. */
  veranstaltungen: string[];
}

/**
 * Welche Auslagen über die eigenen hinaus zu sehen sind. Das entscheidet nur, was
 * die Seite anbietet; was sie bekommt, bestimmt die Datenbank.
 */
export function useAuslagensicht(): Auslagensicht {
  const { user, hasPermission } = useAuth();
  const alles = hasPermission("expenses.manage");
  const { data: veranstaltungen = [] } = useQuery({
    queryKey: auslagenSchluessel.verantwortlich(user?.id), queryFn: ladeVerantworteteTermine, enabled: !!user && !alles,
  });
  return { alles, veranstaltungen };
}

/** Die Auslagen, die über die eigenen hinaus zu sehen sind, neueste zuerst. */
export function useAuslagenDerAnderen({ alles, veranstaltungen }: Auslagensicht) {
  return useQuery({
    queryKey: auslagenSchluessel.sicht(alles, veranstaltungen),
    enabled: alles || veranstaltungen.length > 0,
    queryFn: () => (alles ? ladeAlleAuslagen() : ladeAuslagenZuTerminen(veranstaltungen)),
    select: (auslagen) => [...auslagen].sort((a, b) => b.spent_on.localeCompare(a.spent_on)),
  });
}
