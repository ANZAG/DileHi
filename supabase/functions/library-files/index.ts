import { type Anmeldung, anmeldung, requirePermission } from "../_shared/authz.ts";
import { dienstzugang, type SupabaseClient } from "../_shared/datenbank.ts";
import {
  graph, graphJson, graphReason, isInFolder, missingSecrets, resolveTarget, type SharePointTarget,
} from "../_shared/sharepoint.ts";
import { beharrlich, nebenlaeufig, textAbrufen } from "../_shared/abruf.ts";
import { Abweisung, bediene, corsHeaders, fehlertext, json } from "../_shared/http.ts";
import { type GemerkterText, texteEinsetzen, texteNachladen, type Textspeicher } from "./texte.ts";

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
 *   urls    Adressen für Bildpfade: ganze Datei und Vorschau (800 px), gültig
 *           für Minuten. Wer die Bibliothek nicht lesen darf, bekommt keine –
 *           die Pfade werden mit dem Schlüssel des Aufrufers nachgeschlagen.
 *           Gäste ohne Konto schicken in `share` den Schlüssel ihres
 *           Freigabelinks mit; die Datenbank gibt nur Bilder heraus, für die
 *           er gilt.
 *   modell  Die Datei eines 3D-Modells selbst, zu `path`. Rechte wie bei urls.
 *           Sie läuft durch die Funktion, weil der Browser sie nicht wie ein
 *           Bild einbinden, sondern nur per fetch lesen kann.
 */

interface Item {
  id: string;
  name: string;
  eTag?: string;
  size?: number;
  lastModifiedDateTime?: string;
  file?: { mimeType?: string };
  folder?: { childCount?: number };
  image?: { width?: number; height?: number };
  parentReference?: { path?: string };
  thumbnails?: { large?: { url?: string }; medium?: { url?: string } }[];
  "@microsoft.graph.downloadUrl"?: string;
}

/** Eine Datei im Ordner, mit dem Weg ab dem Ordner der Bibliothek. */
interface Datei {
  id: string;
  path: string;
  size: number;
  etag: string | null;
  modified: string | null;
  width: number | null;
  height: number | null;
  text?: string;
  /** Warum der Inhalt einer Markdown-Datei fehlt. */
  fehler?: string;
}

const MARKDOWN = /\.md$/i;
const BILD = /\.(jpe?g|png|webp|gif)$/i;
const MODELL = /\.glb$/i;
/** Obergrenze, damit ein versehentlich falsch gesetzter Ordner die Funktion nicht sprengt. */
const MAX_DATEIEN = 20_000;
/** So lange lädt `scan` Texte. Nach 150 Sekunden ohne Antwort bricht Supabase die Anfrage ab. */
const LADEZEIT_MS = 110_000;
/** Mit `teilweise`: kurz genug, dass jemand am Handy den Fortschritt sieht. */
const LADEZEIT_TEILWEISE_MS = 20_000;

const ordnerweg = (folder: string) =>
  folder.split("/").filter(Boolean).map(encodeURIComponent).join("/");

/** Entwürfe von Themenseiten; nur auf Wunsch gelesen. */
const ENTWURFSORDNER = "_themen_entwurf";

