// Der Zugang zur Datenbank an einer Stelle – auch damit alle Funktionen
// dieselbe Fassung von supabase-js laden; sonst passen die Typen nicht zusammen.

import { createClient, type SupabaseClient, type User } from "https://esm.sh/@supabase/supabase-js@2";

export type { SupabaseClient, User };

const adresse = () => Deno.env.get("SUPABASE_URL")!;

/** Mit dem Dienstschlüssel: an allen Regeln (RLS) vorbei. Wer aufruft, prüft vorher selbst. */
export function dienstzugang(): SupabaseClient {
  return createClient(adresse(), Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
}

/** Im Namen des Aufrufers: Es gelten die Regeln der Datenbank. */
export function zugangMitKopf(headers: Record<string, string>): SupabaseClient {
  return createClient(adresse(), Deno.env.get("SUPABASE_ANON_KEY")!, { global: { headers } });
}
