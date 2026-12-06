import webpush from "npm:web-push@3";
import { seitenAdresse, vereinsAdresse } from "../_shared/mail.ts";
import { corsHeaders } from "../_shared/http.ts";
import { anmeldung } from "../_shared/authz.ts";

/**
 * Push-Meldungen für Forumsbeiträge.
 *
 * Vom Browser des Verfassers ausgelöst, nicht von einem Datenbank-Trigger:
 * Der bräuchte pg_net, und das steht in dieser Umgebung nicht zur Verfügung.
 * Fällt der Aufruf aus, ist nichts verloren – Glocke und Abendmail haben die
 * Benachrichtigung schon.
 *
 * Gegen Missbrauch: nur zu einem eigenen Beitrag, der jünger als eine Minute ist.
 */

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  const publicKey = Deno.env.get("VAPID_PUBLIC_KEY");
  const privateKey = Deno.env.get("VAPID_PRIVATE_KEY");
  // Der Push-Dienst verlangt eine Kontaktadresse des Absenders.
  const subject = Deno.env.get("VAPID_SUBJECT")
    ?? `mailto:${await vereinsAdresse()}`;

  // Den öffentlichen Schlüssel braucht der Browser zum Anmelden; hier
  // ausgeliefert, muss er nicht in den Build.
  if (req.method === "GET") {
    if (!publicKey) return json({ error: "VAPID_PUBLIC_KEY fehlt" }, 500);
    return json({ publicKey });
  }

  if (!publicKey || !privateKey) {
    return json({ error: "VAPID-Schlüssel nicht hinterlegt" }, 500);
  }

  const wer = await anmeldung(req);
  if (!wer) return json({ error: "Nicht angemeldet" }, 401);
  const { user, admin } = wer;

  const { postId } = await req.json().catch(() => ({ postId: null }));
  if (!postId) return json({ error: "postId fehlt" }, 400);

  const { data: post } = await admin
    .from("forum_posts")
    .select("id, thread_id, created_by, created_at")
    .eq("id", postId)
    .maybeSingle();

  if (!post) return json({ error: "Beitrag nicht gefunden" }, 404);
  if (post.created_by !== user.id) return json({ error: "Nicht der Verfasser" }, 403);
  if (Date.now() - new Date(post.created_at as string).getTime() > 60_000) {
    return json({ error: "Beitrag zu alt" }, 400);
  }

  const { data: thread } = await admin
    .from("forum_threads")
    .select("id, title")
    .eq("id", post.thread_id)
    .maybeSingle();

  const { data: profile } = await admin
    .from("profiles").select("display_name").eq("id", user.id).maybeSingle();

  const { data: targets, error } = await admin.rpc("push_targets_for_thread", {
    _thread_id: post.thread_id,
    _exclude: user.id,
  });
  if (error) return json({ error: error.message }, 500);

  webpush.setVapidDetails(subject, publicKey, privateKey);

  const siteUrl = await seitenAdresse();
  const payload = JSON.stringify({
    title: `${profile?.display_name || "Ein Mitglied"} hat geantwortet`,
    body: thread?.title ?? "Neuer Beitrag im Forum",
    url: `${siteUrl}/intern/forum/thema/${post.thread_id}`,
    tag: `thread-${post.thread_id}`,
  });

  const rows = (targets ?? []) as { endpoint: string; p256dh: string; auth: string }[];
  let sent = 0;
  let removed = 0;

  await Promise.all(
    rows.map(async (t) => {
      try {
        await webpush.sendNotification(
          { endpoint: t.endpoint, keys: { p256dh: t.p256dh, auth: t.auth } },
          payload,
          { TTL: 24 * 60 * 60 }
        );
        sent++;
      } catch (err) {
        // 404/410 heisst: Das Geraet gibt es nicht mehr. Alles andere kann
        // voruebergehend sein, deshalb nur zaehlen.
        const status = (err as { statusCode?: number }).statusCode;
        const gone = status === 404 || status === 410;
        if (gone) removed++;
        await admin.rpc("push_mark_failure", { _endpoint: t.endpoint, _gone: gone });
      }
    })
  );

  return json({ geraete: rows.length, versendet: sent, entfernt: removed });
});
