import { useQuery } from "@tanstack/react-query";
import { ladeStandardrolle, rollenSchluessel } from "@/daten/rollen";

/**
 * Die Rolle, die ein neu eingeladenes Mitglied bekommt.
 *
 * Kommt aus der Datenbank, weil eine Installation ihre Rollen selbst benennt.
 * Ohne hinterlegte Standardrolle die unterste im Katalog (absteigend nach
 * Verantwortung): Ein geratener Wert ist besser als keiner, sonst führt der
 * Knopf zum Einladen ins Leere.
 */
export function useDefaultRole(): string {
  const { data } = useQuery({
    queryKey: rollenSchluessel.standardrolle(),
    queryFn: ladeStandardrolle,
    staleTime: 10 * 60 * 1000,
  });
  return data ?? "";
}
