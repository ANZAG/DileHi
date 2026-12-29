// Der Rahmen aller Edge Functions: CORS, JSON-Antworten und Fehler.

const ERLAUBTE_KOEPFE = "authorization, x-client-info, apikey, content-type";

export const corsHeaders: Record<string, string> = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": ERLAUBTE_KOEPFE,
};

/** Dieselben Kopfzeilen, mit zusätzlich erlaubten eigenen Köpfen, etwa für ein Geheimnis. */
export function corsHeadersMit(...koepfe: string[]): Record<string, string> {
  return { ...corsHeaders, "Access-Control-Allow-Headers": [ERLAUBTE_KOEPFE, ...koepfe].join(", ") };
}

/** Eine JSON-Antwort mit den CORS-Kopfzeilen; `kopf` ergänzt oder ersetzt sie. */
export function json(daten: unknown, status = 200, kopf: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(daten), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json", ...kopf },
  });
}

/** Ein Nein mit Begründung, die der Aufrufer sehen soll – anders als ein Fehler im Programm. */
export class Abweisung extends Error {
  constructor(message: string, readonly status = 403) {
    super(message);
  }
}

/**
 * Liest die Meldung eines Fehlers.
 *
 * Nimmt `message` aus jedem Objekt: Die Fehler der Datenbank sind keine
 * `Error`-Instanzen, tragen ihre Meldung aber genauso.
 */
export function fehlertext(fehler: unknown): string {
  if (typeof fehler === "string" && fehler) return fehler;
  if (fehler && typeof fehler === "object" && "message" in fehler && typeof fehler.message === "string" && fehler.message) {
    return fehler.message;
  }
  return "Unbekannter Fehler";
}

interface Rahmen {
  /** Kopfzeilen statt der üblichen, wenn die Funktion eigene Köpfe erlaubt. */
  kopf?: Record<string, string>;
  /**
   * Ohne Anmeldung erreichbar: Ein unerwarteter Fehler steht dann nur im
   * Protokoll, nicht in der Antwort – er kann Tabellen und Dienste nennen.
   */
  oeffentlich?: boolean;
}

/**
 * Startet eine Edge Function.
 *
 * Beantwortet die CORS-Vorabfrage und macht aus jedem Fehler eine Antwort
 * `{ error }`: eine `Abweisung` mit ihrem Status, alles andere mit 500 und
 * einem Eintrag im Protokoll.
 *
 * @param name Unter diesem Namen steht ein Fehler im Protokoll.
 */
export function bediene(
  name: string,
  bearbeite: (req: Request) => Promise<Response> | Response,
  { kopf = corsHeaders, oeffentlich = false }: Rahmen = {},
): void {
  Deno.serve(async (req) => {
    if (req.method === "OPTIONS") return new Response(null, { headers: kopf });
    try {
      return await bearbeite(req);
    } catch (fehler) {
      if (fehler instanceof Abweisung) return json({ error: fehler.message }, fehler.status, kopf);
      console.error(`${name}:`, fehler);
      const meldung = oeffentlich ? "Das hat gerade nicht geklappt. Bitte versuche es später noch einmal." : fehlertext(fehler);
      return json({ error: meldung }, 500, kopf);
    }
  });
}