/** Alle Dateien unter dem Ordner. Unterordner, die mit _ beginnen, bleiben aussen vor. */
async function auflisten(
  target: SharePointTarget,
  folder: string,
  entwuerfe: boolean,
  bis: number,
): Promise<{ dateien: Datei[]; downloads: Map<string, string> }> {
  const dateien: Datei[] = [];
  const downloads = new Map<string, string>();

  const besuche = async (relativ: string): Promise<string[]> => {
    const weg = [ordnerweg(folder), ...relativ.split("/").filter(Boolean).map(encodeURIComponent)].join("/");
    // Ohne $select: Sonst fehlt die Download-Adresse (siehe fileInFolder).
    let adresse: string | undefined = `/drives/${target.driveId}/root:/${weg}:/children?$top=200`;
    const unterordner: string[] = [];
    while (adresse) {
      const naechste: string = adresse;
      const antwort = await beharrlich(() => graph(naechste), { bis });
      if (!antwort.ok) throw new Error(`SharePoint: ${await graphReason(antwort)}`);
      const seite = await antwort.json() as { value: Item[]; "@odata.nextLink"?: string };
      for (const e of seite.value) {
        const pfad = relativ ? `${relativ}/${e.name}` : e.name;
        if (e.folder) {
          if (!e.name.startsWith("_") || (entwuerfe && relativ === "" && e.name === ENTWURFSORDNER)) unterordner.push(pfad);
        } else if (e.file && (MARKDOWN.test(e.name) || BILD.test(e.name) || MODELL.test(e.name))) {
          dateien.push({
            id: e.id,
            path: pfad,
            size: e.size ?? 0,
            etag: e.eTag ?? null,
            modified: e.lastModifiedDateTime ?? null,
            width: e.image?.width ?? null,
            height: e.image?.height ?? null,
          });
          const url = e["@microsoft.graph.downloadUrl"];
          if (url && MARKDOWN.test(e.name)) downloads.set(e.id, url);
        }
      }
      if (dateien.length > MAX_DATEIEN) {
        throw new Abweisung(`Im Ordner „${folder}“ liegen mehr als ${MAX_DATEIEN} Dateien. Ist unter Ablage der richtige Ordner eingetragen?`, 409);
      }
      adresse = seite["@odata.nextLink"];
    }
    return unterordner;
  };

  // Ebene für Ebene, mehrere Ordner zugleich: Jede Quelle hat ihren eigenen
  // Bildordner, nacheinander dauerte allein das Auflisten zu lange.
  let ebene = [""];
  for (let tiefe = 0; tiefe <= 6 && ebene.length; tiefe++) {
    const darunter: string[] = [];
    await nebenlaeufig(ebene, 6, async (ordner) => void darunter.push(...await besuche(ordner)));
    ebene = darunter;
  }
  dateien.sort((a, b) => (a.path < b.path ? -1 : 1));
  return { dateien, downloads };
}

/**
 * Die Dateien zu den Bild- und Modellpfaden, soweit der Aufrufer sie sehen darf: Mitglieder
 * mit ihrem eigenen Schlüssel, Gäste über ihren Freigabelink.
 */
function nachschlagen(wer: Anmeldung | null, admin: SupabaseClient, pfade: string[], share: unknown) {
  if (wer) return wer.alsNutzer.from("library_images").select("path, item_id").in("path", pfade);
  if (typeof share !== "string" || !share) throw new Abweisung("Nicht angemeldet.", 401);
  return admin.rpc("library_share_files", { _token: share, _paths: pfade });
}

/** Alle Zeilen einer Abfrage; Supabase gibt je Anfrage höchstens 1000 heraus. */
async function alle<T>(
  abfrage: (von: number, bis: number) => PromiseLike<{ data: unknown; error: { message: string } | null }>,
): Promise<T[]> {
  const zeilen: T[] = [];
  for (;;) {
    const { data, error } = await abfrage(zeilen.length, zeilen.length + 499);
    if (error) throw new Error(error.message);
    const teil = (data ?? []) as T[];
    if (!teil.length) return zeilen;
    zeilen.push(...teil);
  }
}

/** Der Zwischenspeicher der Texte in library_file_texts. */
function textspeicher(admin: SupabaseClient): Textspeicher {
  const tabelle = () => admin.from("library_file_texts");
  return {
    async fassungen() {
      const zeilen = await alle<GemerkterText>((von, bis) => tabelle().select("path, etag").order("path").range(von, bis));
      return new Map(zeilen.map((z) => [z.path, z.etag]));
    },
    texte: () => alle<GemerkterText>((von, bis) => tabelle().select("path, etag, content").order("path").range(von, bis)),
    async merken(zeilen) {
      const { error } = await tabelle().upsert(zeilen);
      if (error) throw new Error(error.message);
    },
    async vergessen(pfade) {
      // In Stücken: Die Pfade stehen in der Adresse der Anfrage.
      for (let i = 0; i < pfade.length; i += 100) {
        const { error } = await tabelle().delete().in("path", pfade.slice(i, i + 100));
        if (error) throw new Error(error.message);
      }
    },
  };
}

