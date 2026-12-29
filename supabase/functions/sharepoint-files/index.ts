import { type SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2";
import { anmeldung, requirePermission } from "../_shared/authz.ts";
import {
  createUploadSession, deleteFile, ensureFolder, fileInFolder, FOLDER, INBOX, lesefassungLoeschen, listUnsorted,
  missingSecrets, moveIntoCollection, previewUrl, resolveTarget, sameSite, SCANNER, scanDateien, scanHochladeAdresse,
  scanOrdnerLoeschen, SICHERUNGEN, uploadBytes, type DriveItem,
} from "../_shared/sharepoint.ts";
import { corsHeaders } from "../_shared/http.ts";
import { lesefassungGilt } from "../_shared/lesefassung.ts";

/**
 * Die Dateien der Quellensammlung in SharePoint.
 *
 * Die Datei selbst läuft nie durch diese Funktion: Hochgeladen wird vom
 * Browser direkt zu Microsoft (über eine Hochladeadresse, die diese Funktion
 * besorgt), heruntergeladen über eine Adresse, die nur Minuten gilt. Hier
 * wird nur geprüft, wer was darf, und die Quelle in der Datenbank gepflegt.
 * Deshalb spielen weder Dateigrösse noch Laufzeitgrenzen der Edge Functions
 * eine Rolle – bis auf „move", das eine Datei aus dem Supabase-Speicher
 * herüberträgt und dort nur Dateien bis 25 MB findet.
 *
 * Wer was darf, entscheiden dieselben Regeln wie für die Tabelle `sources`:
 * sehen und hochladen alle Mitglieder, löschen und ändern nur, wer die Quelle
 * angelegt hat. Die Einstellungen und das Verschieben brauchen
 * `system.integrations`.
 *
 * Aktionen (POST, JSON mit `action`):
 *   status          Ist SharePoint erreichbar? Für die Verwaltung.
 *   settings        Ablage umschalten und Website eintragen.
 *   upload-session  Hochladeadresse für eine neue Datei (mit `inbox: true` in
 *                   den Posteingang, sonst in die Quellensammlung).
 *   register        Die hochgeladene Datei als Quelle anlegen.
 *   attach          Eine hochgeladene Datei an eine bestehende Quelle hängen.
 *   download-url    Adresse zum Ansehen oder Herunterladen.
 *   preview-url     Vorschau zum Einbetten, blättert seitenweise.
 *                   Beide nehmen mit `lesefassung: true` die kleinere Fassung
 *                   fürs Handy, solange sie zum Original passt.
 *   delete          Quelle löschen, die Datei geht in den Papierkorb der Website.
 *   move            Eine Datei aus dem Supabase-Speicher nach SharePoint tragen.
 *   inbox           Was im Eingangskorb liegt und noch zu keiner Quelle gehört.
 *   claim           Eine Datei aus dem Eingangskorb einer Quelle zuordnen und
 *                   bei einem PDF das Lesen für die Suche bestellen.
 *   scan-hochladen  Hochladeadressen für Dateien eines angefangenen Buches
 *                   (Ordner Scanner/<projekt>, Tabelle scan_projects).
 *   scan-dateien    Seine Dateien mit Download-Adressen (alle oder `namen`).
 *   scan-loeschen   Ordner und Eintrag eines angefangenen Buches löschen.
 *   Die drei gelten nur für eigene Bücher (RLS auf scan_projects).
 */

/** Dateinamen im Ordner eines Buches: Kennungen des Scanners, nichts anderes. */
const SCAN_NAME = /^[A-Za-z0-9_-]{1,80}\.(jpg|json)$/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const json = (status: number, body: Record<string, unknown>) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });

class Refusal extends Error {
  constructor(message: string, readonly status = 403) {
    super(message);
  }
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    // asUser: im Namen des Aufrufers – dann gelten die Regeln der Datenbank,
    // und niemand kann über diese Funktion mehr, als er ohnehin darf.
    const wer = await anmeldung(req);
    if (!wer) throw new Refusal("Nicht angemeldet.", 401);
    const { user, alsNutzer: asUser, admin } = wer;

    const body = await req.json().catch(() => ({}));
    const action = String(body.action ?? "");

    const { data: settings } = await admin
      .from("app_settings").select("sharepoint_site_url").maybeSingle();
    const siteUrl = (settings?.sharepoint_site_url as string | null) ?? "";

