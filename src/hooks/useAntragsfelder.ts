import { useQuery } from "@tanstack/react-query";
import { aufnahmeSchluessel, ladeAntragsfelder } from "@/daten/aufnahme";
import type { FormField } from "@/lib/formularfelder";
import { alsFeld } from "@/lib/formularfelder";

/**
 * Die Felder des Aufnahmeantrags.
 *
 * Kernfelder tragen den Namen ihrer Spalte in `membership_applications` –
 * aus ihnen entstehen Konto und Profil. Zusatzfelder haben keinen; ihre
 * Antworten landen gesammelt in `extra`.
 *
 * Die Form ist dieselbe wie bei den Veranstaltungsformularen (`FormField`),
 * damit dieselben Bausteine beides rendern und bearbeiten.
 */
export interface Antragsfeld extends FormField {
  column_name: string | null;
  is_active: boolean;
}

export function useAntragsfelder() {
  return useQuery({
    queryKey: aufnahmeSchluessel.felder(),
    queryFn: async (): Promise<Antragsfeld[]> =>
      (await ladeAntragsfelder()).map(alsFeld),
    staleTime: 5 * 60 * 1000,
  });
}

/** Kernfeld oder Zusatzfrage? */
export const istKernfeld = (feld: Pick<Antragsfeld, "column_name">) => !!feld.column_name;
