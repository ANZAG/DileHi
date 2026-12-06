import { useQuery } from "@tanstack/react-query";
import { aufnahmeSchluessel, ladeAntragstexte } from "@/daten/aufnahme";

export interface Antragstext {
  title: string;
  body: string;
}

/**
 * Die Textbausteine des Aufnahmeantrags.
 *
 * Dieselben Zeilen wie auf dem gedruckten Antrag: Wer zustimmt, muss genau den
 * Text lesen, der auch protokolliert wird.
 *
 * Ohne Anmeldung lesbar: Ein Aufnahmeantrag wird von jemandem ausgefüllt, der
 * noch kein Konto hat.
 */
export function useAntragstexte(): Record<string, Antragstext> {
  const { data } = useQuery({
    queryKey: aufnahmeSchluessel.texteNachKennung(),
    queryFn: ladeAntragstexte,
    staleTime: 60 * 60 * 1000,
    retry: 1,
  });

  return data ?? {};
}

/** Ersetzt {{name}} durch den Wert – dieselbe Regel wie im Backend. */
export function fuelleText(text: string, werte: Record<string, string>): string {
  return (text ?? "").replace(/\{\{\s*(\w+)\s*\}\}/g, (ganz, name: string) =>
    // Unbekannte Platzhalter bleiben stehen: {{satzung}} wird erst beim
    // Darstellen zum Verweis, und ein sichtbarer Platzhalter faellt eher auf.
    name in werte ? werte[name] : ganz
  );
}