    const target = async () => {
      if (!siteUrl) throw new Refusal("Es ist noch keine SharePoint-Website eingetragen (Verwaltung → Dateiablage).", 409);
      return await resolveTarget(siteUrl);
    };

    // Die Sicherungen und der Ordner der Wissensbibliothek, wenn er auf dieser
    // Website liegt, gehören nicht in den Eingangskorb: Seine Dateien werden
    // von der Bibliothek eingelesen, nicht einer Quelle zugeordnet.
    const ausgenommen = async (): Promise<string[]> => {
      const { data } = await admin.from("library_settings").select("site_url, folder").maybeSingle();
      if (!data || !sameSite(data.site_url as string | null, siteUrl)) return [SICHERUNGEN, SCANNER];
      return [SICHERUNGEN, SCANNER, String(data.folder ?? "Bibliothek")];
    };

    const requireMember = async () => {
      const { data } = await admin.rpc("is_member", { _user_id: user.id });
      if (data !== true) throw new Refusal("Nur für Mitglieder.");
    };

    // Im Namen des Aufrufers gelesen: Die Policy lässt nur eigene Bücher durch.
    const eigenesBuch = async (): Promise<string> => {
      const projekt = String(body.projekt ?? "");
      if (!UUID.test(projekt)) throw new Refusal("Unbekanntes Buch.", 400);
      const { data } = await asUser.from("scan_projects").select("id").eq("id", projekt).maybeSingle();
      if (!data) throw new Refusal("Dieses Buch gibt es nicht (mehr).", 404);
      return projekt;
    };
    // Mit dem Schlüssel des Aufrufers: Sieht er die Quelle nicht, bekommt er
    // auch keine Datei.
    const dateiDerQuelle = async (): Promise<string> => {
      const id = String(body.sourceId ?? "");
      const { data: source } = await asUser.from("sources").select("drive_item_id, file_size").eq("id", id).maybeSingle();
      if (!source?.drive_item_id) throw new Refusal("Diese Quelle hat keine Datei in SharePoint.", 404);
      if (body.lesefassung !== true) return source.drive_item_id;
      const { data: klein } = await asUser.from("source_reading_copies").select("item_id, of_size").eq("source_id", id).maybeSingle();
      return lesefassungGilt(klein, source.file_size) ?? source.drive_item_id;
    };
    const scanNamen = (max: number): string[] => {
      const namen = Array.isArray(body.namen) ? body.namen.map(String) : [];
      if (namen.length > max || namen.some((n: string) => !SCAN_NAME.test(n))) throw new Refusal("Ungültige Dateinamen.", 400);
      return namen;
    };

