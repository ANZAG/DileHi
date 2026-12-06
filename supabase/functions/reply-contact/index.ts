import { sendeMail } from "../_shared/mail.ts";
import { baueMail, escapeHtml } from "../_shared/vorlagen.ts";
import { corsHeaders } from "../_shared/http.ts";
import { anmeldung, requirePermission } from "../_shared/authz.ts";

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const wer = await anmeldung(req);
    if (!wer) throw new Error("Nicht authentifiziert");
    // Weiter im Namen des Aufrufers: Profil und Rolle liest er nach den
    // Regeln der Datenbank.
    const { user, alsNutzer: supabase, admin } = wer;
    await requirePermission(admin, user.id, "contacts.reply", "Keine Berechtigung");

    const { to, name, message, contact_message_id } = await req.json();
    if (!to || !message) throw new Error("Empfänger und Nachricht erforderlich");

    // Fetch sender profile and role for signature
    const { data: profile } = await supabase
      .from("profiles")
      .select("display_name")
      .eq("id", user.id)
      .single();

    const { data: roleData } = await supabase
      .from("user_roles")
      .select("role")
      .eq("user_id", user.id)
      .limit(1)
      .single();

    const senderName = profile?.display_name || user.email?.split("@")[0] || "Vorstand";

    // Anzeigename des Amts aus dem Rollenkatalog, nicht der Rollenschluessel.
    const { data: roleRow } = roleData?.role
      ? await supabase.from("role_catalog").select("label").eq("key", roleData.role).maybeSingle()
      : { data: null };
    const senderRole = (roleRow as { label?: string } | null)?.label
      || roleData?.role
      || undefined;

    const block =
      `<p style="margin: 0 0 20px; white-space: pre-wrap; line-height: 1.7;">${escapeHtml(message)}</p>`;

    const { betreff, html } = await baueMail(
      "kontakt_antwort",
      // Der Name traegt sein Leerzeichen selbst – ohne Namen bleibt es bei
      // „Guten Tag," und nicht „Guten Tag ,".
      { anrede: name ? ` ${name}` : "" },
      { block, unterschrift: { name: senderName, amt: senderRole } }
    );

    await sendeMail(to, betreff, html);

    // Save reply to database
    if (contact_message_id) {
      await supabase.from("contact_replies").insert({
        contact_message_id,
        replied_by: user.id,
        message: message.trim(),
      });
    }

    return new Response(JSON.stringify({ success: true }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : "Unbekannter Fehler";
    console.error("reply-contact error:", msg);
    return new Response(JSON.stringify({ success: false, error: msg }), {
      status: 400,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
