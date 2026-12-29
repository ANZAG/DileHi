import { anmeldung } from "../_shared/authz.ts";
import { buchWartet, type Buchabgabe } from "../_shared/buchabgabe.ts";
import { corsHeaders } from "../_shared/http.ts";

/**
 * Stösst die GitHub-Action „Quellen nachbearbeiten“ sofort an, wenn der
 * Scanner einen Auftrag hinterlegt hat (PDF eines Buches
 * bauen, Seiten ersetzen, Text lesen).
 * Geplante Läufe startet GitHub oft erst Stunden zu spät; der Zeitplan in
 * quellen.yml bleibt nur der Rückhalt.
 *
 * POST ohne Inhalt → { angestossen: boolean, grund? }. Nur für Mitglieder.
 *
 * Braucht die Geheimnisse GITHUB_ACTIONS_TOKEN (fein abgestufter Schlüssel,
 * nur dieses Repository, Recht „Actions: Read and write“) und GITHUB_REPO
 * („Besitzer/Name“). Fehlen sie, geschieht nichts – dann holt der Zeitplan
 * die Aufträge ab.
 */

const WORKFLOW = "quellen.yml";

const antwort = (status: number, daten: unknown) =>
  new Response(JSON.stringify(daten), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return antwort(405, { error: "Nur POST." });

  const wer = await anmeldung(req);
  if (!wer) return antwort(401, { error: "Nicht angemeldet." });
  const { data: mitglied } = await wer.admin.rpc("is_member", { _user_id: wer.user.id });
  if (mitglied !== true) return antwort(403, { error: "Nur für Mitglieder." });

  const token = Deno.env.get("GITHUB_ACTIONS_TOKEN");
  const repo = Deno.env.get("GITHUB_REPO");
  if (!token || !repo) return antwort(200, { angestossen: false, grund: "nicht eingerichtet" });

  // Ohne Auftrag kein Lauf: Sonst liesse sich die Action beliebig oft starten.
  const [seiten, text, buecher] = await Promise.all([
    wer.admin.from("source_page_jobs").select("id", { count: "exact", head: true }).is("error", null),
    wer.admin.from("source_text_jobs").select("file_key", { count: "exact", head: true }).is("tried_at", null),
    wer.admin.from("scan_projects").select("finish_requested_at, finish_failed_at").not("finish_requested_at", "is", null),
  ]);
  const wartet = (seiten.count ?? 0) + (text.count ?? 0) > 0 || ((buecher.data ?? []) as Buchabgabe[]).some(buchWartet);
  if (!wartet) return antwort(200, { angestossen: false, grund: "kein Auftrag" });

  const github = (pfad: string, init: RequestInit = {}) =>
    fetch(`https://api.github.com/repos/${repo}/actions/workflows/${WORKFLOW}${pfad}`, {
      ...init,
      headers: { Authorization: `Bearer ${token}`, Accept: "application/vnd.github+json", "X-GitHub-Api-Version": "2022-11-28", "User-Agent": "DING-Vereinsprogramm" },
      signal: AbortSignal.timeout(8000),
    });

  // Wartet schon ein Lauf auf seinen Start, nimmt er den neuen Auftrag mit.
  // Ein laufender nicht: Er hat seine Aufträge schon gelesen.
  const wartend = await github("/runs?status=queued&per_page=1");
  if (wartend.ok && ((await wartend.json()).total_count ?? 0) > 0) return antwort(200, { angestossen: false, grund: "wartet schon" });

  const r = await github("/dispatches", { method: "POST", body: JSON.stringify({ ref: "main", inputs: { modus: "auftraege" } }) });
  if (!r.ok) {
    console.error(`GitHub ${r.status}: ${await r.text()}`);
    return antwort(200, { angestossen: false, grund: `GitHub ${r.status}` });
  }
  return antwort(200, { angestossen: true });
});
