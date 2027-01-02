import { anmeldung, requirePermission } from "../_shared/authz.ts";
import { dienstzugang, type SupabaseClient, zugangMitKopf } from "../_shared/datenbank.ts";
import {
  graph, graphReason, graphVorbereiten, inhaltsweg, missingSecrets, resolveTarget,
} from "../_shared/sharepoint.ts";
import { textAbrufen } from "../_shared/abruf.ts";
import { vorschauAdressen, vorschauAnstossen } from "../_shared/vorschaubilder.ts";
import { Abweisung, bediene, corsHeaders, fehlertext, json } from "../_shared/http.ts";
import { adressenHolen, type Item, mitLaufwerk, modellHolen } from "./adressen.ts";
import { auflisten, MARKDOWN, MODELL, ordnerweg, textspeicher } from "./ordner.ts";
import { texteEinsetzen, texteNachladen } from "./texte.ts";

/**
 * Der Ordner der Wissensbibliothek in SharePoint.
 *
 * Gepflegt wird die Bibliothek als Ordner – Markdown-Dateien und Bilder –,
 * synchronisiert auf die Rechner der Pflegenden. Diese Funktion liest ihn und
 * stellt Bildadressen aus; die Datenbank hält die Texte und weiss, welche
 * Datei zu welchem Bildpfad gehört (library_images).
 *
 * Eine eigene Website oder die der Quellensammlung, immer dieselbe
 * App-Registrierung. Eine andere Website muss für sie eigens freigegeben sein
 * (Sites.Selected), sonst antwortet Graph mit 403.
 *
 * Aktionen (POST, JSON mit `action`):
 *   status  Website und Ordner erreichbar? Braucht library.manage.
 *   scan    Alle Dateien des Ordners; Markdown mit Inhalt, Bilder mit Grösse,
 *           3D-Modelle.
 *           Ordner, die mit _ beginnen, bleiben aussen vor – mit
 *           `entwuerfe: true` ausser `_themen_entwurf` auf oberster Ebene.
 *           Texte, die sich nicht geändert haben, kommen aus library_file_texts.
 *           Mit `teilweise: true` antwortet sie nach kurzer Zeit: fehlen noch
 *           Texte, nur mit `offen` und `gesamt`; dann ruft man sie wieder auf.
 *           Braucht library.manage.
 *   urls    Adressen für Bildpfade: ganze Datei und Vorschau (800 px), befristet.
 *           Die ganze Datei kommt von Microsoft oder der Funktion `datei`
 *           (`wirdDurchgereicht`), die Vorschau aus der eigenen Ablage; fehlt
 *           sie dort, erzeugt sie SharePoint. Mit `nur: "vorschau"` nur, was
 *           in der eigenen Ablage liegt: Das geht ohne Anfrage bei Microsoft.
 *           Wer die Bibliothek nicht lesen darf, bekommt keine –
 *           die Pfade werden mit dem Schlüssel des Aufrufers nachgeschlagen.
 *           Gäste ohne Konto schicken in `share` den Schlüssel ihres
 *           Freigabelinks mit; die Datenbank gibt nur Bilder heraus, für die
 *           er gilt.
 *   modell  Die Datei eines 3D-Modells selbst, zu `path`. Rechte wie bei urls.
 *           Sie läuft durch die Funktion, weil der Browser sie nicht wie ein
 *           Bild einbinden, sondern nur per fetch lesen kann.
 *   vorschaubilder  Nach dem Einlesen: fehlende Vorschaubilder gleich anlegen
 *           lassen. Braucht library.manage.
 */

/** So lange lädt `scan` Texte. Nach 150 Sekunden ohne Antwort bricht Supabase die Anfrage ab. */
const LADEZEIT_MS = 110_000;
/** Mit `teilweise`: kurz genug, dass jemand am Handy den Fortschritt sieht. */
const LADEZEIT_TEILWEISE_MS = 20_000;

