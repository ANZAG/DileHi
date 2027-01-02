import { parseISO } from "date-fns";
import { ausJson } from "@/lib/json";
import type { Json } from "@/integrations/supabase/types";

/** Was ein Mitglied zu einem Termin gesagt hat. Ohne Eintrag fehlt die Antwort noch. */
export type Antwort = "attending" | "declined";

type Formular = { id: string; event_id: string; is_open: boolean; public_token: string | null; settings: Json };

/** Ob man sich gerade anmelden kann: Außerhalb seines Zeitfensters führt auch ein offenes Formular ins Leere. */
export function anmeldungOffen(form: Omit<Formular, "id" | "event_id"> | undefined, jetzt = new Date()): boolean {
  if (!form?.is_open || !form.public_token) return false;
  const { opens_at, closes_at } = ausJson<{ opens_at?: string | null; closes_at?: string | null } | null>(form.settings) ?? {};
  return (!opens_at || jetzt >= new Date(opens_at)) && (!closes_at || jetzt <= new Date(closes_at));
}

/**
 * Die kommenden Termine, zu denen die Antwort dieses Mitglieds fehlt.
 *
 * Ohne Formular genügt eine Zu- oder Absage. Mit Formular zählt die Anmeldung
 * oder eine Absage; solange man sich nicht anmelden kann, fehlt auch nichts.
 */
export function offeneAntworten<T extends { id: string; start_date: string }, F extends Formular>(
  { termine, teilnahmen, formulare, anmeldungen, userId }: {
    termine: T[];
    teilnahmen: { event_id: string; user_id: string; status: string }[];
    formulare: F[];
    /** Die eigenen Anmeldungen über Formulare. */
    anmeldungen: { form_id: string }[];
    userId: string | undefined;
  },
  jetzt = new Date(),
): { termin: T; form: F | undefined }[] {
  const meine = new Map(teilnahmen.filter((t) => t.user_id === userId).map((t) => [t.event_id, t.status]));
  const angemeldet = new Set(anmeldungen.map((a) => a.form_id));
  const formularZu = new Map(formulare.map((f) => [f.event_id, f]));
  return termine
    .map((termin) => ({ termin, form: formularZu.get(termin.id) }))
    .filter(({ termin, form }) => {
      if (parseISO(termin.start_date) <= jetzt || meine.get(termin.id) === "declined") return false;
      return form ? anmeldungOffen(form, jetzt) && !angemeldet.has(form.id) : !meine.has(termin.id);
    });
}
