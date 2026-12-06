// Was jede Edge Function zum Antworten braucht.
//
// Stand bis Dezember 2026 in jeder der 21 Funktionen wortgleich. Die zwei,
// die einen eigenen Kopf für ihr Geheimnis brauchen (backup-export,
// quellen-werkstatt), hängen ihn mit corsHeadersMit an.

const ERLAUBTE_KOEPFE = "authorization, x-client-info, apikey, content-type";

export const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": ERLAUBTE_KOEPFE,
};

/** Dieselben Kopfzeilen, mit zusätzlich erlaubten eigenen Köpfen. */
export function corsHeadersMit(...koepfe: string[]): Record<string, string> {
  return { ...corsHeaders, "Access-Control-Allow-Headers": [ERLAUBTE_KOEPFE, ...koepfe].join(", ") };
}
