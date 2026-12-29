import type { GespeicherterPlatz, Wiese } from "@/components/evaluation/lagerflaeche";
import { useRef } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { ausJson } from "@/lib/json";
import { speichereFormularEinstellungen, veranstaltungSchluessel } from "@/daten/veranstaltungen";
import type { Json } from "@/integrations/supabase/types";
import type { EigenesZelt } from "@/components/evaluation/lagerzelte";

/**
 * Einziger Schreibweg für event_forms.settings.
 *
 * Gesendet wird nur die tatsächliche Änderung; zusammengeführt wird in der
 * Datenbank (`speichereFormularEinstellungen` in src/daten). Schrieben
 * Baukasten und Auswertung den ganzen JSONB-Blob aus ihrem Cache zurück,
 * überschrieben sie gegenseitig ihre Änderungen.
 */

/**
 * Mutation für Formular-Baukasten und Auswertung. Meldet Fehler sichtbar,
 * damit eine nicht gespeicherte Einstellung nicht wie eine gespeicherte aussieht.
 */
export function useFormSettings(formId: string | undefined, eventId: string | undefined) {
  const queryClient = useQueryClient();

  // Das Neuladen des Formulars baut die Auswertung samt Lageplan neu auf, und
  // die Seite spränge an den Anfang. Die Position wird deshalb vor dem
  // Speichern gemerkt und danach wiederhergestellt.
  const scrollY = useRef(0);

  return useMutation({
    mutationFn: async (patch: Record<string, unknown>) => {
      if (!formId) return;
      await speichereFormularEinstellungen(formId, patch);
    },
    onMutate: () => {
      scrollY.current = window.scrollY;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: veranstaltungSchluessel.formular(eventId) });
      // Nach dem Neuaufbau, nicht davor – sonst wird die alte Position gesetzt
      // und der Sprung passiert danach trotzdem.
      requestAnimationFrame(() => {
        if (Math.abs(window.scrollY - scrollY.current) > 8) {
          window.scrollTo({ top: scrollY.current, behavior: "instant" });
        }
      });
    },
    meta: { fehler: "Einstellung nicht gespeichert" },
  });
}

/**
 * Was in event_forms.settings liegt. Die Spalte ist JSON; diese Liste ist die
 * Summe dessen, was Baukasten, Auswertung und Kalender dort lesen. Alles ist
 * freiwillig – ein älteres Formular hat davon nur einen Teil.
 */
export interface FormSettings {
  opens_at?: string | null;
  closes_at?: string | null;
  group_link?: string;
  /** Alter Schlüssel von group_link; wird nur noch gelesen. */
  whatsapp_link?: string;
  spacing_m?: number;
  club_tents?: string[];
  pool_tent_ids?: string[];
  /** Zelte, die nur bei dieser Veranstaltung stehen, etwa die einer befreundeten Gruppe. */
  own_tents?: EigenesZelt[];
  kitchen_lead?: string;
  event_lead_id?: string;
  program_items?: { point: string; person: string }[];
  tent_positions?: Record<string, GespeicherterPlatz> | null;
  /** Größe der vorhandenen Wiese in Metern, wenn sie jemand ausgemessen hat. */
  wiese?: Wiese | null;
  map_image_path?: string | null;
  map_scale?: number | null;
}

/** Die Einstellungen eines Formulars lesen; ohne Formular oder Inhalt leer. */
export const readFormSettings = (form: { settings: Json } | null | undefined): FormSettings =>
  ausJson<FormSettings | null>(form?.settings ?? null) ?? {};