bediene("library-files", async (req) => {
  const wer = await anmeldung(req);
  const body = await req.json().catch(() => ({}));
  const admin = wer?.admin ?? dienstzugang();
  const action = String(body.action ?? "");

  const { data: einstellung } = await admin.from("library_settings").select("site_url, folder").maybeSingle();
  const siteUrl = (einstellung?.site_url as string | null) ?? "";
  const folder = String(einstellung?.folder ?? "Bibliothek").replace(/^\/+|\/+$/g, "");

  const target = async () => {
    if (!siteUrl) throw new Abweisung("Für die Wissensbibliothek ist noch keine SharePoint-Website eingetragen (Pflege → Ablage).", 409);
    const fehlt = missingSecrets();
    if (fehlt.length) throw new Abweisung(`SharePoint ist nicht eingerichtet. Es fehlt: ${fehlt.join(", ")}.`, 409);
    try {
      return await resolveTarget(siteUrl);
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
      const { dateien, downloads } = await auflisten(t, folder, body.entwuerfe === true, beginn + LADEZEIT_MS);
      // Markdown gleich mitliefern: Das sind ein paar Kilobyte je Datei, und
      // der Browser braucht sie alle, um zu wissen, was es gibt.
      const texte = dateien.filter((d) => MARKDOWN.test(d.path));
      const adressen = new Map(texte.map((d) => [d.path, downloads.get(d.id)]));
      const bis = teilweise ? Date.now() + LADEZEIT_TEILWEISE_MS : beginn + LADEZEIT_MS;
      const speicher = textspeicher(admin);
      const offen = await texteNachladen(texte, speicher, async ({ path }) => {
        const adresse = adressen.get(path);
        return adresse ? await textAbrufen(adresse, { bis }) : { fehler: "SharePoint nennt keine Adresse" };
      }, bis);
      if (teilweise && offen) return json({ offen, gesamt: texte.length });
      await texteEinsetzen(texte, speicher);
      for (const d of texte) if (d.text == null) console.error(`Nicht gelesen: ${d.path} – ${d.fehler}`);
      return json({ site: t.siteName, folder, files: dateien });
    }

    case "urls": {
      const pfade = (Array.isArray(body.paths) ? body.paths : []).map(String).slice(0, 100);
      if (!pfade.length) return json({ urls: {} });
      const { data: bilder, error } = await nachschlagen(wer, admin, pfade, body.share);
      if (error) throw error;
      if (!bilder?.length) return json({ urls: {} });
      const t = await target();
      const urls: Record<string, { full: string; preview: string | null }> = {};

      for (let i = 0; i < bilder.length; i += 20) {
        const teil = bilder.slice(i, i + 20) as { path: string; item_id: string }[];
        const antwort = await graphJson<{ responses: { id: string; status: number; body: Item }[] }>("/$batch", {
          method: "POST",
          body: JSON.stringify({
            requests: teil.map((b, n) => ({
              id: String(n),
              method: "GET",
              url: `/drives/${t.driveId}/items/${encodeURIComponent(b.item_id)}?$expand=thumbnails`,
            })),
          }),
        });
        for (const r of antwort.responses) {
          const b = teil[Number(r.id)];
          const item = r.body;
          // Die Kennung stammt aus der Datenbank, aber geprüft wird trotzdem:
          // Nur was im Ordner der Bibliothek liegt, bekommt eine Adresse.
          if (r.status !== 200 || !isInFolder(item.parentReference?.path, folder)) continue;
          const full = item["@microsoft.graph.downloadUrl"];
          if (!full) continue;
          urls[b.path] = { full, preview: item.thumbnails?.[0]?.large?.url ?? null };
        }
      }
      return json({ urls });
    }

    case "modell": {
      const pfad = String(body.path ?? "");
      const { data: treffer, error } = await nachschlagen(wer, admin, [pfad], body.share);
      if (error) throw error;
      const [modell] = (treffer ?? []) as { item_id: string }[];
      if (!modell || !MODELL.test(pfad)) throw new Abweisung("Dieses 3D-Modell gibt es hier nicht.", 404);
      const t = await target();
      const adresse = `/drives/${t.driveId}/items/${encodeURIComponent(modell.item_id)}`;
      const item = await graphJson<Item>(`${adresse}?$select=id,name,parentReference`);
      if (!isInFolder(item.parentReference?.path, folder)) throw new Abweisung("Dieses 3D-Modell gibt es hier nicht.", 404);
      const datei = await graph(`${adresse}/content`);
      if (!datei.ok) throw new Error(`SharePoint: ${await graphReason(datei)}`);
      // supabase-js liest nur diesen Typ als Binärdaten, `model/gltf-binary` als Text.
      return new Response(datei.body, { headers: { ...corsHeaders, "Content-Type": "application/octet-stream" } });
    }

    default:
      throw new Abweisung(`Unbekannte Aktion „${action}“.`, 400);
  }
});