    switch (action) {
      case "status": {
        await requirePermission(admin, user.id, "system.integrations", "Keine Berechtigung für die Dateiablage.");
        const fehlt = missingSecrets();
        if (fehlt.length > 0) return json(200, { ok: false, fehler: `Es fehlen die Geheimnisse ${fehlt.join(", ")}.` });
        // Geprüft wird die mitgeschickte Adresse, wenn es eine gibt – so lässt
        // sie sich testen, bevor sie gespeichert wird.
        const zuPruefen = String(body.siteUrl ?? "").trim() || siteUrl;
        if (!zuPruefen) return json(200, { ok: false, fehler: "Es ist noch keine SharePoint-Website eingetragen." });
        try {
          const t = await resolveTarget(zuPruefen);
          await ensureFolder(t);
          return json(200, { ok: true, website: t.siteName, bibliothek: t.driveName, ordner: FOLDER });
        } catch (err) {
          return json(200, { ok: false, fehler: err instanceof Error ? err.message : String(err) });
        }
      }

      case "settings": {
        // Hier und nicht über app_settings direkt: Die Vereinsangaben ändern
        // darf, wer system.settings hat; die Dateiablage gehört zu den
        // Schnittstellen. Und auf SharePoint umgeschaltet wird nur, wenn die
        // Verbindung steht – sonst scheiterte das nächste Hochladen.
        await requirePermission(admin, user.id, "system.integrations", "Keine Berechtigung für die Dateiablage.");
        const fileStorage = body.fileStorage === "sharepoint" ? "sharepoint" : "supabase";
        const newSiteUrl = String(body.siteUrl ?? "").trim().replace(/\/+$/, "") || null;
        if (fileStorage === "sharepoint") {
          if (!newSiteUrl) throw new Refusal("Für SharePoint fehlt die Adresse der Website.", 400);
          const fehlt = missingSecrets();
          if (fehlt.length > 0) throw new Refusal(`Es fehlen die Geheimnisse ${fehlt.join(", ")}.`, 409);
          await ensureFolder(await resolveTarget(newSiteUrl));
        }
        const { error } = await admin.from("app_settings")
          .update({ file_storage: fileStorage, sharepoint_site_url: newSiteUrl })
          .eq("id", true);
        if (error) throw new Error(error.message);
        return json(200, { ok: true });
      }

      case "upload-session": {
        await requireMember();
        const fileName = String(body.fileName ?? "").trim();
        if (!fileName) throw new Refusal("Dateiname fehlt.", 400);
        const t = await target();
        // Ein Scan, der noch keiner Quelle zugeordnet werden kann, geht in
        // den Posteingang; dort ordnet ihn der Eingangskorb später zu.
        const inbox = body.inbox === true;
        await ensureFolder(t, inbox ? INBOX : FOLDER);
        const uploadUrl = await createUploadSession(t, String(body.epoch ?? ""), fileName, inbox);
        return json(200, { uploadUrl });
      }

      case "register": {
        await requireMember();
        const item = await fileInFolder(await target(), String(body.driveItemId ?? ""));
        const { data, error } = await asUser.from("sources").insert({
          epoch: String(body.epoch ?? ""),
          title: String(body.title ?? item.name).slice(0, 300),
          content: `Datei: ${item.name}`,
          folder_id: body.folderId ?? null,
          created_by: user.id,
          ...fileColumns(item),
        }).select("id").single();
        if (error) throw new Error(`Quelle nicht angelegt: ${error.message}`);
        return json(200, { ok: true, id: data.id });
      }

      case "attach": {
        const sourceId = String(body.sourceId ?? "");
        await requireOwnerOr(asUser, admin, user.id, sourceId);
        const item = await fileInFolder(await target(), String(body.driveItemId ?? ""));
        const { error } = await admin.from("sources")
          .update({ ...fileColumns(item), file_path: null, file_missing: false })
          .eq("id", sourceId);
        if (error) throw new Error(error.message);
        return json(200, { ok: true });
      }

      case "download-url": {
        const itemId = await dateiDerQuelle();
        const item = await fileInFolder(await target(), itemId);
        const downloadUrl = item["@microsoft.graph.downloadUrl"];
        if (!downloadUrl) throw new Error("SharePoint hat keine Download-Adresse geliefert.");
        return json(200, { url: downloadUrl, name: item.name, mimeType: item.file?.mimeType ?? null, size: item.size ?? null });
      }

      case "preview-url": {
        const itemId = await dateiDerQuelle();
        return json(200, { url: await previewUrl(await target(), itemId) });
      }

      case "delete": {
        const sourceId = String(body.sourceId ?? "");
        const { data: source } = await asUser.from("sources")
          .select("drive_item_id, file_path").eq("id", sourceId).maybeSingle();
        if (!source) throw new Refusal("Diese Quelle gibt es nicht.", 404);
        // Vor dem Löschen: Der Eintrag verschwindet mit der Quelle.
        const { data: klein } = await admin.from("source_reading_copies").select("item_id").eq("source_id", sourceId).maybeSingle();
        // Die Datenbank entscheidet, ob gelöscht werden darf – erst danach die Datei.
        const { data: deleted, error } = await asUser.from("sources").delete().eq("id", sourceId).select("id");
        if (error) throw new Error(error.message);
        if (!deleted || deleted.length === 0) throw new Refusal("Löschen darf nur, wer die Quelle angelegt hat.");
        if (source.drive_item_id) {
          const t = await target();
          await deleteFile(t, source.drive_item_id);
          if (klein?.item_id) await lesefassungLoeschen(t, klein.item_id);
        } else if (source.file_path) {
          await admin.storage.from("internal-files").remove([source.file_path]);
        }
        return json(200, { ok: true });
      }

      case "move": {
        await requirePermission(admin, user.id, "system.integrations", "Keine Berechtigung für die Dateiablage.");
        return json(200, await moveOne(admin, await target(), String(body.sourceId ?? "")));
      }

      case "inbox": {
        // Der Eingangskorb zeigt alles, was in der Bibliothek liegt und zu
        // keiner Quelle gehört – deshalb nur für die Dateiablage-Verwaltung.
        await requirePermission(admin, user.id, "system.integrations", "Keine Berechtigung für die Dateiablage.");
        const t = await target();
        await ensureFolder(t, INBOX);
        const dateien = await listUnsorted(t, 300, await ausgenommen());
        const { data: belegt } = await admin.from("sources")
          .select("drive_item_id").not("drive_item_id", "is", null);
        // Neue Fotos für Seiten einer Quelle warten hier nur auf den Server.
        const { data: tausch } = await admin.from("source_page_jobs").select("inbox_item_id");
        const bekannt = new Set([
          ...(belegt ?? []).map((z) => z.drive_item_id as string),
          ...(tausch ?? []).map((z) => z.inbox_item_id as string),
        ]);
        return json(200, { ordner: INBOX, dateien: dateien.filter((d) => !bekannt.has(d.id)) });
      }

      case "claim": {
        await requirePermission(admin, user.id, "system.integrations", "Keine Berechtigung für die Dateiablage.");
        const driveItemId = String(body.driveItemId ?? "");
        if (!driveItemId) throw new Refusal("Es ist keine Datei ausgewählt.", 400);
        const t = await target();
        const sourceId = String(body.sourceId ?? "");

        if (sourceId) {
          const { data: source } = await admin.from("sources")
            .select("id, epoch, drive_item_id").eq("id", sourceId).maybeSingle();
          if (!source) throw new Refusal("Diese Quelle gibt es nicht.", 404);
          if (source.drive_item_id) throw new Refusal("Diese Quelle hat schon eine Datei.", 409);
          const item = await moveIntoCollection(t, driveItemId, source.epoch ?? "", await ausgenommen());
          const { error } = await admin.from("sources")
            .update({ ...fileColumns(item), file_path: null, file_missing: false }).eq("id", sourceId);
          if (error) throw new Error(error.message);
          await lesenBestellen(admin, item, user.id);
          return json(200, { ok: true, id: sourceId, name: item.name });
        }

        const epoch = String(body.epoch ?? "").trim();
        if (!epoch) throw new Refusal("Für eine neue Quelle fehlt die Epoche.", 400);
        const item = await moveIntoCollection(t, driveItemId, epoch, await ausgenommen());
        const { data, error } = await asUser.from("sources").insert({
          epoch,
          title: String(body.title ?? item.name).slice(0, 300),
          content: `Datei: ${item.name}`,
          folder_id: body.folderId ?? null,
          created_by: user.id,
          ...fileColumns(item),
        }).select("id").single();
        if (error) throw new Error(`Quelle nicht angelegt: ${error.message}`);
        await lesenBestellen(admin, item, user.id);
        return json(200, { ok: true, id: data.id, name: item.name });
      }

      case "scan-hochladen": {
        const projekt = await eigenesBuch();
        const namen = scanNamen(20);
        const t = await target();
        await ensureFolder(t, SCANNER);
        await ensureFolder(t, projekt, SCANNER);
        const urls: Record<string, string> = {};
        for (const n of namen) urls[n] = await scanHochladeAdresse(t, projekt, n);
        return json(200, { urls });
      }

      case "scan-dateien": {
        const projekt = await eigenesBuch();
        const namen = Array.isArray(body.namen) ? scanNamen(50) : undefined;
        return json(200, { dateien: await scanDateien(await target(), projekt, namen) });
      }

      case "scan-loeschen": {
        const projekt = await eigenesBuch();
        await scanOrdnerLoeschen(await target(), projekt);
        const { error } = await asUser.from("scan_projects").delete().eq("id", projekt);
        if (error) throw new Error(error.message);
        return json(200, { ok: true });
      }

      default:
        throw new Refusal(`Unbekannte Aktion: ${action || "(keine)"}`, 400);
    }
  } catch (err) {
    const status = err instanceof Refusal ? err.status : 500;
    return json(status, { error: err instanceof Error ? err.message : String(err) });
  }
});

