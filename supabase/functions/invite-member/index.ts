import {
  angemeldet, hauptrolleSetzen, requireAssignableRole, requireManageableMember, requirePermission, rollenname,
} from "../_shared/authz.ts";
import type { SupabaseClient } from "../_shared/datenbank.ts";
import { Abweisung, bediene, fehlertext, json } from "../_shared/http.ts";
import { heuteInDeutschland, kontoZurAdresse, passwortLink } from "../_shared/konto.ts";
import { sendeMail, vereinsAdresse } from "../_shared/mail.ts";
import { baueMail } from "../_shared/vorlagen.ts";
import { type Antrag, antragPdf, vorstand } from "./antragPdf.ts";

/** Nimmt jemanden auf: Konto und Rolle, mit Antrag auch Profil und PDF, dazu die Mails. */
bediene("invite-member", async (req) => {
  const { user, admin } = await angemeldet(req);
  await requirePermission(admin, user.id, "members.manage", "Keine Berechtigung, Mitglieder einzuladen");

  const { email, role, applicationId } = await req.json();
  if (!email || !role) throw new Abweisung("E-Mail und Rolle erforderlich", 400);
  await requireAssignableRole(admin, user.id, role);

  const antrag = applicationId ? await ladeAntrag(admin, applicationId) : null;
  const vorhanden = await kontoZurAdresse(admin, email);
  if (vorhanden) await requireManageableMember(admin, user.id, vorhanden.id);

  const einladung = vorhanden
    ? null
    : await passwortLink(admin, "invite", email, { name: antrag ? vollerName(antrag) : undefined });
  const userId = vorhanden?.id ?? einladung!.userId;
  await hauptrolleSetzen(admin, userId, role);

  if (antrag) await aufnehmen(admin, antrag, userId, user.id);

  // Die Antwort sagt, ob die Einladung rausging, und enthält sonst den Link:
  // Eine frische Installation hat oft noch keinen Mailversand, und der Link
  // gilt nur einmal.
  const mailFehler = einladung ? await einladen(admin, email, role, einladung.link) : null;
  const mailVersandt = einladung !== null && mailFehler === null;
  await willkommenHeissen(admin, email, antrag?.first_name?.trim() || email.split("@")[0]);

  return json({
    success: true,
    userId,
    neu: einladung !== null,
    mailVersandt,
    mailFehler,
    einladung: mailVersandt ? null : einladung?.link ?? null,
  });
});

const vollerName = (a: Antrag) => `${a.first_name} ${a.last_name}`;

async function ladeAntrag(admin: SupabaseClient, id: string): Promise<Antrag> {
  const { data, error } = await admin.from("membership_applications").select("*").eq("id", id).maybeSingle();
  if (error) throw error;
  if (!data) throw new Abweisung("Diesen Antrag gibt es nicht mehr.", 404);
  return data as Antrag;
}

/** Füllt das Profil aus dem Antrag und legt ihn als PDF beim Mitglied ab. */
async function aufnehmen(admin: SupabaseClient, antrag: Antrag, userId: string, aufnehmender: string): Promise<void> {
  const { error } = await admin.from("profiles").update({
    display_name: vollerName(antrag),
    salutation: antrag.salutation,
    first_name: antrag.first_name,
    last_name: antrag.last_name,
    phone: antrag.phone,
    birthdate: antrag.birthdate,
    street: antrag.street,
    zip: antrag.zip,
    city: antrag.city,
    membership_type: antrag.membership_type,
    contribution_interval: antrag.contribution_interval,
    entry_date: heuteInDeutschland(),
    is_active: true,
    exit_date: null,
  }).eq("id", userId);
  if (error) throw error;

  try {
    await pdfAblegen(admin, antrag, userId, aufnehmender);
  } catch (fehler) {
    // Der Antrag selbst bleibt in der Datenbank – ein fehlendes PDF soll keine Aufnahme verhindern.
    console.error("invite-member: Antrag nicht als PDF abgelegt:", fehler);
  }

  const { error: antragsFehler } = await admin
    .from("membership_applications").update({ created_user_id: userId }).eq("id", antrag.id);
  if (antragsFehler) throw antragsFehler;
}

async function pdfAblegen(admin: SupabaseClient, antrag: Antrag, userId: string, aufnehmender: string): Promise<void> {
  const name = `Mitgliedsantrag_${antrag.last_name}_${antrag.first_name}.pdf`.replace(/[^a-zA-Z0-9._-]/g, "_");
  const pfad = `membership/${userId}/${Date.now()}_${name}`;
  const { error } = await admin.storage
    .from("internal-files")
    .upload(pfad, await antragPdf(admin, antrag), { contentType: "application/pdf", upsert: true });
  if (error) throw error;
  const { error: eintragsFehler } = await admin
    .from("membership_files").insert({ user_id: userId, name, storage_path: pfad, uploaded_by: aufnehmender });
  if (eintragsFehler) throw eintragsFehler;
}

/** Schickt die Einladung. Gibt den Grund zurück, wenn sie nicht rausging. */
async function einladen(admin: SupabaseClient, email: string, role: string, link: string): Promise<string | null> {
  try {
    const { betreff, html } = await baueMail("einladung", { rolle: await rollenname(admin, role) }, { knopfZiel: link });
    await sendeMail(email, betreff, html);
    return null;
  } catch (fehler) {
    console.error("invite-member: Einladung nicht verschickt:", fehler);
    return fehlertext(fehler);
  }
}

/** Willkommensmail mit Kopie an den Vorstand. Scheitert sie, bleibt die Aufnahme trotzdem gültig. */
async function willkommenHeissen(admin: SupabaseClient, email: string, vorname: string): Promise<void> {
  try {
    const unterzeichner = (await vorstand(admin)).find((a) => a.name);
    const { betreff, html } = await baueMail(
      "willkommen",
      { vorname },
      { unterschrift: { name: unterzeichner?.name || "Der Vorstand", amt: unterzeichner?.label } },
    );
    await sendeMail(email, betreff, html, { bcc: await vereinsAdresse() });
  } catch (fehler) {
    console.error("invite-member: Willkommensmail nicht verschickt:", fehler);
  }
}
