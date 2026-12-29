import { anmeldung, requireMember } from "../_shared/authz.ts";
import { bediene, corsHeadersMit, json as jsonAntwort } from "../_shared/http.ts";
import { beantworte } from "./protokoll.ts";
import { WERKZEUGE } from "./werkzeuge.ts";

/**
 * Zugang für Claude (Model Context Protocol).
 *
 * Ein Mitglied trägt die Adresse dieser Funktion in Claude als Connector ein
 * und meldet sich mit seinem Konto an. Die Anmeldung läuft über den
 * OAuth-Server von Supabase Auth; die Zustimmungsseite liegt in der Anwendung
 * unter /oauth/zustimmung. Danach arbeitet Claude mit den Rechten dieses
 * Mitglieds und nur über die Werkzeuge in werkzeuge.ts.
 */

const KOPF = { ...corsHeadersMit("mcp-protocol-version", "mcp-session-id"), "Access-Control-Expose-Headers": "WWW-Authenticate" };

const HINWEISE =
  "Zugang zum Mitgliederbereich eines Vereins: Kalender, Pinnwand, Abstimmungen, " +
  "Wissensbibliothek und Entwürfe der Website-Seiten. " +
  "Alles geschieht im Namen des angemeldeten Mitglieds. Nichts wird gelöscht oder veröffentlicht; " +
  "Ankündigungen vor dem Anlegen kurz bestätigen lassen.";

const json = (daten: unknown, status = 200, kopf: Record<string, string> = {}) =>
  jsonAntwort(daten, status, { ...KOPF, ...kopf });

bediene("mcp", async (req) => {
  const basis = Deno.env.get("SUPABASE_URL")!.replace(/\/+$/, "");
  const adresse = `${basis}/functions/v1/mcp`;
  const beschreibung = `${adresse}/.well-known/oauth-protected-resource`;

  // Sagt Claude, wo die Anmeldung stattfindet. Liegt unter der Funktion,
  // weil Supabase nur Pfade unterhalb von /functions/v1/<name> hierher leitet.
  if (new URL(req.url).pathname.endsWith("/.well-known/oauth-protected-resource")) {
    return json({
      resource: adresse,
      authorization_servers: [`${basis}/auth/v1`],
      // Nur „email“: „openid“ verlangte asymmetrisch signierte Schlüssel.
      scopes_supported: ["email"],
      bearer_methods_supported: ["header"],
      resource_name: "DING",
    });
  }

  if (req.method !== "POST") return json({ error: "Nur POST" }, 405, { Allow: "POST, OPTIONS" });

  const wer = await anmeldung(req, true);
  if (!wer) {
    // Ohne 401 und diesen Kopf beginnt Claude die Anmeldung nicht.
    return json({ error: "Anmeldung nötig" }, 401, {
      "WWW-Authenticate": `Bearer resource_metadata="${beschreibung}", scope="email"`,
    });
  }

  await requireMember(wer);

  let nachricht: unknown;
  try {
    nachricht = await req.json();
  } catch {
    return json({ jsonrpc: "2.0", id: null, error: { code: -32700, message: "Kein gültiges JSON" } }, 400);
  }

  const antwort = await beantworte(nachricht, WERKZEUGE, wer, HINWEISE);
  return antwort ? json(antwort) : new Response(null, { status: 202, headers: KOPF });
}, { kopf: KOPF });
