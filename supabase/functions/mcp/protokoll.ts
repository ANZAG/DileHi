// Der Teil des Model Context Protocol, den dieser Zugang braucht: Werkzeuge
// auflisten und aufrufen. Ohne SDK, weil das hier zwanzig Zeilen sind und die
// Funktion sonst ein großes Paket bei jedem Kaltstart lädt.
//
// Bewusst ohne Deno- oder Supabase-Importe, damit die Tests es direkt laden.

/** Die Fassungen des Protokolls, mit denen der Zugang umgehen kann, neueste zuerst. */
export const PROTOKOLL_FASSUNGEN = ["2025-11-25", "2025-06-18", "2025-03-26"];

/** Ein Werkzeug, das Claude aufrufen kann. */
export interface Werkzeug<K> {
  name: string;
  /** Was das Werkzeug tut und was nicht – das liest Claude, um es zu wählen. */
  description: string;
  inputSchema: Record<string, unknown>;
  annotations?: { readOnlyHint?: boolean; destructiveHint?: boolean; idempotentHint?: boolean };
  /** Liefert den Text für Claude; ein geworfener Fehler wird zur Fehlermeldung an Claude. */
  ausfuehren(eingabe: Record<string, unknown>, kontext: K): Promise<string>;
}

type Antwort = { jsonrpc: "2.0"; id: string | number | null } & (
  | { result: unknown }
  | { error: { code: number; message: string } }
);

const fehler = (id: string | number | null, code: number, message: string): Antwort =>
  ({ jsonrpc: "2.0", id, error: { code, message } });

/**
 * Beantwortet eine JSON-RPC-Nachricht.
 *
 * @param hinweise Steht bei Claude über allen Werkzeugen: wofür der Zugang da ist.
 * @returns Die Antwort, oder `null` bei einer Benachrichtigung, auf die keine
 *   Antwort erwartet wird (HTTP 202).
 */
export async function beantworte<K>(
  nachricht: unknown,
  werkzeuge: Werkzeug<K>[],
  kontext: K,
  hinweise: string,
): Promise<Antwort | null> {
  if (!nachricht || typeof nachricht !== "object" || Array.isArray(nachricht)) {
    return fehler(null, -32600, "Erwartet wird eine einzelne JSON-RPC-Nachricht");
  }
  const { id, method, params } = nachricht as { id?: string | number; method?: unknown; params?: Record<string, unknown> };
  if (typeof method !== "string") return fehler(id ?? null, -32600, "Ohne method");
  if (id === undefined || id === null) return null;

  switch (method) {
    case "initialize": {
      const gewuenscht = String(params?.protocolVersion ?? "");
      return {
        jsonrpc: "2.0",
        id,
        result: {
          protocolVersion: PROTOKOLL_FASSUNGEN.includes(gewuenscht) ? gewuenscht : PROTOKOLL_FASSUNGEN[0],
          capabilities: { tools: {} },
          serverInfo: { name: "ding", version: "1.0.0" },
          instructions: hinweise,
        },
      };
    }
    case "ping":
      return { jsonrpc: "2.0", id, result: {} };
    case "tools/list":
      return {
        jsonrpc: "2.0",
        id,
        result: {
          tools: werkzeuge.map(({ name, description, inputSchema, annotations }) =>
            ({ name, description, inputSchema, annotations })),
        },
      };
    case "tools/call": {
      const werkzeug = werkzeuge.find((w) => w.name === params?.name);
      if (!werkzeug) return fehler(id, -32602, `Unbekanntes Werkzeug: ${String(params?.name)}`);
      const eingabe = params?.arguments;
      try {
        const text = await werkzeug.ausfuehren(
          eingabe && typeof eingabe === "object" ? eingabe as Record<string, unknown> : {},
          kontext,
        );
        return { jsonrpc: "2.0", id, result: { content: [{ type: "text", text }] } };
      } catch (e) {
        // Als Ergebnis, nicht als Protokollfehler: So sieht Claude die
        // Meldung und kann die Eingabe verbessern.
        const text = e instanceof Error ? e.message : String(e);
        return { jsonrpc: "2.0", id, result: { content: [{ type: "text", text }], isError: true } };
      }
    }
    default:
      return fehler(id, -32601, `Unbekannte Methode: ${method}`);
  }
}