/**
 * Bestellt für eine zugeordnete PDF-Datei das Lesen beim Server (Modus
 * auftraege von „Quellen nachbearbeiten“), nur für den Suchtext. Hat ein
 * Scan vom Handy schon einen Auftrag, bleibt seiner: Dort ergänzt der Server
 * auch die Textebene im PDF.
 */
async function lesenBestellen(admin: SupabaseClient, item: DriveItem, wer: string): Promise<void> {
  const pdf = (item.file?.mimeType ?? "").includes("pdf") || /\.pdf$/i.test(item.name);
  if (!pdf) return;
  const { error } = await admin.from("source_text_jobs")
    .upsert({ file_key: item.id, created_by: wer, nur_suchtext: true }, { onConflict: "file_key", ignoreDuplicates: true });
  // Die Zuordnung steht schon; ohne Auftrag lässt sich der Text noch von Hand lesen.
  if (error) console.error(`Lesen nicht bestellt: ${error.message}`);
}

function fileColumns(item: DriveItem) {
  return {
    drive_item_id: item.id,
    file_name: item.name,
    file_size: item.size ?? null,
    mime_type: item.file?.mimeType ?? null,
  };
}

/** Wer die Quelle angelegt hat – oder wer die Dateiablage verwaltet. */
async function requireOwnerOr(asUser: SupabaseClient, admin: SupabaseClient, userId: string, sourceId: string) {
  const { data: own } = await asUser.from("sources").select("id")
    .eq("id", sourceId).eq("created_by", userId).maybeSingle();
  if (own) return;
  await requirePermission(admin, userId, "system.integrations",
    "Eine Datei nachreichen darf, wer die Quelle angelegt hat, oder wer die Dateiablage verwaltet.");
}

