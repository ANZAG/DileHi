import { useQuery } from "@tanstack/react-query";
import { beitragsstufenSchluessel, ladeBeitragsmodell } from "@/daten/beitragsstufen";
import type { Beitragseinstellungen } from "@/lib/beitragsstufen";

/** Gilt, solange nichts geladen ist, damit nichts flackert. */
const VORGABE: Beitragseinstellungen = { modell: "fest", arten: [] };

export function useBeitragsmodell(): Beitragseinstellungen {
  const { data } = useQuery({
    queryKey: beitragsstufenSchluessel.modell(),
    queryFn: () => ladeBeitragsmodell(VORGABE),
    staleTime: 60 * 60 * 1000,
    retry: 1,
  });

  return data ?? VORGABE;
}

