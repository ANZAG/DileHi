// Gemeinsame Berechtigungsprüfung für Edge Functions.
//
// Hintergrund: Mehrere Funktionen prüften bisher eine fest eingebaute Rollenliste
// (`.in("role", ["officiatus_1", "officiatus_2"])`) statt das Rechtesystem zu
// benutzen. Damit ließ sich eine Berechtigung nicht über die Rechteverwaltung
// vergeben, und eigene Rollen hätten hier grundsätzlich nie funktioniert.
//
// Maßgeblich ist jetzt dieselbe Funktion, die auch die RLS-Policies auswerten:
// public.has_permission(user_id, permission).

import { createClient, type SupabaseClient, type User } from "https://esm.sh/@supabase/supabase-js@2";

/** Wer eine Funktion aufruft – samt den beiden Zugängen, die sie dann braucht. */
export interface Anmeldung {
  user: User;
  /** Im Namen des Aufrufers: Hier gelten die Regeln der Datenbank (RLS). */
  alsNutzer: SupabaseClient;
  /** Mit dem Dienstschlüssel: alles, was die Funktion selbst darf. */
  admin: SupabaseClient;
}

/**
 * Wer ruft auf? `null`, wenn niemand angemeldet ist.
 *
 * Stand vorher in zehn Funktionen mit je 10–15 Zeilen. Was bei `null`
 * geschieht – Fehler werfen oder gleich mit 401 antworten –, entscheidet
 * weiter jede Funktion selbst, damit ihre Antworten gleich bleiben.
 */
export async function anmeldung(req: Request): Promise<Anmeldung | null> {
  const authHeader = req.headers.get("Authorization");
  if (!authHeader) return null;
  const url = Deno.env.get("SUPABASE_URL")!;
  const alsNutzer = createClient(url, Deno.env.get("SUPABASE_ANON_KEY")!, {
    global: { headers: { Authorization: authHeader } },
  });
  const { data: { user }, error } = await alsNutzer.auth.getUser();
  if (error || !user) return null;
  return { user, alsNutzer, admin: createClient(url, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!) };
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
 * Rollenschlüssel, die einem Mitglied zugewiesen werden dürfen.
 *
 * Quelle ist der Rollenkatalog in der Datenbank – nicht eine Liste im Code.
 * Damit greift eine neu angelegte Rolle sofort, ohne die Funktion anzufassen.
 */
export async function assignableRoles(adminClient: SupabaseClient): Promise<string[]> {
  const { data, error } = await adminClient.from("role_catalog").select("key");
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
