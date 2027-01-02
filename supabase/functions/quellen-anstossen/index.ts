import { angemeldet, requireMember } from "../_shared/authz.ts";
import { buchWartet, type Buchabgabe } from "../_shared/buchabgabe.ts";
import { stosseAn } from "../_shared/githubAction.ts";
import { Abweisung, bediene, json } from "../_shared/http.ts";

/**
 * Stösst die GitHub-Action „Quellen nachbearbeiten“ sofort an, wenn der
 * Scanner einen Auftrag hinterlegt hat (PDF eines Buches
 * bauen, Seiten ersetzen, Text lesen).
 * Geplante Läufe startet GitHub oft erst Stunden zu spät; der Zeitplan in
 * quellen.yml bleibt nur der Rückhalt.
 *
 * POST ohne Inhalt → { angestossen: boolean, grund? }. Nur für Mitglieder.
 *
 * Ohne die Geheimnisse aus githubAction.ts geschieht nichts – dann holt der
 * Zeitplan die Aufträge ab.
 */

bediene("quellen-anstossen", async (req) => {
  if (req.method !== "POST") throw new Abweisung("Nur POST.", 405);
  const wer = await angemeldet(req);
  await requireMember(wer);

  // Ohne Auftrag kein Lauf: Sonst liesse sich die Action beliebig oft starten.
  const [seiten, text, buecher] = await Promise.all([
    wer.admin.from("source_page_jobs").select("id", { count: "exact", head: true }).is("error", null),
    wer.admin.from("source_text_jobs").select("file_key", { count: "exact", head: true }).is("tried_at", null),
    wer.admin.from("scan_projects").select("finish_requested_at, finish_failed_at").not("finish_requested_at", "is", null),
  ]);
  const wartet = (seiten.count ?? 0) + (text.count ?? 0) > 0 || ((buecher.data ?? []) as Buchabgabe[]).some(buchWartet);
  if (!wartet) return json({ angestossen: false, grund: "kein Auftrag" });

  return json(await stosseAn("quellen.yml", { modus: "auftraege" }));
});
