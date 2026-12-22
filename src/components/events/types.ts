import type { useEvents } from "./useEvents";
export interface Event {
  id: string;
  title: string;
  description: string | null;
  location: string | null;
  start_date: string;
  end_date: string | null;
  all_day: boolean;
  is_public: boolean;
  /** Erscheint nach dem Termin auf der Website unter den Auftritten. */
  als_auftritt?: boolean;
  veranstalter?: string | null;
  veranstalter_url?: string | null;
  created_by: string;
  created_at: string;
}

/** Ob und mit welchem Gastgeber ein öffentlicher Termin als Auftritt gezeigt wird. */
export interface AuftrittAngaben {
  zeigen: boolean;
  veranstalter: string;
  veranstalterUrl: string;
}

export const KEIN_AUFTRITT: AuftrittAngaben = { zeigen: false, veranstalter: "", veranstalterUrl: "" };

/**
 * Die Spalten zu den Auftritts-Angaben. Ein interner Termin ist nie ein
 * Auftritt – sonst stünde er nach dem Abwählen von „Öffentlich“ trotzdem in
 * den Daten für die Website.
 */
export function auftrittSpalten(oeffentlich: boolean, a: AuftrittAngaben) {
  const zeigen = oeffentlich && a.zeigen;
  const adresse = a.veranstalterUrl.trim();
  return {
    als_auftritt: zeigen,
    veranstalter: a.veranstalter.trim() || null,
    // Wer „burgverein.de“ einträgt, meint die Website; die Datenbank nimmt
    // nur Adressen mit http(s).
    veranstalter_url: adresse ? (/^https?:\/\//i.test(adresse) ? adresse : `https://${adresse}`) : null,
  };
}

export interface Attendee {
  id: string;
  event_id: string;
  user_id: string;
  status: string;
  profiles?: { display_name: string } | null;
}

export interface SpanSegment {
  event: Event;
  isStart: boolean;
  isEnd: boolean;
  spanCols: number;
}

export type VisibilityFilter = "all" | "public" | "internal";

export const WEEKDAYS = ["Mo", "Di", "Mi", "Do", "Fr", "Sa", "So"];

/** Was Liste und Kalender-Dialog mit einem Termin anzeigen und tun können. */
export interface TerminAktionen {
  eventAttendees: (id: string) => Attendee[];
  isAttending: (id: string) => boolean;
  hasDeclined: (id: string) => boolean;
  canEdit: (ev: Event) => boolean;
  formatTimeDisplay: (ev: Event) => string;
  openEdit: (ev: Event) => void;
  deleteEvent: (id: string) => void;
  toggleRSVP: (id: string) => void;
  declineEvent: (id: string) => void;
  toggleRSVPPending: boolean;
  getFormForEvent: ReturnType<typeof useEvents>["getFormForEvent"];
  getThreadForEvent?: (eventId: string) => { id: string; post_count: number } | undefined;
  hasSubmittedForm: (formId: string) => boolean;
}
