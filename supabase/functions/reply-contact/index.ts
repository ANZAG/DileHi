import { angemeldet, requirePermission, rollenname } from "../_shared/authz.ts";
import { Abweisung, bediene, json } from "../_shared/http.ts";
import { sendeMail } from "../_shared/mail.ts";
import { escapeHtml } from "../_shared/text.ts";
import { baueMail } from "../_shared/vorlagen.ts";

/** Beantwortet eine Kontaktanfrage per Mail und legt die Antwort bei der Anfrage ab. */
bediene("reply-contact", async (req) => {
  const { user, alsNutzer, admin } = await angemeldet(req);
  await requirePermission(admin, user.id, "contacts.reply", "Keine Berechtigung");

  const { to, name, message, contact_message_id } = await req.json();
  if (!to || !message) throw new Abweisung("Empfänger und Nachricht erforderlich", 400);

  const [{ data: profil }, { data: rolle }] = await Promise.all([
    alsNutzer.from("profiles").select("display_name").eq("id", user.id).maybeSingle(),
    alsNutzer.from("user_roles").select("role").eq("user_id", user.id).limit(1).maybeSingle(),
  ]);

  const { betreff, html } = await baueMail(
    "kontakt_antwort",
    // Der Name traegt sein Leerzeichen selbst – ohne Namen bleibt es bei
    // „Guten Tag," und nicht „Guten Tag ,".
    { anrede: name ? ` ${name}` : "" },
    {
      block: `<p style="margin: 0 0 20px; white-space: pre-wrap; line-height: 1.7;">${escapeHtml(message)}</p>`,
      unterschrift: {
        name: profil?.display_name || user.email?.split("@")[0] || "Vorstand",
        amt: rolle ? await rollenname(admin, rolle.role) : undefined,
      },
    },
  );
  await sendeMail(to, betreff, html);

  if (contact_message_id) {
    const { error } = await alsNutzer.from("contact_replies").insert({
      contact_message_id,
      replied_by: user.id,
      message: message.trim(),
    });
    // Die Mail ist raus. Ein Fehler als Antwort verleitete dazu, sie noch einmal zu schicken.
    if (error) console.error("reply-contact: Antwort nicht abgelegt:", error.message);
  }
  return json({ success: true });
});
