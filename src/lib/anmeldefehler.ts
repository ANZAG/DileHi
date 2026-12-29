/** Warum eine Anmeldung nicht gelang. */
export type Anmeldefehler = "gesperrt" | "zu_oft" | "nicht_erreichbar" | "falsch";

/**
 * Ordnet einen Fehler der Anmeldung ein. Wer bei einem Funkloch „Passwort ist
 * falsch“ liest, setzt sein Passwort ohne Not zurück.
 */
export function anmeldefehler(fehler: { message?: string; status?: number; name?: string }): Anmeldefehler {
  const text = (fehler.message ?? "").toLowerCase();
  if (/banned|disabled|user is|not allowed/.test(text)) return "gesperrt";
  if (fehler.status === 429) return "zu_oft";
  if (fehler.name === "AuthRetryableFetchError" || !fehler.status || fehler.status >= 500) return "nicht_erreichbar";
  return "falsch";
}
