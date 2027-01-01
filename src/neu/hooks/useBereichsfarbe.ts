import { useEffect } from "react";
import { useQuery } from "@tanstack/react-query";
import { useLocation } from "react-router-dom";
import { ladeProfil, mitgliedSchluessel } from "@/daten/mitglieder";
import { useAuth } from "@/hooks/useAuth";
import { merker } from "@/lib/merker";

const SCHLUESSEL = "farbe-je-bereich";

/**
 * Der Bereich, dessen eigene Farbe die Seite tragen soll; die Farben stehen in `start.css`.
 *
 * @returns Der Adressteil nach `/intern/`, z. B. "forum"; `undefined`, wenn das Mitglied überall den Goldton behält.
 */
export function useBereichsfarbe(): string | undefined {
  const { user } = useAuth();
  const { pathname } = useLocation();
  const { data: profil } = useQuery({
    queryKey: mitgliedSchluessel.profil(user?.id), queryFn: () => ladeProfil(user!.id), enabled: !!user, staleTime: 60_000,
  });
  const gewaehlt = profil?.area_colors;

  // Bis das Profil da ist, gilt die letzte Wahl auf diesem Gerät; sonst wechselte die Farbe bei jedem Laden sichtbar.
  useEffect(() => {
    if (gewaehlt !== undefined) merker.setze(SCHLUESSEL, gewaehlt ? "1" : null);
  }, [gewaehlt]);

  const farbig = !!user && (gewaehlt ?? merker.lies(SCHLUESSEL) === "1");
  return farbig ? pathname.match(/^\/intern\/([^/]+)/)?.[1] : undefined;
}
