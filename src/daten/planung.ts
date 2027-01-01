import { supabase } from "@/integrations/supabase/client";
import type { Json } from "@/integrations/supabase/types";
import { alsAuslage, type Auslage } from "@/lib/auslagen";
import { alsJson, ausJson } from "@/lib/json";
import type { Anmeldung } from "./veranstaltungen";

/**
 * Datenzugriff für die Planung einer Veranstaltung.
 *
 * Jeder Eintrag ist eine eigene Zeile in `event_plan_items`, damit mehrere
 * gleichzeitig planen können, ohne sich zu überschreiben. Was in `data` steht,
 * hängt von der Art ab und wird in `components/planung/eintraege.ts` gelesen.
 */

export type Eintragsart =
  | "owner" | "task" | "point" | "packing" | "meal" | "shopping_extra" | "shopping" | "figure" | "deposit" | "settlement" | "expense";

export interface Planungseintrag {
  kind: Eintragsart;
  item_id: string;
  assigned_to: string | null;
  data: Record<string, unknown>;
}

/** Wofür das angemeldete Mitglied bei einer Veranstaltung zuständig ist. */
export interface Planungszugang {
  /** Leitung und Vorstand: alles. */
  leads: boolean;
  /** Küche, auch die Leitung. */
  cooks: boolean;
  /** Packliste, auch die Leitung. */
  packs: boolean;
  /** Sieht die Auslagen der Veranstaltung. */
  answers: boolean;
}

/** Das gemeinsame Essensgeld ohne Namen, für alle, die es nicht verwalten. */
export interface Essensgeldstand {
  eingezahlt: number;
  zahler: number;
  meine: { kind: "deposit" | "settlement"; item_id: string; betrag: number }[];
  ausgaben: { id: string; was: string; betrag: number; am: string; wer: string | null }[];
}

export const planungSchluessel = {
  alle: ["planung"] as const,
  eintraege: (eventId: string | undefined) => ["planung", "eintraege", eventId] as const,
  zugang: (eventId: string | undefined, userId: string | undefined) => ["planung", "zugang", eventId, userId] as const,
  anmeldungen: (eventId: string | undefined) => ["planung", "anmeldungen", eventId] as const,
  essensgeldstand: (eventId: string | undefined) => ["planung", "essensgeldstand", eventId] as const,
  kuechenausgaben: (eventId: string | undefined) => ["planung", "kuechenausgaben", eventId] as const,
  /** Gerichte, Packlisten und Preise aus allen Veranstaltungen. */
  frueher: (art: Eintragsart) => ["planung", "frueher", art] as const,
};

const SPALTEN = "kind, item_id, assigned_to, data";
const alsEintrag = (z: { kind: string; item_id: string; assigned_to: string | null; data: Json }): Planungseintrag => ({
  ...z, kind: z.kind as Eintragsart, data: ausJson<Record<string, unknown>>(z.data),
});

/** Alle Einträge einer Veranstaltung in der Reihenfolge, in der sie entstanden sind. */
export async function ladePlanung(eventId: string): Promise<Planungseintrag[]> {
  const { data, error } = await supabase.from("event_plan_items").select(SPALTEN).eq("event_id", eventId).order("position");
  if (error) throw error;
  return data.map(alsEintrag);
}

export interface FruehererEintrag extends Planungseintrag { event_id: string }

/** Einträge einer Art aus allen Veranstaltungen, neueste Veranstaltung zuerst. */
export async function ladeFruehere(art: Eintragsart): Promise<FruehererEintrag[]> {
  const { data, error } = await supabase
    .from("event_plan_items")
    .select(`event_id, ${SPALTEN}, events!inner(start_date)`)
    .eq("kind", art)
    // Die Abfrage liefert höchstens 1000 Zeilen; fehlen dürfen nur die ältesten.
    .order("position", { ascending: false });
  if (error) throw error;
  return data
    .reverse()
    .map(({ events, ...z }) => ({ ...alsEintrag(z), event_id: z.event_id, beginn: events.start_date }))
    .sort((a, b) => b.beginn.localeCompare(a.beginn));
}

