import type { FormularKurz } from "@/daten/veranstaltungen";
import type { Antwort } from "@/lib/antworten";
import type { Attendee, Event } from "@/lib/termine";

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
  eventDeclines: (id: string) => Attendee[];
  isAttending: (id: string) => boolean;
  hasDeclined: (id: string) => boolean;
  canEdit: (ev: Event) => boolean;
  formatTimeDisplay: (ev: Event) => string;
  openEdit: (ev: Event) => void;
  deleteEvent: (id: string) => void;
  /** Zu- oder Absage speichern; `null` nimmt die eigene Antwort zurück. */
  antworte: (id: string, antwort: Antwort | null) => void;
  antwortLaeuft: boolean;
  getFormForEvent: (eventId: string) => FormularKurz | undefined;
  getThreadForEvent?: (eventId: string) => { id: string; post_count: number } | undefined;
  hasSubmittedForm: (formId: string) => boolean;
}
