import { angemeldet, requireMember } from "../_shared/authz.ts";
import { Abweisung, bediene, json } from "../_shared/http.ts";
import { anfrageErlaubt } from "../_shared/konto.ts";

/**
 * Sagt der Bücherwerkstatt, dass ein Antrag auf sie wartet: neu gestellt,
 * freigegeben, mit Anmerkungen zurück oder mit beantworteter Rückfrage.
 * Dafür startet die geplante Aufgabe im Claude-Projekt „Bücherwerkstatt“.
 *
 * POST { id } → { geweckt: boolean, grund? }. Nur für Mitglieder, die den
 * Antrag sehen dürfen.
 *
 * Braucht die Geheimnisse WERKSTATT_AUSLOESER_URL und
 * WERKSTATT_AUSLOESER_SCHLUESSEL (docs/buecherwerkstatt.md). Fehlen sie,
 * geschieht nichts: Die Aufgabe sieht ohnehin einmal am Tag nach.
 */

const IST_DRAN = ["requested", "waiting", "building", "revising"];
/** Der Auslöser nimmt je Aufgabe 30 Starts in der Stunde an. */
const JE_STUNDE = 10;

bediene("werkstatt-wecken", async (req) => {
  if (req.method !== "POST") throw new Abweisung("Nur POST.", 405);
  const wer = await angemeldet(req);
  await requireMember(wer);
  const { id } = await req.json().catch(() => ({}));
  if (typeof id !== "string" || !/^[0-9a-f-]{36}$/i.test(id)) throw new Abweisung("Es fehlt, um welchen Antrag es geht.", 400);

  const adresse = Deno.env.get("WERKSTATT_AUSLOESER_URL");
  const schluessel = Deno.env.get("WERKSTATT_AUSLOESER_SCHLUESSEL");
  if (!adresse || !schluessel) return json({ geweckt: false, grund: "nicht eingerichtet" });

  const { data, error } = await wer.alsNutzer.from("library_requests").select("id").eq("id", id).in("status", IST_DRAN).maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) return json({ geweckt: false, grund: "nichts zu tun" });
  if (!(await anfrageErlaubt(wer.admin, "werkstatt-wecken", wer.user.id, JE_STUNDE))) return json({ geweckt: false, grund: "zu oft" });

  // Nur die Kennung: Was Mitglieder schreiben, liest Claude über seinen eigenen Zugang als Material.
  const antwort = await fetch(adresse, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${schluessel}`,
      "Content-Type": "application/json",
      "anthropic-version": "2023-06-01",
      "anthropic-beta": "experimental-cc-routine-2026-04-01",
    },
    body: JSON.stringify({ text: `Antrag ${data.id}` }),
    signal: AbortSignal.timeout(8000),
  });
  if (!antwort.ok) {
    console.error(`Auslöser ${antwort.status}: ${await antwort.text()}`);
    return json({ geweckt: false, grund: `Auslöser ${antwort.status}` });
  }
  await antwort.body?.cancel();
  return json({ geweckt: true });
});