/**
 * Die Dateien zu den Bild- und Modellpfaden, soweit der Aufrufer sie sehen darf: Gäste
 * über ihren Freigabelink, Mitglieder mit ihrem eigenen Schlüssel.
 *
 * Läuft neben der Anmeldung her, um auf sie nicht zu warten. Das Ergebnis darf
 * erst hinaus, wenn die Anmeldung gilt oder ein Freigabelink vorliegt.
 */
function nachschlagen(req: Request, admin: SupabaseClient, pfade: string[], share: string | null) {
  if (share) return admin.rpc("library_share_files", { _token: share, _paths: pfade });
  const ausweis = req.headers.get("Authorization");
  if (!ausweis) throw new Abweisung("Nicht angemeldet.", 401);
  return zugangMitKopf({ Authorization: ausweis }).from("library_images").select("path, item_id").in("path", pfade);
}

/** Die Vorschaubilder aus der eigenen Ablage. Ohne sie geht es auch, nur langsamer. */
const eigeneVorschau = (admin: SupabaseClient, pfade: string[]) =>
  vorschauAdressen(admin, pfade).catch((e) => {
    console.error(`Vorschaubilder: ${fehlertext(e)}`);
    return new Map<string, string>();
  });

/** Die Bild- oder Modellpfade, um die es in der Anfrage geht. */
function gefragtePfade(body: Record<string, unknown>): string[] {
  if (body.action === "modell") return [String(body.path ?? "")];
  return body.action === "urls" && Array.isArray(body.paths) ? body.paths.map(String).slice(0, 100) : [];
}

