import { dienstzugang, type SupabaseClient } from "../_shared/datenbank.ts";
import { marke, type Marke } from "../_shared/einstellungen.ts";
import { Abweisung, bediene, json } from "../_shared/http.ts";
import { calendarTimeZone } from "../_shared/ical.ts";
import { absenderAdresse, anfrageErlaubt } from "../_shared/konto.ts";
import { seitenAdresse, sendeMail } from "../_shared/mail.ts";
import { escapeHtml } from "../_shared/text.ts";
import { angabenTabelle, baueMail, knopfHtml } from "../_shared/vorlagen.ts";

/**
 * Bestätigt die Anmeldung zu einer Veranstaltung per Mail.
 *
 * Nur das Bearbeitungstoken einer echten Anmeldung löst eine Mail aus; ihr
 * Inhalt kommt allein aus der Datenbank.
 */
bediene("confirm-registration", async (req) => {
  const { editToken } = await req.json().catch(() => ({}));
  if (typeof editToken !== "string" || editToken.length < 16) throw new Abweisung("Ungültige Anfrage", 400);

  const admin = dienstzugang();
  // Wer sein Token kennt, könnte sich sonst beliebig viele Mails schicken lassen.
  if (!(await anfrageErlaubt(admin, "anmeldung-mail", absenderAdresse(req), 20))) {
    throw new Abweisung("Zu viele Anfragen in kurzer Zeit – bitte später noch einmal versuchen", 429);
  }

  const { antwort, form, event } = await ladeAnmeldung(admin, editToken);
  const m = await marke();
  const adresse = `${await seitenAdresse()}/anmeldung/${form.public_token}?edit=${encodeURIComponent(editToken)}`;
  const { betreff, html } = await baueMail(
    "veranstaltung_anmeldung",
    { name: antwort.respondent_name ?? "", veranstaltung: event.title },
    {
      // Erzeugte Blöcke, kein Text zum Umformulieren – sie stehen als
      // {{block}} in der Vorlage.
      block: [
        angabenTabelle([["Datum", escapeHtml(zeitraum(event))], ["Ort", escapeHtml(event.location ?? "")]]),
        form.public_token ? bearbeiten(adresse, m) : "",
        gruppe(form.settings ?? {}),
      ].join(""),
    },
  );
  await sendeMail(antwort.respondent_email, betreff, html);
  return json({ success: true });
}, { oeffentlich: true });

interface Termin { title: string; start_date: string; end_date: string | null; location: string | null }

async function ladeAnmeldung(admin: SupabaseClient, editToken: string) {
  const { data, error } = await admin
    .from("event_form_responses")
    .select("respondent_name, respondent_email, form_id")
    .eq("edit_token", editToken)
    .maybeSingle();
  if (error) throw error;
  if (!data?.respondent_email) throw new Abweisung("Anmeldung nicht gefunden", 404);

  const { data: form, error: formFehler } = await admin
    .from("event_forms").select("public_token, settings, event_id").eq("id", data.form_id).maybeSingle();
  if (formFehler) throw formFehler;
  const { data: event, error: terminFehler } = await admin
    .from("events").select("title, start_date, end_date, location").eq("id", form?.event_id).maybeSingle();
  if (terminFehler) throw terminFehler;
  if (!form || !event) throw new Abweisung("Veranstaltung nicht gefunden", 404);

  return {
    antwort: data as { respondent_name: string | null; respondent_email: string },
    form: form as { public_token: string | null; settings: Record<string, unknown> | null },
    event: event as Termin,
  };
}

function zeitraum({ start_date, end_date }: Termin): string {
  const tag = (iso: string) => new Date(iso).toLocaleDateString("de-DE", {
    day: "numeric", month: "long", year: "numeric", timeZone: calendarTimeZone(),
  });
  return [...new Set([start_date, end_date].filter((d) => d !== null).map(tag))].join(" – ");
}

/** Ein farbiger Kasten. Es sind Ampelfarben; nur der Knopf darin trägt die Vereinsfarbe. */
function kasten({ grund, rand, titel, text }: { grund: string; rand: string; titel: string; text: string }, inhalt: string): string {
  return `
    <div style="margin-top: 24px; padding: 16px; background: ${grund}; border: 1px solid ${rand}; border-radius: 8px; text-align: center; color: #44403c;">
      <p style="margin: 0 0 8px; font-weight: 600; font-size: 14px;">${titel}</p>
      <p style="margin: 0 0 12px; font-size: 13px;">${text}</p>
      ${inhalt}
    </div>`;
}

const bearbeiten = (adresse: string, m: Marke) => kasten({
  grund: "#fefce8", rand: "#fde68a", titel: "Anmeldung bearbeiten",
  text: "Du kannst deine Anmeldung bis zum Anmeldeschluss jederzeit ändern.",
}, knopfHtml(adresse, "Anmeldung bearbeiten", m));

function gruppe(settings: Record<string, unknown>): string {
  // whatsapp_link bleibt lesbar, damit bestehende Formulare ihren Link behalten.
  const link = settings.group_link ?? settings.whatsapp_link;
  if (typeof link !== "string" || !/^https:\/\//.test(link.trim())) return "";
  return kasten({
    grund: "#f0fdf4", rand: "#bbf7d0", titel: "Gruppe zur Absprache",
    text: "Tritt der Gruppe zu dieser Veranstaltung bei, um auf dem Laufenden zu bleiben.",
  }, `<a href="${escapeHtml(link.trim())}" style="color: #166534; font-size: 13px; text-decoration: underline;">Gruppe öffnen →</a>`);
}
