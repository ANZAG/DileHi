import { supabase } from "@/integrations/supabase/client";

/**
 * Liest die Meldung, die eine Edge Function tatsächlich zurückgegeben hat.
 *
 * supabase-js meldet bei einem Fehlerstatus nur „Edge Function returned a
 * non-2xx status code"; die eigentliche Auskunft steht im Rumpf, mal unter
 * `error`, mal unter `fehler`. Fehlt sie, gibt es einen deutschen Satz.
 */
export async function readFunctionError(error: unknown): Promise<string> {
  const response = (error as { context?: unknown } | null)?.context;
  if (!(response instanceof Response)) {
    // Ohne Antwort ist die Anfrage gar nicht angekommen.
    return "Der Server ist gerade nicht erreichbar. Bitte versuche es gleich noch einmal.";
  }
  try {
    const body = await response.clone().json();
    const message = body?.error ?? body?.fehler;
    if (typeof message === "string" && message) return message;
  } catch {
    // Kein JSON im Rumpf – dann bleibt nur der Status.
  }
  return `Der Server hat einen Fehler gemeldet (${response.status}).`;
}

/**
 * Ruft eine Edge Function auf und wirft bei einem Fehler mit ihrer Meldung.
 *
 * `supabase.functions.invoke` selbst wirft nicht; wer `error` übersieht, macht
 * nach einem Fehlschlag einfach weiter. Auch `{ error: "…" }` mit Status 200
 * gilt als Fehler.
 */
export async function invokeFunction<T = unknown>(
  name: string,
  options?: Parameters<typeof supabase.functions.invoke>[1]
): Promise<T> {
  const { data, error } = await supabase.functions.invoke(name, options);
  if (error) throw new Error(await readFunctionError(error));
  const reported = (data as { error?: unknown } | null)?.error;
  if (typeof reported === "string" && reported) throw new Error(reported);
  const zeile: T = data;
  return zeile;
}
