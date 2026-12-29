import { Abweisung, bediene, json } from "../_shared/http.ts";
import { dienstzugang } from "../_shared/datenbank.ts";

/** So lange gilt der Link zur Datei, in Sekunden. */
const GUELTIG = 60 * 60;

/**
 * Leitet zur aktuellen Satzung weiter, damit ein Link im Formular direkt auf
 * das PDF zeigt. Mit `?format=json` kommt stattdessen die Adresse.
 */
bediene("get-statutes-link", async (req) => {
  const admin = dienstzugang();
  const { data: pfad, error } = await admin.rpc("get_current_statutes_path");
  if (error) throw error;
  if (!pfad) throw new Abweisung("Keine Satzung hinterlegt", 404);

  const { data: datei, error: linkFehler } = await admin.storage.from("documents").createSignedUrl(pfad as string, GUELTIG);
  if (linkFehler) throw linkFehler;
  if (new URL(req.url).searchParams.get("format") === "json") return json({ url: datei.signedUrl });
  return Response.redirect(datei.signedUrl, 302);
}, { oeffentlich: true });
