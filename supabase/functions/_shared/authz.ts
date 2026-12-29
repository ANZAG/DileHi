// Gemeinsame Berechtigungsprüfung für Edge Functions.
//
// Geprüft wird über dieselbe Funktion wie in den RLS-Policies,
// public.has_permission(user_id, permission) – nie über eine Rollenliste im
// Code, sonst greifen Rechteverwaltung und eigene Rollen hier nicht.

import { dienstzugang, type SupabaseClient, type User, zugangMitKopf } from "./datenbank.ts";
import { Abweisung } from "./http.ts";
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
 * Wer ohne Anmeldung nichts weiter vorhat, nimmt `angemeldet`.
 *
 * @param anwendungen Nur für den Claude-Zugang: Er nimmt auch die Schlüssel
 *   verbundener Anwendungen an und weist sich bei der Datenbank aus. Alle
 *   anderen Funktionen gelten nur für die Anmeldung in der Website.
 * @returns Die Anmeldung oder `null`, wenn niemand angemeldet ist.
 */
export async function anmeldung(req: Request, anwendungen = false): Promise<Anmeldung | null> {
  const authHeader = req.headers.get("Authorization");
  if (!authHeader || (!anwendungen && istAnwendungsSchluessel(authHeader))) return null;
  let alsNutzer = zugangMitKopf({ Authorization: authHeader });
  const { data: { user }, error } = await alsNutzer.auth.getUser();
  if (error || !user) return null;
  const admin = dienstzugang();
  if (anwendungen) {
    const { data: ausweis, error: ohneAusweis } = await admin.rpc("mcp_schluessel");
    if (ohneAusweis) throw new Error(`Claude-Zugang nicht eingerichtet: ${ohneAusweis.message}`);
    alsNutzer = zugangMitKopf({ Authorization: authHeader, "x-ding-mcp": ausweis });
  }
  return { user, alsNutzer, admin };
}

/** Wie `anmeldung`, weist aber ab, wer nicht angemeldet ist. */
export async function angemeldet(req: Request): Promise<Anmeldung> {
  const wer = await anmeldung(req);
  if (!wer) throw new Abweisung("Nicht angemeldet.", 401);
  return wer;
}

/**
 * Weist ab, wer kein Mitglied ist. `verify_jwt` allein genügt dafür nicht: Es
 * lässt auch den öffentlichen Schlüssel der Website durch.
 */
export async function requireMember({ admin, user }: Anmeldung): Promise<void> {
  const { data, error } = await admin.rpc("is_member", { _user_id: user.id });
  if (error) throw new Error(`Mitgliedschaft konnte nicht geprüft werden: ${error.message}`);
  if (data !== true) throw new Abweisung("Nur für Mitglieder.");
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

/** Weist ab, wer die Berechtigung nicht hat. */
export async function requirePermission(
  adminClient: SupabaseClient,
  userId: string,
  permission: string,
  message: string
): Promise<void> {
  if (!(await hatEinesDerRechte(adminClient, userId, [permission]))) throw new Abweisung(message);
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

/**
 * Weist ab, wer diese Rolle nicht vergeben darf – oder wenn es sie nicht gibt.
 *
 * Ohne `roles.manage` lässt sich nur eine Rolle vergeben, die nicht mehr darf
 * als der Vergebende selbst (`may_assign_role`, dieselbe Prüfung wie in den
 * Policies).
 */
export async function requireAssignableRole(adminClient: SupabaseClient, userId: string, role: string): Promise<void> {
  if (!(await assignableRoles(adminClient)).includes(role)) throw new Abweisung(`Ungültige Rolle: ${role}`, 400);
  const { data, error } = await adminClient.rpc("may_assign_role", { _user_id: userId, _role: role });
  if (error) throw new Error(`Berechtigung konnte nicht geprüft werden: ${error.message}`);
  if (data !== true) throw new Abweisung("Diese Rolle darf mehr als du. Vergeben kann sie nur, wer Rollen und Rechte verwaltet.");
}

/**
 * Weist ab, wer dieses Mitglied nicht verwalten darf: Wer E-Mail-Adresse oder
 * Passwort eines Kontos ändert, hätte sonst dessen Rechte.
 */
export async function requireManageableMember(adminClient: SupabaseClient, userId: string, memberId: string): Promise<void> {
  const { data, error } = await adminClient.rpc("may_manage_member", { _user_id: userId, _member_id: memberId });
  if (error) throw new Error(`Berechtigung konnte nicht geprüft werden: ${error.message}`);
  if (data !== true) throw new Abweisung("Dieses Mitglied hat mehr Rechte als du. Ändern kann es nur, wer Rollen und Rechte verwaltet.");
}

/** Gibt einem Mitglied seine Hauptrolle; Zusatzrollen bleiben ihm. */
export async function hauptrolleSetzen(adminClient: SupabaseClient, memberId: string, role: string): Promise<void> {
  const zusatz = await zusatzrollen(adminClient);
  let alte = adminClient.from("user_roles").delete().eq("user_id", memberId);
  if (zusatz.length > 0) alte = alte.not("role", "in", `(${zusatz.join(",")})`);
  const { error: loeschFehler } = await alte;
  if (loeschFehler) throw loeschFehler;
  const { error } = await adminClient.from("user_roles").insert({ user_id: memberId, role });
  if (error) throw error;
}

/** Der Anzeigename einer Rolle aus dem Katalog; ohne Eintrag der Schlüssel. */
export async function rollenname(adminClient: SupabaseClient, role: string): Promise<string> {
  const { data } = await adminClient.from("role_catalog").select("label").eq("key", role).maybeSingle();
  return (data as { label?: string } | null)?.label || role;
}
