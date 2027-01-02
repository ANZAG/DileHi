import { Abweisung, bediene } from "../_shared/http.ts";
import { dienstzugang } from "../_shared/datenbank.ts";
import { ICAL_SPALTEN, kalenderAntwort } from "../_shared/ical.ts";

/**
 * Persönlicher Kalender: enthält nur Termine, denen das Mitglied zugesagt hat.
 *
 * Zugriff über den geheimen calendar_token, damit Kalenderprogramme ohne Login
 * abonnieren können. Der Pfad darf ein .ics-Suffix tragen (siehe events-ical).
 */
bediene("events-personal-ical", async (req) => {
  const token = new URL(req.url).searchParams.get("token");
  if (!token) throw new Abweisung("Token required", 400);

  const admin = dienstzugang();
  const { data: profil } = await admin.from("profiles").select("id").eq("calendar_token", token).maybeSingle();
  if (!profil) throw new Abweisung("Invalid token");

  const { data: zusagen, error } = await admin.from("event_attendees").select("event_id")
    .eq("user_id", profil.id).eq("status", "attending");
  if (error) throw error;
  const { data: termine, error: terminFehler } = await admin
    .from("events").select(ICAL_SPALTEN).in("id", zusagen.map((z) => z.event_id)).order("start_date");
  if (terminFehler) throw terminFehler;

  return kalenderAntwort(termine ?? [], {
    name: Deno.env.get("CALENDAR_NAME_PERSONAL") || `${Deno.env.get("ORG_NAME") || "Verein"} – Meine Termine`,
    description: "Veranstaltungen, denen du zugesagt hast",
    filename: "meine-termine.ics",
  });
}, { oeffentlich: true });
