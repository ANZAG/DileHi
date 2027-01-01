import {
  type Anmeldung, angemeldet, hauptrolleSetzen, requireAssignableRole, requireManageableMember, requirePermission,
  zusatzrollen,
} from "../_shared/authz.ts";
import type { SupabaseClient } from "../_shared/datenbank.ts";
import { Abweisung, bediene, json } from "../_shared/http.ts";
import { alleKonten, passwortLink } from "../_shared/konto.ts";
import { sendeMail } from "../_shared/mail.ts";
import { baueMail } from "../_shared/vorlagen.ts";
import { AUSLAGEN_BLEIBEN, belegOhnePerson, LOESCHEN, UEBERTRAGEN } from "./bestand.ts";

interface Auftrag {
  action?: string;
  userId?: string;
  userIds?: string[];
  displayName?: string;
  email?: string;
  role?: string;
  granted?: boolean;
  entryDate?: string | null;
  exitDate?: string | null;
  isActive?: boolean;
  membershipType?: string;
  reassignToUserId?: string;
}

/** Eine Handlung an einem Mitglied. Dass der Aufrufer es verwalten darf, ist dann schon geprüft. */
type Handlung = (wer: Anmeldung, userId: string, auftrag: Auftrag) => Promise<Record<string, unknown>>;

/** Gut hundert Jahre: Einen unbefristeten Ausschluss kennt der Anmeldedienst nicht. */
const GESPERRT = "876000h";

const HANDLUNGEN: Record<string, Handlung> = {
  async update_profile({ admin }, userId, { displayName, email }) {
    if (displayName) await erledigt(admin.from("profiles").update({ display_name: displayName }).eq("id", userId));
    if (email) await erledigt(admin.auth.admin.updateUserById(userId, { email }));
    return {};
  },

  async update_membership({ admin }, userId, { entryDate, exitDate, isActive, membershipType }) {
    const neu: Record<string, unknown> = {};
    if (entryDate !== undefined) neu.entry_date = entryDate;
    if (exitDate !== undefined) neu.exit_date = exitDate;
    if (isActive !== undefined) neu.is_active = isActive;
    if (membershipType !== undefined) {
      const { data: art, error } = await admin
        .from("contribution_categories").select("key").eq("key", membershipType).maybeSingle();
      if (error) throw error;
      if (!art) throw new Abweisung(`Diese Mitgliedsart gibt es nicht: ${membershipType}`, 400);
      neu.membership_type = membershipType;
    }
    if (Object.keys(neu).length > 0) await erledigt(admin.from("profiles").update(neu).eq("id", userId));
    if (isActive !== undefined) {
      await erledigt(admin.auth.admin.updateUserById(userId, { ban_duration: isActive ? "none" : GESPERRT }));
    }
    return {};
  },

  async update_role({ admin, user }, userId, { role }) {
    if (!role) throw new Abweisung("role erforderlich", 400);
    await requireAssignableRole(admin, user.id, role);
    await hauptrolleSetzen(admin, userId, role);
    return {};
  },

  async set_addon({ admin, user }, userId, { role, granted }) {
    // Technik zuschalten heisst Rechte vergeben – das darf nur, wer Rechte verwaltet.
    await requirePermission(admin, user.id, "roles.manage", "Keine Berechtigung, Zusatzrollen zu vergeben");
    if (!role || typeof granted !== "boolean") throw new Abweisung("role und granted erforderlich", 400);
    if (!(await zusatzrollen(admin)).includes(role)) throw new Abweisung(`Keine Zusatzrolle: ${role}`, 400);
    if (!granted) {
      await erledigt(admin.from("user_roles").delete().eq("user_id", userId).eq("role", role));
      return {};
    }
    const { data: andere, error } = await admin
      .from("user_roles").select("role").eq("user_id", userId).neq("role", role).limit(1);
    if (error) throw error;
    // Ohne Hauptrolle ist das Konto gesperrt; eine Zusatzrolle allein
    // öffnete den Mitgliederbereich durch die Hintertür.
    if (andere.length === 0) throw new Abweisung("Das Mitglied hat keine Hauptrolle.", 400);
    await erledigt(admin.from("user_roles")
      .upsert({ user_id: userId, role }, { onConflict: "user_id,role", ignoreDuplicates: true }));
    return {};
  },

  async reset_password({ admin }, userId) {
    const email = await adresse(admin, userId);
    if (!email) throw new Abweisung("Benutzer nicht gefunden", 404);
    const { link } = await passwortLink(admin, "recovery", email);
    const { betreff, html } = await baueMail("passwort_zurueckgesetzt", {}, { knopfZiel: link });
    await sendeMail(email, betreff, html);
    return { email };
  },

  async delete_user({ admin }, userId, { reassignToUserId }) {
    if (!reassignToUserId) throw new Abweisung("reassignToUserId erforderlich", 400);
    if (reassignToUserId === userId) throw new Abweisung("Die Inhalte brauchen ein anderes Mitglied.", 400);
    const email = await adresse(admin, userId);

    await Promise.all(UEBERTRAGEN.map(([tabelle, spalte]) =>
      erledigt(admin.from(tabelle).update({ [spalte]: reassignToUserId }).eq(spalte, userId))));

    await dateienLoeschen(admin, userId);
    await auslagenAnonymisieren(admin, userId);
    await essensgeldBelegeLoeschen(admin, userId);
    await Promise.all(LOESCHEN.map(([tabelle, spalte]) => erledigt(admin.from(tabelle).delete().eq(spalte, userId))));
    // Auch Anträge, die nur über die E-Mail-Adresse zuzuordnen sind.
    if (email) await erledigt(admin.from("membership_applications").delete().ilike("email", woertlich(email)));

    await erledigt(admin.auth.admin.deleteUser(userId));
    return {};
  },
};

