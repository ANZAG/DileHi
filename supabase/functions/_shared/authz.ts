// Gemeinsame Berechtigungsprüfung für Edge Functions.
//
// Geprüft wird über dieselbe Funktion wie in den RLS-Policies,
// public.has_permission(user_id, permission) – nie über eine Rollenliste im
// Code, sonst greifen Rechteverwaltung und eigene Rollen hier nicht.

import { createClient, type SupabaseClient, type User } from "https://esm.sh/@supabase/supabase-js@2";
import { istAnwendungsSchluessel } from "./zugang.ts";

/** Wer eine Funktion aufruft – samt den beiden Zugängen, die sie dann braucht. */
export interface Anmeldung {
  user: User;
  /** Im Namen des Aufrufers: Hier gelten die Regeln der Datenbank (RLS). */
  alsNutzer: SupabaseClient;
  /** Mit dem Dienstschlüssel: alles, was die Funktion selbst darf. */
  admin: SupabaseClient;
}

/**
 * Ermittelt den angemeldeten Aufrufer samt Zugängen.
 *
 * Was bei `null` geschieht – Fehler werfen oder mit 401 antworten –,
 * entscheidet jede Funktion selbst.
 *
 * @param anwendungen Nur für den Claude-Zugang: Er nimmt auch die Schlüssel
 *   verbundener Anwendungen an und weist sich bei der Datenbank aus. Alle
 *   anderen Funktionen gelten nur für die Anmeldung in der Website.
 * @returns Die Anmeldung oder `null`, wenn niemand angemeldet ist.
 */
export async function anmeldung(req: Request, anwendungen = false): Promise<Anmeldung | null> {
  const authHeader = req.headers.get("Authorization");
  if (!authHeader || (!anwendungen && istAnwendungsSchluessel(authHeader))) return null;
  const url = Deno.env.get("SUPABASE_URL")!;
  const mitKopf = (headers: Record<string, string>) =>
    createClient(url, Deno.env.get("SUPABASE_ANON_KEY")!, { global: { headers } });
  let alsNutzer = mitKopf({ Authorization: authHeader });
  const { data: { user }, error } = await alsNutzer.auth.getUser();
  if (error || !user) return null;
  const admin = createClient(url, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  if (anwendungen) {
    const { data: ausweis, error: ohneAusweis } = await admin.rpc("mcp_schluessel");
    if (ohneAusweis) throw new Error(`Claude-Zugang nicht eingerichtet: ${ohneAusweis.message}`);
    alsNutzer = mitKopf({ Authorization: authHeader, "x-ding-mcp": ausweis });
  }
  return { user, alsNutzer, admin };
}

/** Hat der Aufrufer wenigstens eines der Rechte? Dieselbe Prüfung wie die Policies. */
export async function hatEinesDerRechte(
  adminClient: SupabaseClient,
  userId: string,
  rechte: string[]
): Promise<boolean> {
  for (const recht of rechte) {
    const { data, error } = await adminClient.rpc("has_permission", { _user_id: userId, _permission: recht });
    if (error) throw new Error(`Berechtigung konnte nicht geprüft werden: ${error.message}`);
    if (data === true) return true;
  }
  return false;
}

/** Wirft, wenn der Aufrufer die Berechtigung nicht hat. */
export async function requirePermission(
  adminClient: SupabaseClient,
  userId: string,
  permission: string,
  message: string
): Promise<void> {
  if (!(await hatEinesDerRechte(adminClient, userId, [permission]))) throw new Error(message);
}

/**
 * Liest die Hauptrollen, von denen ein Mitglied genau eine hält.
 *
 * Quelle ist der Rollenkatalog der Datenbank, damit eine neu angelegte Rolle
 * sofort greift. Zusatzrollen wie „Websiteadmin“ gehören nicht dazu: Sie
 * kommen neben der Hauptrolle hinzu und werden einzeln geschaltet.
 */
export async function assignableRoles(adminClient: SupabaseClient): Promise<string[]> {
  const { data, error } = await adminClient.from("role_catalog").select("key, is_addon");
  if (error) throw new Error(`Rollenkatalog nicht lesbar: ${error.message}`);
  return (data ?? [])
    .filter((r: { is_addon: boolean }) => !r.is_addon)
    .map((r: { key: string }) => r.key);
}

/** Die Zusatzrollen, die neben der Hauptrolle vergeben werden. */
export async function zusatzrollen(adminClient: SupabaseClient): Promise<string[]> {
  const { data, error } = await adminClient.from("role_catalog").select("key").eq("is_addon", true);
  if (error) throw new Error(`Rollenkatalog nicht lesbar: ${error.message}`);
  return (data ?? []).map((r: { key: string }) => r.key);
}

/** Wirft, wenn die Rolle nicht im Rollenkatalog steht. */
export async function requireValidRole(adminClient: SupabaseClient, role: string): Promise<void> {
  const allowed = await assignableRoles(adminClient);
  if (!allowed.includes(role)) {
    throw new Error(`Ungültige Rolle: ${role}`);
  }
}
