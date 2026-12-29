import { useQuery } from "@tanstack/react-query";
import { darstellungSchluessel } from "@/daten/darstellungen";
import { ladeKurzadressen } from "@/daten/ablage";

/**
 * Signierte Adressen für Pfade im privaten Bucket „internal-files“, in dem die
 * Steckbrief-Bilder liegen.
 *
 * @returns Pfad → Adresse; Pfade ohne Adresse fehlen.
 */
export const useSignedImages = (paths: string[]) => {
  const key = [...paths].sort().join("|");
  const { data } = useQuery({
    queryKey: darstellungSchluessel.bildadressen(key),
    enabled: paths.length > 0,
    staleTime: 1000 * 60 * 30,
    queryFn: () => ladeKurzadressen("internal-files", paths),
  });
  return data ?? {};
};