bediene("manage-member", async (req) => {
  const wer = await angemeldet(req);
  await requirePermission(wer.admin, wer.user.id, "members.manage", "Keine Berechtigung, Mitglieder zu verwalten");

  const auftrag: Auftrag = await req.json();
  if (auftrag.action === "get_emails") return json(await adressen(wer.admin, auftrag.userIds ?? []));

  const name = auftrag.action ?? "";
  if (!Object.hasOwn(HANDLUNGEN, name)) throw new Abweisung("Unbekannte Aktion", 400);
  if (!auftrag.userId) throw new Abweisung("userId erforderlich", 400);
  await requireManageableMember(wer.admin, wer.user.id, auftrag.userId);
  return json({ success: true, ...await HANDLUNGEN[name](wer, auftrag.userId, auftrag) });
});

/** Wartet auf einen Schreibvorgang und wirft seinen Fehler, statt ihn nur zurückzugeben. */
async function erledigt(vorgang: PromiseLike<{ error: unknown }>): Promise<void> {
  const { error } = await vorgang;
  if (error) throw error;
}

/** Die E-Mail-Adressen je Konto; eine leere Liste heisst „alle“. */
async function adressen(admin: SupabaseClient, userIds: string[]): Promise<Record<string, string>> {
  const gesucht = new Set(userIds);
  const gefunden: Record<string, string> = {};
  for await (const konto of alleKonten(admin)) {
    if (konto.email && (gesucht.size === 0 || gesucht.has(konto.id))) gefunden[konto.id] = konto.email;
  }
  return gefunden;
}

async function adresse(admin: SupabaseClient, userId: string): Promise<string | null> {
  const { data } = await admin.auth.admin.getUserById(userId);
  return data?.user?.email ?? null;
}

/** Löscht die abgelegten Dateien des Mitglieds, etwa seinen Aufnahmeantrag. */
async function dateienLoeschen(admin: SupabaseClient, userId: string): Promise<void> {
  const { data, error } = await admin.from("membership_files").select("storage_path").eq("user_id", userId);
  if (error) throw error;
  const pfade = data.map((d) => d.storage_path as string).filter(Boolean);
  if (pfade.length > 0) await erledigt(admin.storage.from("internal-files").remove(pfade));
}

/**
 * Behält, was der Verein erstattet hat oder schuldet, und nimmt die Person heraus.
 *
 * Eine Auslage, die nie genehmigt wurde, ist kein Nachweis und wird samt Beleg
 * gelöscht. Zuordnung und Notizen der übrigen leert die Datenbank, sobald das
 * Profil weg ist; hier zieht nur der Beleg aus dem Ordner des Mitglieds um.
 */
async function auslagenAnonymisieren(admin: SupabaseClient, userId: string): Promise<void> {
  const { data, error } = await admin.from("expense_claims").select("id, status, receipt_path").eq("user_id", userId);
  if (error) throw error;
  const bleibt = data.filter((a) => AUSLAGEN_BLEIBEN.includes(a.status));
  const geht = data.filter((a) => !AUSLAGEN_BLEIBEN.includes(a.status));
  const belege = admin.storage.from("receipts");

  // Ein Beleg nach dem anderen: Bricht es ab, passt der Pfad in der Tabelle zum Ablageort.
  for (const { id, receipt_path: alt } of bleibt) {
    const neu = alt && belegOhnePerson(id, alt);
    if (!neu || neu === alt) continue;
    await erledigt(belege.move(alt, neu));
    await erledigt(admin.from("expense_claims").update({ receipt_path: neu }).eq("id", id));
  }

  if (geht.length === 0) return;
  await erledigt(admin.from("expense_claims").delete().in("id", geht.map((a) => a.id)));
  const pfade = geht.map((a) => a.receipt_path as string | null).filter((p): p is string => !!p);
  if (pfade.length > 0) await erledigt(belege.remove(pfade));
}

/**
 * Löscht die Belege, die jemand zum gemeinsamen Essensgeld einer Veranstaltung
 * abgelegt hat. Die Ausgabe selbst bleibt, sonst ginge die Abrechnung nicht mehr auf.
 */
async function essensgeldBelegeLoeschen(admin: SupabaseClient, userId: string): Promise<void> {
  const { data, error } = await admin.from("event_plan_items").select("event_id, item_id, data")
    .eq("kind", "expense").eq("created_by", userId).not("data->>beleg", "is", null);
  if (error) throw error;
  for (const { event_id, item_id, data: { beleg, ...rest } } of data) {
    await erledigt(admin.storage.from("receipts").remove([beleg]));
    await erledigt(admin.from("event_plan_items").update({ data: rest }).match({ event_id, kind: "expense", item_id }));
  }
}

/** Nimmt `_` und `%` ihre Bedeutung als Platzhalter – in E-Mail-Adressen kommen sie vor. */
const woertlich = (text: string) => text.replace(/[\\%_]/g, "\\$&");
