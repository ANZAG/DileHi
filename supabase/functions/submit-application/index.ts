// Dieselbe Herkunft wie in _shared/konto.ts, sonst passen die Client-Typen nicht zusammen.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";
import { z } from "npm:zod@3";
import { absenderAdresse, anfrageErlaubt } from "../_shared/konto.ts";

// So lange braucht ein Mensch mindestens fürs Ausfüllen; wer schneller ist,
// ist fast sicher ein Bot.
const MIN_FILL_MS = 3000;

const BodySchema = z.object({
  // Honigtopf: muss leer bleiben, Bots füllen gern jedes Feld.
  website: z.string().optional().default(""),
  // Zeitpunkt (ms), zu dem das Formular angezeigt wurde.
  rendered_at: z.number().optional(),
  salutation: z.string().max(20).optional().nullable(),
  first_name: z.string().trim().min(1).max(100),
  last_name: z.string().trim().min(1).max(100),
  email: z.string().trim().email().max(255),
  phone: z.string().max(50).optional().nullable(),
  birthdate: z.string().max(20).optional().nullable(),
  street: z.string().trim().min(1).max(200),
  zip: z.string().trim().min(1).max(20),
  city: z.string().trim().min(1).max(120),
  membership_type: z.enum(["aktiv", "foerder"]),
  contribution_interval: z.enum(["jaehrlich", "halbjaehrlich"]),
  statutes_accepted: z.literal(true),
  data_processing_accepted: z.literal(true),
  // Muss hier stehen, sonst wirft zod das Feld stillschweigend weg. Den
  // Inhalt prüft zusatzAngaben().
  extra: z.unknown().optional(),
});

/**
 * Begrenzt die Antworten auf die frei zusammengestellten Zusatzfragen.
 *
 * Der Antrag ist oeffentlich: Ohne begrenzte Zahl, Laenge und nur einfache
 * Werte liesse sich die Tabelle ueber das Formular vollschreiben.
 */
function zusatzAngaben(roh: unknown): Record<string, { label: string; wert: unknown }> {
  if (!roh || typeof roh !== "object" || Array.isArray(roh)) return {};
  const kurz = (s: unknown) => String(s ?? "").slice(0, 500);
  const raus: Record<string, { label: string; wert: unknown }> = {};

  for (const [id, eintrag] of Object.entries(roh as Record<string, unknown>).slice(0, 50)) {
    if (!eintrag || typeof eintrag !== "object") continue;
    const { label, wert } = eintrag as { label?: unknown; wert?: unknown };
    if (wert === null || wert === undefined || wert === "") continue;
    raus[String(id).slice(0, 40)] = {
      label: kurz(label),
      wert: Array.isArray(wert)
        ? wert.slice(0, 30).map(kurz)
        : typeof wert === "boolean" || typeof wert === "number"
        ? wert
        : kurz(wert),
    };
  }
  return raus;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  if (req.method !== "POST") {
    return new Response(JSON.stringify({ error: "Method not allowed" }), {
      status: 405,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }

  try {
    const json = await req.json();
    const parsed = BodySchema.safeParse(json);
    if (!parsed.success) {
      return new Response(
        JSON.stringify({ error: "Bitte fülle alle Pflichtfelder korrekt aus." }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }
    const data = parsed.data;

    if (data.website && data.website.trim().length > 0) {
      // Erfolg vortäuschen, damit Bots den Trick nicht lernen.
      return new Response(JSON.stringify({ ok: true }), {
        status: 200,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    if (typeof data.rendered_at === "number") {
      const elapsed = Date.now() - data.rendered_at;
      if (elapsed >= 0 && elapsed < MIN_FILL_MS) {
        return new Response(
          JSON.stringify({ error: "Bitte versuche es gleich noch einmal." }),
          { status: 429, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }
    }

    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!
    );

    // Honigtopf und Mindestzeit hält nur einfache Bots auf; rendered_at kommt
    // vom Aufrufer selbst. Jeder Antrag landet beim Vorstand, also je Absender
    // nur wenige pro Stunde.
    if (!(await anfrageErlaubt(supabase, "antrag", absenderAdresse(req), 5))) {
      return new Response(
        JSON.stringify({ error: "Zu viele Anträge in kurzer Zeit – bitte später noch einmal versuchen." }),
        { status: 429, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const { error } = await supabase.from("membership_applications").insert({
      salutation: data.salutation || null,
      first_name: data.first_name.trim(),
      last_name: data.last_name.trim(),
      email: data.email.trim().toLowerCase(),
      phone: data.phone?.trim() || null,
      birthdate: data.birthdate || null,
      street: data.street.trim(),
      zip: data.zip.trim(),
      city: data.city.trim(),
      membership_type: data.membership_type,
      contribution_interval: data.contribution_interval,
      statutes_accepted: data.statutes_accepted,
      data_processing_accepted: data.data_processing_accepted,
      extra: zusatzAngaben(data.extra),
      status: "pending",
    });

    if (error) {
      console.error("Insert failed:", error);
      return new Response(
        JSON.stringify({ error: "Antrag konnte nicht gespeichert werden." }),
        { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    return new Response(JSON.stringify({ ok: true }), {
      status: 200,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (e) {
    console.error("Unexpected error:", e);
    return new Response(JSON.stringify({ error: "Unbekannter Fehler." }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