/**
 * Trägt eine Datei aus dem Supabase-Speicher nach SharePoint.
 *
 * Erst hochladen, dann die Quelle umstellen, dann im Supabase-Speicher
 * löschen – in dieser Reihenfolge geht nichts verloren, wenn unterwegs etwas
 * scheitert. Fehlt die Datei im Speicher, wird die Quelle als „Datei fehlt"
 * markiert und bleibt stehen, damit jemand sie nachreichen kann.
 */
async function moveOne(
  admin: SupabaseClient,
  target: Awaited<ReturnType<typeof resolveTarget>>,
  sourceId: string
): Promise<Record<string, unknown>> {
  const { data: source, error } = await admin.from("sources")
    .select("id, epoch, file_path, drive_item_id").eq("id", sourceId).maybeSingle();
  if (error) throw new Error(error.message);
  if (!source) throw new Refusal("Diese Quelle gibt es nicht.", 404);
  if (source.drive_item_id) return { ok: true, ergebnis: "schon_da" };
  if (!source.file_path) return { ok: true, ergebnis: "ohne_datei" };

  // Manche Dateien liegen unter einem am `;` abgeschnittenen Namen – die
  // Speicher-Schnittstelle nimmt `;` in der Adresse als Trennzeichen. Findet
  // sich der volle Name nicht, deshalb der gekürzte; in SharePoint heisst die
  // Datei dann wieder richtig.
  const kandidaten = [source.file_path];
  if (source.file_path.includes(";")) kandidaten.push(source.file_path.split(";")[0]);
  let blob: Blob | null = null;
  for (const pfad of kandidaten) {
    const { data } = await admin.storage.from("internal-files").download(pfad);
    if (data) { blob = data; break; }
  }
  if (!blob) {
    await admin.from("sources").update({ file_missing: true }).eq("id", sourceId);
    return { ok: true, ergebnis: "fehlt" };
  }

  const name = source.file_path.split("/").pop()!.replace(/^\d+_/, "");
  await ensureFolder(target);
  const uploadUrl = await createUploadSession(target, source.epoch ?? "", name);
  const item = await uploadBytes(uploadUrl, new Uint8Array(await blob.arrayBuffer()));

  const { error: updateError } = await admin.from("sources")
    .update({ ...fileColumns(item), file_path: null, file_missing: false })
    .eq("id", sourceId);
  if (updateError) throw new Error(`Hochgeladen, aber die Quelle ist nicht umgestellt: ${updateError.message}`);

  // Beide Namen: Das Löschen geht über den Rumpf der Anfrage und trifft den
  // vollen Namen genau – den gibt es aber nicht, wenn er abgeschnitten war.
  await admin.storage.from("internal-files").remove(kandidaten);
  return { ok: true, ergebnis: "verschoben", groesse: item.size ?? null };
}