bediene("library-files", async (req) => {
  const admin = dienstzugang();
  const body = await req.json().catch(() => ({}));
  const share = typeof body.share === "string" && body.share ? body.share : null;
  const pfade = gefragtePfade(body);
  const nachschlag = pfade.length ? nachschlagen(req, admin, pfade, share) : null;
  const nurVorschau = body.nur === "vorschau";
  if (nachschlag && !nurVorschau) graphVorbereiten();
  const [wer, { data: einstellung, error: ohneEinstellung }, fund, vorschau] = await Promise.all([
    anmeldung(req),
    admin.from("library_settings").select("site_url, folder, drive_id, drive_site_url").maybeSingle(),
    nachschlag,
    body.action === "urls" && pfade.length ? eigeneVorschau(admin, pfade) : new Map<string, string>(),
  ]);
  if (nachschlag && !wer && !share) throw new Abweisung("Nicht angemeldet.", 401);
  if (fund?.error) throw fund.error;
  const gefunden = (fund?.data ?? []) as { path: string; item_id: string }[];
  if (ohneEinstellung) throw new Error(ohneEinstellung.message);
  const action = String(body.action ?? "");
  const siteUrl = (einstellung?.site_url as string | null) ?? "";
  const folder = String(einstellung?.folder ?? "Bibliothek").replace(/^\/+|\/+$/g, "");
  const gemerktesLaufwerk = siteUrl && einstellung?.drive_site_url === siteUrl ? (einstellung.drive_id as string | null) : null;

  const target = async () => {
    if (!siteUrl) throw new Abweisung("Für die Wissensbibliothek ist noch keine SharePoint-Website eingetragen (Pflege → Ablage).", 409);
    const fehlt = missingSecrets();
    if (fehlt.length) throw new Abweisung(`SharePoint ist nicht eingerichtet. Es fehlt: ${fehlt.join(", ")}.`, 409);
    try {
      const t = await resolveTarget(siteUrl);
      if (t.driveId !== gemerktesLaufwerk) {
        const { error } = await admin.from("library_settings").update({ drive_id: t.driveId, drive_site_url: siteUrl }).eq("id", true);
        if (error) console.error(`Laufwerk nicht gemerkt: ${error.message}`);
      }
      return t;
    } catch (e) {
      const meldung = fehlertext(e);
      throw new Abweisung(
        /access denied|forbidden|403/i.test(meldung)
          ? "DING darf diese Website nicht lesen. Sie muss für die App eigens freigegeben werden (docs/wissensbibliothek-standard.md, Abschnitt 6)."
          : meldung,
        502
      );
    }
  };
  const imLaufwerk = <T>(tun: (driveId: string) => Promise<T | null>) =>
    mitLaufwerk(gemerktesLaufwerk, async () => (await target()).driveId, tun);
  const pflege = () => {
    if (!wer) throw new Abweisung("Nicht angemeldet.", 401);
    return requirePermission(admin, wer.user.id, "library.manage", "Dafür braucht es das Recht „Wissensbibliothek pflegen“.");
  };

  switch (action) {
    case "status": {
      await pflege();
      const t = await target();
      const resp = await graph(`/drives/${t.driveId}/root:/${ordnerweg(folder)}`);
      if (resp.status === 404) {
        return json({ ok: false, site: t.siteName, folder, meldung: `Den Ordner „${folder}“ gibt es in „${t.driveName}“ nicht.` });
      }
      if (!resp.ok) throw new Error(`SharePoint: ${await graphReason(resp)}`);
      const item = await resp.json() as Item;
      return json({ ok: true, site: t.siteName, library: t.driveName, folder, entries: item.folder?.childCount ?? null });
    }

    case "scan": {
      await pflege();
      const teilweise = body.teilweise === true;
      const beginn = Date.now();
      const t = await target();
      const dateien = await auflisten(t, folder, { entwuerfe: body.entwuerfe === true, bis: beginn + LADEZEIT_MS });
      // Markdown gleich mitliefern: Das sind ein paar Kilobyte je Datei, und
      // der Browser braucht sie alle, um zu wissen, was es gibt.
      const texte = dateien.filter((d) => MARKDOWN.test(d.path));
      const kennungen = new Map(texte.map((d) => [d.path, d.id]));
      const bis = teilweise ? Date.now() + LADEZEIT_TEILWEISE_MS : beginn + LADEZEIT_MS;
      const speicher = textspeicher(admin);
      const offen = await texteNachladen(texte, speicher, ({ path }) =>
        textAbrufen(() => graph(inhaltsweg(t.driveId, kennungen.get(path)!)), { bis }), bis);
      if (teilweise && offen) return json({ offen, gesamt: texte.length });
      await texteEinsetzen(texte, speicher);
      for (const d of texte) if (d.text == null) console.error(`Nicht gelesen: ${d.path} – ${d.fehler}`);
      return json({ site: t.siteName, folder, files: dateien });
    }

    case "urls": {
      if (!gefunden.length) return json({ urls: {} });
      if (nurVorschau) {
        return json({ urls: Object.fromEntries(
          gefunden.filter((b) => vorschau.has(b.path)).map((b) => [b.path, { full: null, preview: vorschau.get(b.path) }])) });
      }
      const urls = (await imLaufwerk((driveId) => adressenHolen(driveId, folder, gefunden))) ?? {};
      for (const [pfad, adresse] of Object.entries(urls)) adresse.preview = vorschau.get(pfad) ?? adresse.preview;
      return json({ urls });
    }

    case "modell": {
      const [modell] = gefunden;
      const datei = modell && MODELL.test(pfade[0])
        ? await imLaufwerk((driveId) => modellHolen(driveId, folder, modell.item_id))
        : null;
      if (!datei) throw new Abweisung("Dieses 3D-Modell gibt es hier nicht.", 404);
      // supabase-js liest nur diesen Typ als Binärdaten, `model/gltf-binary` als Text.
      return new Response(datei.body, { headers: { ...corsHeaders, "Content-Type": "application/octet-stream" } });
    }

    case "vorschaubilder": {
      await pflege();
      return json(await vorschauAnstossen(admin));
    }

    default:
      throw new Abweisung(`Unbekannte Aktion „${action}“.`, 400);
  }
});
