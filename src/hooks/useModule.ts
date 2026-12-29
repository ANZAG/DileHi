import { useQuery } from "@tanstack/react-query";
import { einstellungSchluessel, ladeModulstand } from "@/daten/einstellungen";

export function useModule() {
  return useQuery({
    queryKey: einstellungSchluessel.module(),
    queryFn: ladeModulstand,
    // Module aendern sich fast nie und werden auf jeder Seite gebraucht.
    staleTime: 60 * 60 * 1000,
    retry: 1,
  });
}

