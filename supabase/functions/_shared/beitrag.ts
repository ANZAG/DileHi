// Beitragsmodell, Mitgliedsarten und Beitragssatz des Vereins.

import type { SupabaseClient } from "./datenbank.ts";

export type Beitragsmodell = "fest" | "umlage" | "keiner";

export interface Beitragsangaben {
  modell: Beitragsmodell;
  arten: { key: string; label: string; amount: number | null }[];
}

/** Modell und Mitgliedsarten – dieselbe Abfrage, die auch das Formular nutzt. */
export async function beitragsangaben(client: SupabaseClient): Promise<Beitragsangaben> {
  const { data, error } = await client.rpc("public_contribution_settings");
  if (error) throw error;
  const zeile = (data as { model: string; options: unknown }[] | null)?.[0];
  const arten = Array.isArray(zeile?.options)
    ? (zeile!.options as { key: string; label: string; amount: unknown }[]).map((a) => ({
        key: a.key,
        label: a.label,
        amount: a.amount === null || a.amount === undefined ? null : Number(a.amount),
      }))
    : [];
  const modell = (["fest", "umlage", "keiner"] as const).includes(zeile?.model as Beitragsmodell)
    ? (zeile!.model as Beitragsmodell)
    : "fest";
  // Ohne gepflegte Kategorien die beiden Grundarten.
  return {
    modell,
    arten: arten.length > 0
      ? arten
      : [{ key: "aktiv", label: "Aktives Mitglied", amount: null },
         { key: "foerder", label: "Fördermitglied", amount: null }],
  };
}

/** Beitragssatz, wenn in der Verwaltung keiner hinterlegt ist – wie in ladeAktuellenBeitragssatz der Website. */
const BEITRAG_OHNE_ANGABE = 36;

/** Der allgemeine Beitragssatz, wenn eine Mitgliedsart keinen eigenen hat. */
export async function beitragssatz(client: SupabaseClient): Promise<number> {
  const { data, error } = await client.rpc("get_current_contribution_rate");
  if (error) throw error;
  return Number(data) > 0 ? Number(data) : BEITRAG_OHNE_ANGABE;
}
