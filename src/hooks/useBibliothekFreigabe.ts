import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  GAST_MERKER, beendeFreigabelink, erstelleFreigabelink, freigabeSchluessel, ladeFreigabelinks, oeffneFreigabe,
} from "@/daten/bibliothekFreigabe";
import { useAuth } from "@/hooks/useAuth";
import { useMerker } from "@/hooks/useMerker";

/** Prüft einen Freigabelink. `data` ist `null`, wenn er nicht (mehr) gilt. */
export const useFreigabe = (token: string | null) =>
  useQuery({
    queryKey: freigabeSchluessel.gast(token),
    enabled: !!token,
    staleTime: 5 * 60 * 1000,
    queryFn: () => (token ? oeffneFreigabe(token) : null),
    meta: { zeigtFehlerSelbst: true },
  });

/**
 * Der Zugang eines Gastes, der über einen Freigabelink liest. Für Angemeldete
 * gibt es ihn nicht: Bei ihnen gelten die Rechte ihres Kontos.
 */
export function useGastzugang() {
  const { user, loading } = useAuth();
  const [gemerkt, merke] = useMerker(GAST_MERKER);
  const token = !loading && !user ? gemerkt : null;
  const { data, isLoading, isError } = useFreigabe(token);
  return {
    token,
    /** Der gültige Link; `null`, wenn keiner da ist oder er nicht mehr gilt. */
    freigabe: (token && data) || null,
    laedt: isLoading,
    fehler: isError,
    /** Steht noch ein Link im Browser, obwohl sich inzwischen jemand angemeldet hat? */
    ueberholt: !!user && !!gemerkt,
    merke,
  };
}

/** Die vergebenen Links; nur wer die Bibliothek pflegt, bekommt welche. */
export const useFreigabelinks = (offen: boolean) =>
  useQuery({ queryKey: freigabeSchluessel.links(), queryFn: ladeFreigabelinks, enabled: offen });

export function useFreigabelinkErstellen() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: erstelleFreigabelink,
    onSuccess: () => qc.invalidateQueries({ queryKey: freigabeSchluessel.links() }),
    meta: { fehler: "Link nicht erstellt" },
  });
}

export function useFreigabelinkBeenden() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: beendeFreigabelink,
    onSuccess: () => qc.invalidateQueries({ queryKey: freigabeSchluessel.links() }),
    meta: { fehler: "Link nicht beendet" },
  });
}
