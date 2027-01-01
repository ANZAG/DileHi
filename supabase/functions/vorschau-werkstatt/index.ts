import { dienstzugang, type SupabaseClient } from "../_shared/datenbank.ts";
import { Abweisung, bediene, corsHeadersMit, json as jsonAntwort } from "../_shared/http.ts";
import { abholAuftrag, resolveTarget } from "../_shared/sharepoint.ts";
import { vorschauHochladen, vorschauLoeschen } from "../_shared/vorschaubilder.ts";
import { geheimnisStimmt } from "../_shared/zugang.ts";
import { dateienNachschlagen } from "../library-files/adressen.ts";

/**
 * Vorschaubilder der Wissensbibliothek – aufgerufen von der GitHub-Action
 * „Vorschaubilder der Bibliothek“ (scripts/bibliothek-vorschaubilder.mjs).
 *
 * Abgesichert über QUELLEN_TOKEN (Kopf `x-quellen-token`), das Geheimnis der
 * anderen Action, die mit Dateien aus SharePoint arbeitet.
 *
 * Die Bilder laufen nicht durch diese Funktion: Die Action lädt sie direkt bei
 * Microsoft und legt das Ergebnis selbst ab. Das spart Datenvolumen.
 *
 * Aktionen (POST, JSON mit `action`):
 *   offen        Wie viele Vorschaubilder fehlen oder veraltet sind und wie
 *                viele Dateien niemand mehr braucht.
 *   auftraege    Die nächsten fehlenden: woher (`holen`), wohin (`ablegen`).
 *   fertig       Vermerkt Ergebnisse: `size` oder `fehler`. Gescheiterte
 *                kommen nach einem Tag wieder dran.
 *   aufraeumen   Löscht Vorschaubilder, zu denen kein Bild mehr gehört.
 */

const KOPF = corsHeadersMit("x-quellen-token");
const json = (daten: unknown) => jsonAntwort(daten, 200, KOPF);

const JE_RUNDE = 40;

interface Fehlend {
  path: string;
  item_id: string;
  etag: string | null;
  file: string;
}

interface Ergebnis extends Fehlend {
  size?: number;
  fehler?: string;
}

async function fehlende(admin: SupabaseClient, grenze: number | null): Promise<Fehlend[]> {
  const { data, error } = await admin.rpc("library_previews_missing", { _limit: grenze });
  if (error) throw error;
  return (data ?? []) as Fehlend[];
}

async function ueberzaehlige(admin: SupabaseClient): Promise<string[]> {
  const { data, error } = await admin.rpc("library_previews_surplus");
  if (error) throw error;
  return (data ?? []) as string[];
}

async function vermerken(admin: SupabaseClient, ergebnisse: Ergebnis[]): Promise<void> {
  if (!ergebnisse.length) return;
  const { error } = await admin.from("library_image_previews").upsert(ergebnisse.map(({ path, item_id, etag, file, size, fehler }) => ({
    path, item_id, etag,
    file: fehler ? null : file,
    size: fehler ? null : size ?? null,
    error: fehler ? fehler.slice(0, 500) : null,
    made_at: new Date().toISOString(),
    address: null,
    address_until: null,
  })));
  if (error) throw error;
}

/** Die nächsten Bilder mit ihren Adressen. Was SharePoint nicht kennt, gilt gleich als gescheitert. */
async function auftraege(admin: SupabaseClient) {
  const bilder = await fehlende(admin, JE_RUNDE);
  if (!bilder.length) return [];
  const { data: ablage, error } = await admin.from("library_settings").select("site_url, folder").single();
  if (error) throw error;
  if (!ablage.site_url) throw new Abweisung("Für die Wissensbibliothek ist noch keine SharePoint-Website eingetragen.", 409);
  const target = await resolveTarget(ablage.site_url);
  const { dateien } = await dateienNachschlagen(target.driveId, ablage.folder.replace(/^\/+|\/+$/g, ""), bilder);
  await vermerken(admin, bilder.filter((b) => !dateien.has(b.path)).map((b) => ({ ...b, fehler: "In SharePoint nicht gefunden." })));
  return await Promise.all(bilder.filter((b) => dateien.has(b.path)).map(async (b) => ({
    ...b,
    holen: await abholAuftrag(target, dateien.get(b.path)!),
    ablegen: await vorschauHochladen(admin, b.file),
  })));
}

bediene("vorschau-werkstatt", async (req) => {
  if (!geheimnisStimmt(req.headers.get("x-quellen-token"), Deno.env.get("QUELLEN_TOKEN"))) {
    throw new Abweisung("Nicht berechtigt", 401);
  }
  const admin = dienstzugang();
  const body: { action?: string; bilder?: Ergebnis[] } = (await req.json().catch(() => null)) ?? {};

  switch (body.action) {
    case "offen": {
      const [fehlen, zuviel] = await Promise.all([
        admin.rpc("library_previews_missing", {}, { count: "exact", head: true }),
        ueberzaehlige(admin),
      ]);
      if (fehlen.error) throw fehlen.error;
      return json({ fehlen: fehlen.count ?? 0, ueberzaehlig: zuviel.length });
    }
    case "auftraege":
      return json({ bilder: await auftraege(admin) });
    case "fertig":
      await vermerken(admin, Array.isArray(body.bilder) ? body.bilder : []);
      return json({ ok: true });
    case "aufraeumen": {
      const dateien = await ueberzaehlige(admin);
      await vorschauLoeschen(admin, dateien);
      return json({ geloescht: dateien.length });
    }
    default:
      throw new Abweisung(`Unbekannte Aktion „${body.action ?? ""}“.`, 400);
  }
}, { kopf: KOPF });
