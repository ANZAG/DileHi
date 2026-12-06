import { sendeMail, seitenAdresse } from "../_shared/mail.ts";
import { baueMail } from "../_shared/vorlagen.ts";
import { anmeldung, requirePermission, requireValidRole, zusatzrollen } from "../_shared/authz.ts";
import { corsHeaders } from "../_shared/http.ts";

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const wer = await anmeldung(req);
    if (!wer) throw new Error("Nicht authentifiziert");
    const { user, admin: adminClient } = wer;

    await requirePermission(
      adminClient,
      user.id,
      "members.manage",
      "Keine Berechtigung, Mitglieder zu verwalten"
    );

    const body = await req.json();
    const { action, userId, displayName, role, email, entryDate, exitDate, isActive } = body;

    if (action === "get_emails") {
      // listUsers seitenweise statt getUserById je Mitglied: eine Anfrage
      // statt einer Runde pro Person.
      const userIds: string[] = body.userIds || [];
      const gesucht = new Set(userIds);
      const result: Record<string, string> = {};

      const PRO_SEITE = 1000;
      // Obergrenze nur als Reissleine gegen eine Endlosschleife.
      for (let seite = 1; seite <= 20; seite++) {
        const { data, error } = await adminClient.auth.admin.listUsers({
          page: seite,
          perPage: PRO_SEITE,
        });
        if (error) throw error;

        const users = data?.users ?? [];
        for (const u of users) {
          // Leere Liste heisst „alle", damit das Ergebnis nicht stillschweigend leer ist.
          if (u.email && (gesucht.size === 0 || gesucht.has(u.id))) result[u.id] = u.email;
        }
        if (users.length < PRO_SEITE) break;
      }

      return new Response(JSON.stringify(result), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    if (action === "update_profile") {
      if (!userId) throw new Error("userId erforderlich");
      if (displayName) {
        await adminClient.from("profiles").update({ display_name: displayName }).eq("id", userId);
      }
      if (email) {
        const { error } = await adminClient.auth.admin.updateUserById(userId, { email });
        if (error) throw error;
      }
      return new Response(JSON.stringify({ success: true }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    if (action === "update_membership") {
      if (!userId) throw new Error("userId erforderlich");
      const updates: Record<string, any> = {};
      if (entryDate !== undefined) updates.entry_date = entryDate;
      if (exitDate !== undefined) updates.exit_date = exitDate;
      if (isActive !== undefined) updates.is_active = isActive;
      if (Object.keys(updates).length > 0) {
        const { error } = await adminClient.from("profiles").update(updates).eq("id", userId);
        if (error) throw error;
      }
      // Deaktivierte Mitglieder sperren, damit sie sich nicht anmelden können.
      if (isActive === false) {
        try {
          await adminClient.auth.admin.updateUserById(userId, { ban_duration: "876000h" });
        } catch (e) {
          console.error("ban_user failed:", e);
        }
      } else if (isActive === true) {
        try {
          await adminClient.auth.admin.updateUserById(userId, { ban_duration: "none" });
        } catch (e) {
          console.error("unban_user failed:", e);
        }
      }
      return new Response(JSON.stringify({ success: true }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    if (action === "update_role") {
      if (!userId || !role) throw new Error("userId und role erforderlich");
      await requireValidRole(adminClient, role);
      // Nur die Hauptrolle wechselt; eine Zusatzrolle bleibt beim Mitglied.
      const zusatz = await zusatzrollen(adminClient);
      let alteRollen = adminClient.from("user_roles").delete().eq("user_id", userId);
      if (zusatz.length > 0) alteRollen = alteRollen.not("role", "in", `(${zusatz.join(",")})`);
      const { error: loeschFehler } = await alteRollen;
      if (loeschFehler) throw loeschFehler;
      const { error } = await adminClient.from("user_roles").insert({ user_id: userId, role });
      if (error) throw error;
      return new Response(JSON.stringify({ success: true }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    if (action === "set_addon") {
      // Technik zuschalten heisst Rechte vergeben – das darf nur, wer Rechte verwaltet.
      await requirePermission(adminClient, user.id, "roles.manage", "Keine Berechtigung, Zusatzrollen zu vergeben");
      const granted: unknown = body.granted;
      if (!userId || !role || typeof granted !== "boolean") throw new Error("userId, role und granted erforderlich");
      if (!(await zusatzrollen(adminClient)).includes(role)) throw new Error(`Keine Zusatzrolle: ${role}`);
      const { data: hauptrolle } = await adminClient
        .from("user_roles").select("role").eq("user_id", userId).neq("role", role).limit(1);
      // Ohne Hauptrolle ist das Konto gesperrt; eine Zusatzrolle allein
      // öffnete den Mitgliederbereich durch die Hintertür.
      if (granted && (hauptrolle ?? []).length === 0) throw new Error("Das Mitglied hat keine Hauptrolle.");
      const { error } = granted
        ? await adminClient.from("user_roles").upsert({ user_id: userId, role }, { onConflict: "user_id,role", ignoreDuplicates: true })
        : await adminClient.from("user_roles").delete().eq("user_id", userId).eq("role", role);
      if (error) throw error;
      return new Response(JSON.stringify({ success: true }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    if (action === "reset_password") {
      if (!userId) throw new Error("userId erforderlich");
      const { data: userData, error: userError } = await adminClient.auth.admin.getUserById(userId);
      if (userError || !userData?.user?.email) throw new Error("Benutzer nicht gefunden");

      const origin = await seitenAdresse();
      const { data: linkData, error: linkError } = await adminClient.auth.admin.generateLink({
        type: "recovery",
        email: userData.user.email,
        options: {
          redirectTo: `${origin}/passwort-zuruecksetzen`,
        },
      });
      if (linkError) throw linkError;

      const tokenHash = linkData.properties?.hashed_token;
      const resetUrl = `${origin}/passwort-zuruecksetzen?token_hash=${tokenHash}&type=recovery`;

      const { betreff, html } = await baueMail(
        "passwort_zurueckgesetzt", {}, { knopfZiel: resetUrl }
      );

      try {
        await sendeMail(userData.user.email, betreff, html);
      } catch (emailError) {
        console.error("Email sending failed:", emailError);
      }

      return new Response(JSON.stringify({ success: true, email: userData.user.email }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    if (action === "delete_user") {
      const reassignToUserId = body.reassignToUserId;
      if (!userId || !reassignToUserId) throw new Error("userId und reassignToUserId erforderlich");

      const tablesToReassign = [
        { table: "announcements", column: "created_by" },
        { table: "announcement_replies", column: "created_by" },
        { table: "sources", column: "created_by" },
        { table: "source_folders", column: "created_by" },
        { table: "events", column: "created_by" },
        { table: "documents", column: "uploaded_by" },
        { table: "gallery_images", column: "created_by" },
        { table: "epoch_sources", column: "created_by" },
        { table: "election_groups", column: "created_by" },
        { table: "elections", column: "created_by" },
      ];

      for (const { table, column } of tablesToReassign) {
        await adminClient
          .from(table)
          .update({ [column]: reassignToUserId })
          .eq(column, userId);
      }

      // Persönliche Daten werden nicht übertragen, sondern gelöscht.
      await adminClient.from("event_attendees").delete().eq("user_id", userId);
      await adminClient.from("votes").delete().eq("voter_id", userId);
      await adminClient.from("group_members").delete().eq("user_id", userId);
      await adminClient.from("membership_files").delete().eq("user_id", userId);
      await adminClient.from("contributions").delete().eq("user_id", userId);

      // Auch Anträge, die nur über die E-Mail-Adresse zuzuordnen sind.
      await adminClient.from("membership_applications").delete().eq("created_user_id", userId);
      try {
        const { data: u } = await adminClient.auth.admin.getUserById(userId);
        const email = u?.user?.email;
        if (email) {
          await adminClient
            .from("membership_applications")
            .delete()
            .ilike("email", email);
        }
      } catch (e) {
        console.error("application cleanup by email failed:", e);
      }

      await adminClient.from("user_roles").delete().eq("user_id", userId);

      await adminClient.from("profiles").delete().eq("id", userId);

      const { error: deleteErr } = await adminClient.auth.admin.deleteUser(userId);
      if (deleteErr) throw deleteErr;

      return new Response(JSON.stringify({ success: true }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    throw new Error("Unbekannte Aktion");
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : "Unbekannter Fehler";
    return new Response(JSON.stringify({ error: message }), {
      status: 400,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
