import { supabase } from "@/integrations/supabase/client";

/**
 * Datenzugriff für den Claude-Zugang: die Zustimmung, wenn sich Claude mit
 * einem Konto verbinden will, und die bestehenden Verbindungen. Beides läuft
 * über den OAuth-Server von Supabase Auth, nicht über Tabellen.
 */

/** Die Schlüssel für den Zwischenspeicher – alle beginnen mit „claude“. */
export const claudeSchluessel = {
  anfrage: (kennung: string) => ["claude", "anfrage", kennung] as const,
  verbindungen: () => ["claude", "verbindungen"] as const,
};

/**
 * Was eine Anwendung erbittet, die sich verbinden will.
 *
 * @returns Die Angaben zur Anfrage, oder die Adresse zurück zur Anwendung,
 *   wenn das Mitglied ihr schon einmal zugestimmt hat.
 */
export async function ladeAnfrage(kennung: string) {
  const { data, error } = await supabase.auth.oauth.getAuthorizationDetails(kennung);
  if (error) throw error;
  return data;
}

/** Erlaubt oder verweigert die Anfrage; liefert die Adresse zurück zur Anwendung. */
export async function entscheideAnfrage(kennung: string, erlauben: boolean): Promise<string> {
  const { data, error } = erlauben
    ? await supabase.auth.oauth.approveAuthorization(kennung, { skipBrowserRedirect: true })
    : await supabase.auth.oauth.denyAuthorization(kennung, { skipBrowserRedirect: true });
  if (error) throw error;
  return data.redirect_url;
}

export async function ladeVerbindungen() {
  const { data, error } = await supabase.auth.oauth.listGrants();
  if (error) throw error;
  return data;
}

export async function trenneVerbindung(clientId: string): Promise<void> {
  const { error } = await supabase.auth.oauth.revokeGrant({ clientId });
  if (error) throw error;
}