/** Schreibt geänderte Einträge und löscht weggefallene; alles andere bleibt unberührt. */
export async function speichereEintraege(
  eventId: string,
  { neu, weg }: { neu: Planungseintrag[]; weg: Pick<Planungseintrag, "kind" | "item_id">[] },
): Promise<void> {
  if (neu.length > 0) {
    const { error } = await supabase
      .from("event_plan_items")
      .upsert(neu.map((e) => ({ ...e, data: alsJson(e.data), event_id: eventId })), { onConflict: "event_id,kind,item_id" });
    if (error) throw error;
  }
  for (const art of new Set(weg.map((e) => e.kind))) {
    const { error } = await supabase
      .from("event_plan_items")
      .delete()
      .eq("event_id", eventId)
      .eq("kind", art)
      .in("item_id", weg.filter((e) => e.kind === art).map((e) => e.item_id));
    if (error) throw error;
  }
}

/** Übernimmt einen freien Eintrag oder gibt den eigenen wieder ab. */
export async function uebernimmEintrag(eventId: string, art: Eintragsart, id: string, ja: boolean): Promise<void> {
  const { error } = await supabase.rpc("claim_event_plan_item", { _event_id: eventId, _kind: art, _item_id: id, _claim: ja });
  if (error) throw error;
}

/** Setzt oder nimmt einen Haken; `null` nimmt ihn weg. */
export async function hakeEintragAb(eventId: string, art: Eintragsart, id: string, feld: string, wert: boolean | number | null): Promise<void> {
  const { error } = await supabase.rpc("tick_event_plan_item", { _event_id: eventId, _kind: art, _item_id: id, _field: feld, _value: wert });
  if (error) throw error;
}

export async function ladePlanungszugang(eventId: string): Promise<Planungszugang> {
  const { data, error } = await supabase.rpc("event_plan_access", { _event_id: eventId });
  if (error) throw error;
  return ausJson<Planungszugang>(data);
}

/**
 * Die Anmeldungen, soweit sie jemand ohne Leitung sehen darf: die Küche mit
 * Namen und Essen, alle anderen nur mit den Tagen.
 */
export async function ladeAnmeldungenFuerPlanung(eventId: string): Promise<Anmeldung[]> {
  const { data, error } = await supabase.rpc("event_plan_responses", { _event_id: eventId });
  if (error) throw error;
  return ausJson<Anmeldung[]>(data);
}

export async function ladeEssensgeldstand(eventId: string): Promise<Essensgeldstand> {
  const { data, error } = await supabase.rpc("event_food_summary", { _event_id: eventId });
  if (error) throw error;
  return ausJson<Essensgeldstand>(data);
}

/** Kennungen der Veranstaltungen, deren Auslagen das angemeldete Mitglied verantwortet. */
export async function ladeVerantworteteTermine(): Promise<string[]> {
  const { data, error } = await supabase.rpc("my_responsible_events");
  if (error) throw error;
  return data ?? [];
}

/** Die Auslagen zu bestimmten Veranstaltungen, neueste zuerst. */
export async function ladeAuslagenZuTerminen(eventIds: string[]): Promise<Auslage[]> {
  const { data, error } = await supabase.from("expense_claims").select("*").in("event_id", eventIds).order("spent_on", { ascending: false });
  if (error) throw error;
  return data.map(alsAuslage);
}

/**
 * Was für die Verpflegung einer Veranstaltung ausgegeben wurde; es sind dieselben
 * Einträge, die die Kasse unter „Auslagen“ prüft. Wer nicht verantwortlich ist,
 * bekommt von der Datenbank nur die eigenen.
 */
export async function ladeKuechenausgaben(eventId: string): Promise<Auslage[]> {
  const { data, error } = await supabase
    .from("expense_claims").select("*").eq("event_id", eventId).eq("category", "food").neq("status", "rejected").order("spent_on");
  if (error) throw error;
  return data.map(alsAuslage);
}
