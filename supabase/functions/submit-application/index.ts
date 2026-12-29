import { z } from "npm:zod@3";
import { beitragsangaben } from "../_shared/beitrag.ts";
import { dienstzugang } from "../_shared/datenbank.ts";
import { Abweisung, bediene, json } from "../_shared/http.ts";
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
  membership_type: z.string().min(1).max(100),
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

bediene("submit-application", async (req) => {
  if (req.method !== "POST") throw new Abweisung("Method not allowed", 405);
  const { success, data } = BodySchema.safeParse(await req.json().catch(() => null));
  if (!success) throw new Abweisung("Bitte fülle alle Pflichtfelder korrekt aus.", 400);

  // Erfolg vortäuschen, damit Bots den Trick nicht lernen.
  if (data.website.trim()) return json({ ok: true });

  const gebraucht = data.rendered_at === undefined ? MIN_FILL_MS : Date.now() - data.rendered_at;
  if (gebraucht >= 0 && gebraucht < MIN_FILL_MS) throw new Abweisung("Bitte versuche es gleich noch einmal.", 429);

  const admin = dienstzugang();
  // Honigtopf und Mindestzeit hält nur einfache Bots auf; rendered_at kommt
  // vom Aufrufer selbst. Jeder Antrag landet beim Vorstand, also je Absender
  // nur wenige pro Stunde.
  if (!(await anfrageErlaubt(admin, "antrag", absenderAdresse(req), 5))) {
    throw new Abweisung("Zu viele Anträge in kurzer Zeit – bitte später noch einmal versuchen.", 429);
  }
  const { arten } = await beitragsangaben(admin);
  if (!arten.some((art) => art.key === data.membership_type)) {
    throw new Abweisung("Diese Art der Mitgliedschaft gibt es nicht. Bitte lade die Seite neu.", 400);
  }

  const { error } = await admin.from("membership_applications").insert({
    salutation: data.salutation || null,
    first_name: data.first_name,
    last_name: data.last_name,
    email: data.email.toLowerCase(),
    phone: data.phone?.trim() || null,
    birthdate: data.birthdate || null,
    street: data.street,
    zip: data.zip,
    city: data.city,
    membership_type: data.membership_type,
    contribution_interval: data.contribution_interval,
    statutes_accepted: data.statutes_accepted,
    data_processing_accepted: data.data_processing_accepted,
    extra: zusatzAngaben(data.extra),
    status: "pending",
  });
  if (error) throw error;
  return json({ ok: true });
}, { oeffentlich: true });
