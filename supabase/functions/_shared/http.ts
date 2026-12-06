// CORS-Kopfzeilen für alle Edge Functions. Wer einen eigenen Kopf für ein
// Geheimnis braucht, hängt ihn mit corsHeadersMit an.

const ERLAUBTE_KOEPFE = "authorization, x-client-info, apikey, content-type";

export const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": ERLAUBTE_KOEPFE,
};

/** Dieselben Kopfzeilen, mit zusätzlich erlaubten eigenen Köpfen. */
export function corsHeadersMit(...koepfe: string[]): Record<string, string> {
  return { ...corsHeaders, "Access-Control-Allow-Headers": [ERLAUBTE_KOEPFE, ...koepfe].join(", ") };
}
