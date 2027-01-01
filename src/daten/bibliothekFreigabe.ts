import { supabase } from "@/integrations/supabase/client";
import type { Tables, TablesInsert } from "@/integrations/supabase/types";
import { merker } from "@/lib/merker";

/**
 * Freigabelinks der Wissensbibliothek: Wer den Link hat, liest ohne Konto mit.
 *
 * Gäste dürfen an keine Tabelle. Alles, was sie sehen, kommt über
 * `library_share_read`; die Datenbank prüft den Link dabei jedes Mal.
 */

/** Ein vergebener Link, wie ihn die Pflegenden sehen. */
export type Freigabelink = Pick<
  Tables<"library_shares">,
  "id" | "token" | "label" | "presentation_id" | "expires_at" | "free_images_only" | "created_at" | "last_opened_at"
>;

/** Wofür ein Link gilt. */
export interface Freigabe {
  /** Die eine freigegebene Darstellung; `null` für die ganze Bibliothek. */
  presentation_id: string | null;
  /** `null`: gilt, bis ihn jemand beendet. */
  expires_at: string | null;
}

/** Die Teile der Bibliothek, die ein Gast abrufen kann. */
export type Freigabeteil =
  | "presentations" | "pages" | "cards" | "topics" | "chapters" | "card" | "sources" | "plates" | "references" | "images" | "search";

export const freigabeSchluessel = {
  links: () => ["bibliothek-freigabe", "links"] as const,
  gast: (token: string | null) => ["bibliothek-freigabe", "gast", token] as const,
};

/** Unter diesem Namen merkt sich der Browser eines Gastes den Schlüssel seines Links. */
export const GAST_MERKER = "bibliothek-freigabe";

/** Der Schlüssel des Links, wenn hier ein Gast liest; `null` für Angemeldete. */
export async function gastSchluessel(): Promise<string | null> {
  const token = merker.lies(GAST_MERKER);
  if (!token) return null;
  const { data: { session } } = await supabase.auth.getSession();
  return session ? null : token;
}

/** Öffnet einen Link. `null`, wenn er abgelaufen oder beendet ist oder nie galt. */
export async function oeffneFreigabe(token: string): Promise<Freigabe | null> {
  const { data, error } = await supabase.rpc("library_share_open", { _token: token });
  if (error) throw error;
  return data?.[0] ?? null;
}

/** Liest einen Teil der Bibliothek über den Link. */
export async function liesFreigabe<T>(token: string, teil: Freigabeteil, filter?: string): Promise<T> {
  const { data, error } = await supabase.rpc("library_share_read", { _token: token, _part: teil, _filter: filter });
  if (error) throw error;
  // Die Form steht in den Schnittstellen der Bibliothek; der erzeugte Typ kennt nur `Json`.
  return data as T;
}

const LINK_FELDER = "id, token, label, presentation_id, expires_at, free_images_only, created_at, last_opened_at";

/** Alle vergebenen Links, neueste zuerst. */
export async function ladeFreigabelinks(): Promise<Freigabelink[]> {
  const { data, error } = await supabase
    .from("library_shares")
    .select(LINK_FELDER)
    .order("created_at", { ascending: false });
  if (error) throw error;
  return data ?? [];
}

export async function erstelleFreigabelink(
  werte: Pick<TablesInsert<"library_shares">, "label" | "presentation_id" | "expires_at" | "free_images_only">,
): Promise<Freigabelink> {
  const { data, error } = await supabase
    .from("library_shares")
    .insert(werte)
    .select(LINK_FELDER)
    .single();
  if (error) throw error;
  return data;
}

/** Beendet einen Link; er gilt ab sofort nicht mehr. */
export async function beendeFreigabelink(id: string): Promise<void> {
  const { error } = await supabase.from("library_shares").delete().eq("id", id);
  if (error) throw error;
}
