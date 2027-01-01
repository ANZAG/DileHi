import { useQuery } from "@tanstack/react-query";
import { ladeFruehere, planungSchluessel } from "@/daten/planung";
import type { Essensgeld } from "./essensgeld";
import type { Mahlzeit } from "./kueche";

/** Gerichte aus allen bisherigen Planungen, das jüngste zuletzt, damit niemand ein Rezept zweimal eintippt. */
export function useGerichte() {
  return useQuery({
    queryKey: planungSchluessel.frueher("meal"),
    queryFn: () => ladeFruehere("meal"),
    select: (eintraege) => eintraege.map((e) => ({ ...(e.data as unknown as Mahlzeit), id: e.item_id })).reverse(),
  });
}

/** Preise je Portion und wirkliche Kosten der jüngsten Veranstaltung, bei der das Essensgeld schon ausgeglichen ist. */
export function useLetztesEssensgeld() {
  return useQuery({
    queryKey: planungSchluessel.frueher("figure"),
    queryFn: () => ladeFruehere("figure"),
    select: (eintraege) => {
      const geld = eintraege.filter((e) => e.item_id === "geld").map((e) => e.data as Essensgeld).find((g) => g.fertig);
      return geld ? { saetze: geld.saetze, dazu: geld.dazu, wirklich: geld.wirklichJeTag } : null;
    },
  });
}
