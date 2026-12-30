import { buchWartet, type Buchabgabe } from "../_shared/buchabgabe.ts";
import { dienstzugang, type SupabaseClient } from "../_shared/datenbank.ts";
import {
  createUploadSession, dateiSpalten, deleteFile, ensureFolder, fileInFolder, FOLDER, graph, graphJson, graphReason, INBOX, isInFolder, LESEFASSUNGEN,
  lesefassungLoeschen, neuerOrdner, resolveTarget, safeFileName, scanDateien, scanOrdnerLoeschen, TEILE, type DriveItem, type SharePointTarget,
} from "../_shared/sharepoint.ts";
import { hatEinesDerRechte } from "../_shared/authz.ts";
import { Abweisung, bediene, corsHeadersMit, json as jsonAntwort } from "../_shared/http.ts";
import { lesefassungFehlt, type LesefassungZeile } from "../_shared/lesefassung.ts";
import { inPaketen, type SeiteMitText } from "../_shared/suchtext.ts";
import { geheimnisStimmt } from "../_shared/zugang.ts";

/**
 * Werkstatt für vorhandene Quellen – aufgerufen von der GitHub-Action
 * „Quellen nachbearbeiten“ (scripts/quellen-nachbearbeiten.ts), die keine
 * Sitzung hat.
 *
 * Abgesichert über ein eigenes gemeinsames Geheimnis (QUELLEN_TOKEN, Kopf
 * `x-quellen-token`) – nicht dasselbe wie für Sicherung oder
 * Zusammenfassung: Diese Funktion kann den Text der Quellen setzen und ihre
 * Dateien ersetzen.
 *
 * Die Dateien selbst laufen nicht durch diese Funktion: Sie gibt nur
 * Adressen heraus – zum Herunterladen (gilt Minuten, ohne Anmeldung) und
 * zum Hochladen einer neuen Fassung derselben Datei. SharePoint behält die
 * alte Fassung im Versionsverlauf.
 *
 * Aktionen (POST, JSON mit `action`):
 *   liste             Alle Quellen mit Datei in SharePoint, mit der Zahl der
 *                     Seiten, die schon Text in der Suche haben, und ob das
 *                     Lesen dem Server aufgetragen ist (`nachts`, Tabelle
 *                     source_text_jobs; `nurSuchtext`: aus dem Eingangskorb).
 *                     `lesefassungFehlt`: gross und ohne aktuelle kleinere
 *                     Fassung oder ohne Teile (Tabelle source_reading_copies).
 *   auftrag-erledigt  Den Auftrag „Text lesen“ einer Quelle löschen.
 *   auftrag-gescheitert  Das Lesen ging schief: erst morgen wieder versuchen.
 *   offen             Wie viele Aufträge warten (Text lesen, Seiten
 *                     ersetzen, Bücher fertigstellen, Lesefassungen
 *                     bauen) – damit der Lauf alle Viertelstunde ohne Arbeit gleich wieder aufhört.
 *   seiten-auftraege  Die Aufträge „Seiten ersetzen“ (Tabelle
 *                     source_page_jobs), ohne gescheiterte.
 *   seiten-erledigt   Einen Auftrag „Seiten ersetzen“ löschen, samt seinem
 *                     PDF im Posteingang.
 *   seiten-fehler     Einen Auftrag als gescheitert markieren (mit Grund);
 *                     er wird nicht noch einmal versucht.
 *   download          Download-Adresse der Datei einer Quelle.
 *   text              Text je Seite in die Suche (ersetzt, was da war).
 *   ersetzen-sitzung  Hochladeadresse für eine neue Fassung der Datei.
 *   ersetzt           Nach dem Hochladen: Grösse und Namen nachtragen.
 *   lesefassung-sitzung  Hochladeadresse für die kleinere Fassung einer
 *                     Quelle. Gibt es schon eine, wird sie ersetzt.
 *   lesefassung-fertig  Das Ergebnis vermerken: `itemId` der hochgeladenen
 *                     Fassung, ohne sie „lohnt sich nicht“, oder `fehler`.
 *                     `vonGroesse`: Grösse des Originals, aus dem sie entstand.
 *   teile-ordner      Einen leeren Ordner für das Buch in Teilen anlegen; der
 *                     bisherige kommt in den Papierkorb.
 *   teil-sitzung      Hochladeadresse für einen Teil (`von`, `bis`: PDF-Seiten).
 *   teile-fertig      Alle Teile sind oben; `vonGroesse` wie bei der Lesefassung.
 *   versionen         Versionsverlauf der Datei (neueste zuerst).
 *   wiederherstellen  Eine frühere Fassung (versionId) wieder zur aktuellen
 *                     machen – SharePoint legt dafür eine neue Fassung an,
 *                     nichts geht verloren. Grösse wird nachgetragen.
 *   eingang           Die PDFs im Posteingang (neueste zuerst).
 *   eingang-download  Download-Adresse einer Datei im Posteingang.
 *   seiten-text       Text nur für einzelne Seiten setzen ({ seite: text }).
 *   pruefung          Seiten, die neu fotografiert werden sollten
 *                     (Tabelle source_page_checks): `seiten` mit Seite und
 *                     Grund ersetzt die Liste der Quelle; mit `nur` nur die
 *                     Einträge dieser Seiten (nach dem Ersetzen von Seiten).
 *   neben-sitzung     Hochladeadresse für eine Datei neben der Datei der
 *                     Quelle, gleicher Name mit anderer Endung (`endung`,
 *                     etwa „md“). Eine vorhandene wird ersetzt.
 *   buecher           Gescannte Bücher, deren PDF der Server bauen soll
 *                     (Tabelle scan_projects, Auftrag vom Gerät).
 *   buch-dateien      Die Dateien eines solchen Buches im Ordner
 *                     Scanner/<projekt>, mit Download-Adressen.
 *   buch-hochladen    Hochladeadresse für sein PDF (Quellensammlung/<epoch>
 *                     oder mit `eingang: true` der Posteingang).
 *   buch-hochgeladen  Das hochgeladene PDF vermerken: Scheitert danach
 *                     etwas, lädt der nächste Lauf nicht noch einmal hoch.
 *   buch-fertig       Dem Ziel des Scans folgen (`weiche`: neue Quelle, an
 *                     eine Quelle hängen, Posteingang) – mit den Rechten
 *                     dessen, der gescannt hat –, das Lesen bestellen,
 *                     Ordner und Eintrag des Buches löschen.
 *   buch-fehler       Das Fertigstellen ging schief (mit Grund); das Gerät
 *                     zeigt es und kann einen neuen Auftrag stellen.
 *   doppelt-loeschen  Eine doppelt angelegte Quelle entfernen – nur, wenn es
 *                     eine ältere mit gleichem Titel und gleicher Grösse
 *                     gibt. Die Datei geht in den Papierkorb der Website
 *                     (93 Tage wiederherstellbar).
 *   txt-loeschen      Eine Textdatei (fertige OCR, .txt) entfernen, deren
 *                     Inhalt das PDF (pdfId) jetzt selbst durchsuchbar hat –
 *                     nur, wenn das PDF mindestens 100 Seiten und mindestens
 *                     die Hälfte seiner Seiten mit Text in der Suche hat.
 *                     Die Datei geht in den Papierkorb der Website.
 *   kopie-loeschen    Eine Kopie eines PDFs (anders komprimiert, anderer
 *                     Name) entfernen – nur, wenn das Original (originalId)
 *                     ein PDF mit gleich vielen Seiten ist und mindestens
 *                     100 Seiten und die Hälfte seiner Seiten mit Text hat.
 */

const KOPF = corsHeadersMit("x-quellen-token");
const json = (daten: unknown, status = 200) => jsonAntwort(daten, status, KOPF);

/** Ein gescheitertes Lesen wartet so lange, bevor der Lauf es noch einmal versucht. */
const NEUER_VERSUCH_MS = 20 * 60 * 60 * 1000;

/** Gründe, aus denen eine Seite neu fotografiert werden sollte (source_page_checks.reason). */
const GRUENDE = new Set(["unscharf", "kopf"]);

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

interface Buch extends Buchabgabe {
  id: string;
  title: string;
  created_by: string;
  finish_item_id: string | null;
}

/** Der Titel einer Quelle als Name für Dateien und Ordner, die neben ihr entstehen. */
const quellenName = (titel: string) => safeFileName(safeFileName(titel.replace(/\.pdf$/i, "")).slice(0, 120));

/** Je Quelle, was über ihre Lesefassung vermerkt ist. */
async function lesefassungen(admin: SupabaseClient): Promise<Map<string, LesefassungZeile>> {
  const { data, error } = await admin.from("source_reading_copies").select("source_id, item_id, of_size, error, tried_at, parts_of_size, parts_tried_at");
  if (error) throw error;
  return new Map((data ?? []).map((z) => [z.source_id as string, z as LesefassungZeile]));
}

async function lesefassungVon(admin: SupabaseClient, sourceId: string): Promise<string | null> {
  const { data, error } = await admin.from("source_reading_copies").select("item_id").eq("source_id", sourceId).maybeSingle();
  if (error) throw error;
  return (data?.item_id as string | null | undefined) ?? null;
}

async function teileVon(admin: SupabaseClient, sourceId: string): Promise<string | null> {
  const { data, error } = await admin.from("source_reading_copies").select("parts_folder_id").eq("source_id", sourceId).maybeSingle();
  if (error) throw error;
  return (data?.parts_folder_id as string | null | undefined) ?? null;
}

/**
 * Die Datei der Quelle ist eine andere: Lesefassung und Teile zeigen noch den alten
 * Stand. Die Grösse allein verrät das nicht sicher, deshalb ausdrücklich.
 */
async function lesefassungVeraltet(admin: SupabaseClient, sourceId: string): Promise<void> {
  const { error } = await admin.from("source_reading_copies").update({ of_size: 0, parts_of_size: null, parts_tried_at: null }).eq("source_id", sourceId);
  if (error) throw error;
}

/**
 * Schreibt den Suchtext von Seiten über den alten. Nicht erst löschen: Bricht
 * die Datenbank danach ab, stünde die Quelle ganz ohne Suchtext da.
 */
async function suchtextSchreiben(admin: SupabaseClient, fileKey: string, seiten: SeiteMitText[]): Promise<void> {
  await inPaketen(seiten, async (paket) => {
    const { error } = await admin.from("source_pages").upsert(
      paket.map((s) => ({ file_key: fileKey, page: s.seite, body: s.text.slice(0, 200000), created_by: null })),
      { onConflict: "file_key,page" },
    );
    return error;
  });
}

/** Löscht eine Quelle mit Text, Datei, Lesefassung und Teilen. */
async function quelleLoeschen(admin: SupabaseClient, target: SharePointTarget, q: { id: string; drive_item_id: string }): Promise<void> {
  const daneben = [await lesefassungVon(admin, q.id), await teileVon(admin, q.id)];
  await admin.from("source_pages").delete().eq("file_key", q.drive_item_id);
  const { error } = await admin.from("sources").delete().eq("id", q.id);
  if (error) throw error;
  await deleteFile(target, q.drive_item_id);
  for (const id of daneben) if (id) await lesefassungLoeschen(target, id);
}

/** Bücher, deren PDF der Server bauen soll, das älteste zuerst. */
async function wartendeBuecher(admin: SupabaseClient): Promise<Buch[]> {
  const { data, error } = await admin.from("scan_projects")
    .select("id, title, created_by, finish_requested_at, finish_failed_at, finish_item_id")
    .not("finish_requested_at", "is", null).order("finish_requested_at");
  if (error) throw error;
  return ((data ?? []) as Buch[]).filter(buchWartet);
}

/**
 * Aufträge „Text lesen“, die jetzt dran sind.
 *
 * @returns Je Datei, ob nur der Suchtext gebildet werden soll (Datei aus dem
 *          Eingangskorb) statt auch die Textebene im PDF (Scan vom Handy).
 */
async function textAuftraege(admin: SupabaseClient): Promise<Map<string, boolean>> {
  const { data, error } = await admin.from("source_text_jobs").select("file_key, tried_at, nur_suchtext");
  if (error) throw error;
  const grenze = Date.now() - NEUER_VERSUCH_MS;
  return new Map((data ?? [])
    .filter((a) => !a.tried_at || Date.parse(a.tried_at as string) < grenze)
    .map((a) => [a.file_key as string, a.nur_suchtext === true]));
}

bediene("quellen-werkstatt", async (req) => {
  if (!geheimnisStimmt(req.headers.get("x-quellen-token"), Deno.env.get("QUELLEN_TOKEN"))) {
    throw new Abweisung("Nicht berechtigt", 401);
  }
  const admin = dienstzugang();
  const body = await req.json().catch(() => ({}));
  const action = String(body.action ?? "");

  const target = async () => {
    const { data } = await admin.from("app_settings").select("sharepoint_site_url").maybeSingle();
    const site = (data?.sharepoint_site_url as string | null) ?? "";
    if (!site) throw new Error("Es ist keine SharePoint-Website eingetragen.");
    return await resolveTarget(site);
  };
  const buch = async (): Promise<Buch> => {
    const projekt = String(body.projekt ?? "");
    if (!UUID.test(projekt)) throw new Error("Unbekanntes Buch.");
    const { data, error } = await admin.from("scan_projects")
      .select("id, title, created_by, finish_requested_at, finish_failed_at, finish_item_id").eq("id", projekt).maybeSingle();
    if (error) throw error;
    if (!data || !buchWartet(data as Buch)) throw new Error("Dieses Buch wartet nicht aufs Fertigstellen.");
    return data as Buch;
  };
  const quelle = async () => {
    const { data } = await admin.from("sources")
      .select("id, title, drive_item_id, file_name, file_size").eq("id", String(body.sourceId ?? "")).maybeSingle();
    if (!data?.drive_item_id) throw new Error("Diese Quelle hat keine Datei in SharePoint.");
    return data as { id: string; title: string; drive_item_id: string; file_name: string | null; file_size: number | null };
  };

  switch (action) {
    case "liste": {
      const { data: quellen, error } = await admin.from("sources")
        .select("id, title, epoch, file_name, file_size, mime_type, drive_item_id")
        .not("drive_item_id", "is", null).order("created_at");
      if (error) throw error;
      const { data: dateien } = await admin.rpc("source_text_files");
      const seiten = new Map(((dateien ?? []) as { file_key: string; pages: number }[]).map((d) => [d.file_key, d.pages]));
      const nachts = await textAuftraege(admin);
      const klein = await lesefassungen(admin);
      return json({
        quellen: (quellen ?? []).map((q) => ({
          ...q,
          textSeiten: seiten.get(q.drive_item_id as string) ?? 0,
          nachts: nachts.has(q.drive_item_id as string),
          nurSuchtext: nachts.get(q.drive_item_id as string) === true,
          lesefassungFehlt: lesefassungFehlt(q, klein.get(q.id as string)),
        })),
      });
    }

    case "auftrag-erledigt": {
      const q = await quelle();
      const { error } = await admin.from("source_text_jobs").delete().eq("file_key", q.drive_item_id);
      if (error) throw error;
      return json({ ok: true });
    }

    case "auftrag-gescheitert": {
      const q = await quelle();
      const { error } = await admin.from("source_text_jobs").update({ tried_at: new Date().toISOString() }).eq("file_key", q.drive_item_id);
      if (error) throw error;
      return json({ ok: true });
    }

    case "offen": {
      const [{ data: quellen, error: e1 }, { count: seiten, error: e2 }, auftraege, buecher, klein] = await Promise.all([
        admin.from("sources").select("id, drive_item_id, file_name, mime_type, file_size").not("drive_item_id", "is", null),
        admin.from("source_page_jobs").select("id", { count: "exact", head: true }).is("error", null),
        textAuftraege(admin),
        wartendeBuecher(admin),
        lesefassungen(admin),
      ]);
      if (e1 || e2) throw e1 ?? e2;
      // Ein Scan im Posteingang wartet, bis er einer Quelle gehört.
      const text = (quellen ?? []).filter((q) => auftraege.has(q.drive_item_id as string)).length;
      const fehlend = (quellen ?? []).filter((q) => lesefassungFehlt(q, klein.get(q.id as string))).length;
      return json({ text, seiten: seiten ?? 0, buecher: buecher.length, lesefassungen: fehlend });
    }

    case "seiten-auftraege": {
      const { data, error } = await admin.from("source_page_jobs")
        .select("id, source_id, pages, inbox_item_id").is("error", null).order("created_at");
      if (error) throw error;
      return json({
        auftraege: (data ?? []).map((a) => ({ id: a.id, sourceId: a.source_id, seiten: a.pages, eingang: a.inbox_item_id })),
      });
    }

    case "seiten-erledigt": {
      const { data: auftrag, error } = await admin.from("source_page_jobs")
        .select("id, inbox_item_id").eq("id", String(body.auftragId ?? "")).maybeSingle();
      if (error) throw error;
      if (!auftrag) return json({ ok: true });
      const t = await target();
      const r = await graph(`/drives/${t.driveId}/items/${encodeURIComponent(auftrag.inbox_item_id)}`);
      if (r.ok) {
        const item = await r.json() as DriveItem;
        // Nur aus dem Posteingang löschen – nie eine Datei einer Quelle.
        if (isInFolder(item.parentReference?.path, INBOX)) {
          const weg = await graph(`/drives/${t.driveId}/items/${encodeURIComponent(item.id)}`, { method: "DELETE" });
          if (!weg.ok && weg.status !== 404) throw new Error(`SharePoint: ${await graphReason(weg)}`);
        }
      } else if (r.status !== 404) throw new Error(`SharePoint: ${await graphReason(r)}`);
      const { error: loeschen } = await admin.from("source_page_jobs").delete().eq("id", auftrag.id);
      if (loeschen) throw loeschen;
      return json({ ok: true });
    }

    case "seiten-fehler": {
      const { error } = await admin.from("source_page_jobs")
        .update({ error: String(body.fehler ?? "unbekannt").slice(0, 500) }).eq("id", String(body.auftragId ?? ""));
      if (error) throw error;
      return json({ ok: true });
    }

    case "download": {
      const q = await quelle();
      const item = await fileInFolder(await target(), q.drive_item_id);
      const url = item["@microsoft.graph.downloadUrl"];
      if (!url) throw new Error("SharePoint hat keine Download-Adresse geliefert.");
      return json({ url, name: item.name, size: item.size ?? null });
    }

    case "text": {
      const q = await quelle();
      const seiten = Array.isArray(body.seiten) ? (body.seiten as unknown[]).map((s) => String(s ?? "")) : null;
      if (!seiten) throw new Error("Es fehlen die Seiten.");
      if (seiten.length > 5000) throw new Error("Mehr als 5000 Seiten nimmt die Suche nicht an.");
      await suchtextSchreiben(admin, q.drive_item_id, seiten.map((text, i) => ({ seite: i + 1, text })));
      const { error: weg } = await admin.from("source_pages").delete().eq("file_key", q.drive_item_id).gt("page", seiten.length);
      if (weg) throw weg;
      return json({ seiten: seiten.length });
    }

    case "ersetzen-sitzung": {
      const q = await quelle();
      const t = await target();
      await fileInFolder(t, q.drive_item_id);
      // Dieselbe Datei (gleiche Kennung): SharePoint legt eine neue Fassung an.
      const s = await graphJson<{ uploadUrl: string }>(
        `/drives/${t.driveId}/items/${encodeURIComponent(q.drive_item_id)}/createUploadSession`,
        { method: "POST", body: JSON.stringify({ item: { "@microsoft.graph.conflictBehavior": "replace" } }) }
      );
      return json({ uploadUrl: s.uploadUrl });
    }

    case "ersetzt": {
      const q = await quelle();
      const item = await fileInFolder(await target(), q.drive_item_id);
      await admin.from("sources").update({ file_size: item.size ?? null, file_name: item.name ?? q.file_name }).eq("id", q.id);
      await lesefassungVeraltet(admin, q.id);
      return json({ size: item.size ?? null });
    }

    case "lesefassung-sitzung": {
      const q = await quelle();
      const t = await target();
      const bisher = await lesefassungVon(admin, q.id);
      if (bisher) {
        const r = await graph(`/drives/${t.driveId}/items/${encodeURIComponent(bisher)}/createUploadSession`, {
          method: "POST", body: JSON.stringify({ item: { "@microsoft.graph.conflictBehavior": "replace" } }),
        });
        if (r.ok) return json({ uploadUrl: (await r.json() as { uploadUrl: string }).uploadUrl });
        // 404: in SharePoint von Hand gelöscht – dann eine neue anlegen.
        if (r.status !== 404) throw new Error(`SharePoint: ${await graphReason(r)}`);
      }
      await ensureFolder(t);
      const ordner = await ensureFolder(t, LESEFASSUNGEN, FOLDER);
      const name = `${quellenName(q.title)} (kleine Fassung).pdf`;
      const s = await graphJson<{ uploadUrl: string }>(
        `/drives/${t.driveId}/items/${encodeURIComponent(ordner.id)}:/${encodeURIComponent(name)}:/createUploadSession`,
        { method: "POST", body: JSON.stringify({ item: { "@microsoft.graph.conflictBehavior": "rename" } }) }
      );
      return json({ uploadUrl: s.uploadUrl });
    }

    case "lesefassung-fertig": {
      const q = await quelle();
      const t = await target();
      const fehler = body.fehler ? String(body.fehler).slice(0, 500) : null;
      const item = body.itemId ? await fileInFolder(t, String(body.itemId)) : null;
      const bisher = await lesefassungVon(admin, q.id);
      // Nach einem Fehler bleibt die bisherige vermerkt, damit der nächste
      // Bau sie ersetzt; lohnt sich keine mehr, ist sie überflüssig.
      if (bisher && !item && !fehler) await lesefassungLoeschen(t, bisher);
      const { error } = await admin.from("source_reading_copies").upsert({
        source_id: q.id,
        item_id: item?.id ?? (fehler ? bisher : null),
        file_size: item?.size ?? null,
        of_size: fehler ? 0 : Number(body.vonGroesse) || 0,
        error: fehler,
        tried_at: new Date().toISOString(),
      });
      if (error) throw error;
      return json({ ok: true });
    }

    case "teile-ordner": {
      const q = await quelle();
      const t = await target();
      const bisher = await teileVon(admin, q.id);
      if (bisher) await lesefassungLoeschen(t, bisher);
      await ensureFolder(t);
      const ordner = await neuerOrdner(t, await ensureFolder(t, TEILE, FOLDER), quellenName(q.title));
      // Gleich vermerkt: So findet der nächste Versuch auch einen halb
      // gefüllten Ordner wieder und räumt ihn weg.
      const { data, error } = await admin.from("source_reading_copies")
        .update({ parts_folder_id: ordner.id, parts_of_size: null, parts_tried_at: new Date().toISOString() })
        .eq("source_id", q.id).select("source_id");
      if (error) throw error;
      if (!data?.length) throw new Error("Zu dieser Quelle ist noch keine Lesefassung vermerkt.");
      return json({ ok: true });
    }

    case "teil-sitzung": {
      const q = await quelle();
      const t = await target();
      const ordner = await teileVon(admin, q.id);
      const [von, bis] = [Number(body.von), Number(body.bis)];
      if (!ordner || !Number.isInteger(von) || !Number.isInteger(bis) || von < 1 || bis < von) throw new Error("Es fehlen Ordner oder Seiten.");
      const nummer = (n: number) => String(n).padStart(3, "0");
      const name = `${quellenName(q.title)}, PDF-Seiten ${nummer(von)}-${nummer(bis)}.pdf`;
      const s = await graphJson<{ uploadUrl: string }>(
        `/drives/${t.driveId}/items/${encodeURIComponent(ordner)}:/${encodeURIComponent(name)}:/createUploadSession`,
        { method: "POST", body: JSON.stringify({ item: { "@microsoft.graph.conflictBehavior": "replace" } }) }
      );
      return json({ uploadUrl: s.uploadUrl });
    }

    case "teile-fertig": {
      const q = await quelle();
      const { error } = await admin.from("source_reading_copies")
        .update({ parts_of_size: Number(body.vonGroesse) || null }).eq("source_id", q.id);
      if (error) throw error;
      return json({ ok: true });
    }

    case "versionen": {
      const q = await quelle();
      const t = await target();
      const v = await graphJson<{ value: { id: string; lastModifiedDateTime?: string; size?: number }[] }>(
        `/drives/${t.driveId}/items/${encodeURIComponent(q.drive_item_id)}/versions`
      );
      return json({ versionen: v.value.map((x) => ({ id: x.id, zeit: x.lastModifiedDateTime ?? null, size: x.size ?? null })) });
    }

    case "wiederherstellen": {
      const q = await quelle();
      const t = await target();
      const vid = String(body.versionId ?? "");
      if (!vid) throw new Error("Es fehlt die Version.");
      const resp = await graph(
        `/drives/${t.driveId}/items/${encodeURIComponent(q.drive_item_id)}/versions/${encodeURIComponent(vid)}/restoreVersion`,
        { method: "POST" }
      );
      if (!resp.ok) throw new Error(`SharePoint: ${await graphReason(resp)}`);
      const item = await fileInFolder(t, q.drive_item_id);
      await admin.from("sources").update({ file_size: item.size ?? null }).eq("id", q.id);
      await lesefassungVeraltet(admin, q.id);
      return json({ size: item.size ?? null });
    }

    case "eingang": {
      const t = await target();
      const r = await graph(
        `/drives/${t.driveId}/root:/${encodeURIComponent(INBOX)}:/children?$select=id,name,size,file,createdDateTime&$top=200`
      );
      if (r.status === 404) return json({ dateien: [] });
      if (!r.ok) throw new Error(`SharePoint: ${await graphReason(r)}`);
      const { value } = await r.json() as { value: (DriveItem & { createdDateTime?: string })[] };
      const dateien = value.filter((d) => d.file && /\.pdf$/i.test(d.name))
        .map((d) => ({ id: d.id, name: d.name, size: d.size ?? null, zeit: d.createdDateTime ?? null }))
        .sort((a, b) => String(b.zeit).localeCompare(String(a.zeit)));
      return json({ dateien });
    }

    case "eingang-download": {
      const t = await target();
      const item = await graphJson<DriveItem>(`/drives/${t.driveId}/items/${encodeURIComponent(String(body.itemId ?? ""))}`);
      if (!isInFolder(item.parentReference?.path, INBOX)) throw new Error("Diese Datei liegt nicht im Posteingang.");
      const url = item["@microsoft.graph.downloadUrl"];
      if (!url) throw new Error("SharePoint hat keine Download-Adresse geliefert.");
      return json({ url, name: item.name });
    }

    case "seiten-text": {
      const q = await quelle();
      const seiten = (body.seiten ?? {}) as Record<string, unknown>;
      const nummern = Object.keys(seiten).map(Number).filter((n) => Number.isInteger(n) && n >= 1 && n <= 5000);
      if (!nummern.length) throw new Error("Es fehlen die Seiten.");
      await suchtextSchreiben(admin, q.drive_item_id, nummern.map((n) => ({ seite: n, text: String(seiten[String(n)] ?? "") })));
      return json({ seiten: nummern.length });
    }

    case "pruefung": {
      const q = await quelle();
      const seiten = Array.isArray(body.seiten) ? body.seiten as { seite?: unknown; grund?: unknown }[] : [];
      const eintraege = seiten
        .map((x) => ({ source_id: q.id, page: Number(x.seite), reason: String(x.grund ?? "") }))
        .filter((x) => Number.isInteger(x.page) && x.page >= 1 && x.page <= 5000 && GRUENDE.has(x.reason));
      let weg = admin.from("source_page_checks").delete().eq("source_id", q.id);
      if (Array.isArray(body.nur)) {
        const nur = (body.nur as unknown[]).map(Number).filter((n) => Number.isInteger(n) && n >= 1);
        if (!nur.length) return json({ seiten: 0 });
        weg = weg.in("page", nur);
      }
      const { error: e1 } = await weg;
      if (e1) throw e1;
      if (eintraege.length) {
        const { error } = await admin.from("source_page_checks").insert(eintraege);
        if (error) throw error;
      }
      return json({ seiten: eintraege.length });
    }

    case "neben-sitzung": {
      const q = await quelle();
      const endung = String(body.endung ?? "");
      if (!/^[a-z0-9]{1,5}$/.test(endung)) throw new Error("Unbekannte Endung.");
      const t = await target();
      const item = await fileInFolder(t, q.drive_item_id);
      const ordner = item.parentReference?.id;
      if (!ordner || !item.name) throw new Error("Der Ordner der Datei ist unbekannt.");
      const name = item.name.replace(/\.[^.]+$/, "") + "." + endung;
      const s = await graphJson<{ uploadUrl: string }>(
        `/drives/${t.driveId}/items/${encodeURIComponent(ordner)}:/${encodeURIComponent(name)}:/createUploadSession`,
        { method: "POST", body: JSON.stringify({ item: { "@microsoft.graph.conflictBehavior": "replace" } }) }
      );
      return json({ uploadUrl: s.uploadUrl, name });
    }

    case "buecher": {
      const buecher = await wartendeBuecher(admin);
      return json({ buecher: buecher.map((b) => ({ id: b.id, titel: b.title, pdf: b.finish_item_id })) });
    }

    case "buch-dateien": {
      const b = await buch();
      return json({ dateien: await scanDateien(await target(), b.id) });
    }

    case "buch-hochladen": {
      await buch();
      const name = String(body.name ?? "").trim();
      if (!name) throw new Error("Dateiname fehlt.");
      const t = await target();
      const eingang = body.eingang === true;
      await ensureFolder(t, eingang ? INBOX : FOLDER);
      return json({ uploadUrl: await createUploadSession(t, String(body.epoch ?? ""), name, eingang) });
    }

    case "buch-hochgeladen": {
      const b = await buch();
      const { error } = await admin.from("scan_projects").update({ finish_item_id: String(body.driveItemId ?? "") }).eq("id", b.id);
      if (error) throw error;
      return json({ ok: true });
    }

    case "buch-fertig": {
      const b = await buch();
      if (!b.finish_item_id) throw new Error("Das PDF ist noch nicht hochgeladen.");
      const wer = b.created_by;
      const { data: mitglied } = await admin.rpc("is_member", { _user_id: wer });
      if (mitglied !== true) throw new Error("Wer das Buch gescannt hat, ist kein Mitglied mehr.");
      const weiche = (body.weiche ?? {}) as Record<string, unknown>;
      const art = String(weiche.art ?? "");
      const t = await target();
      let sourceId: string | null = null;
      if (art === "eingang") {
        const item = await graphJson<DriveItem>(`/drives/${t.driveId}/items/${encodeURIComponent(b.finish_item_id)}`);
        if (!isInFolder(item.parentReference?.path, INBOX)) throw new Error("Das PDF liegt nicht im Posteingang.");
      } else {
        const item = await fileInFolder(t, b.finish_item_id);
        // Brach ein früherer Lauf nach dem Eintragen ab, gibt es die Quelle schon.
        const { data: schon } = await admin.from("sources").select("id").eq("drive_item_id", item.id).maybeSingle();
        if (schon) {
          sourceId = schon.id as string;
        } else if (art === "neu") {
          const epoch = String(weiche.epoch ?? "").slice(0, 100);
          const folderId = weiche.folderId == null ? null : String(weiche.folderId);
          if (folderId !== null && !UUID.test(folderId)) throw new Error("Unbekannter Ordner.");
          const { data, error } = await admin.from("sources").insert({
            epoch,
            title: String(body.titel ?? item.name).slice(0, 300),
            content: `Datei: ${item.name}`,
            folder_id: folderId,
            created_by: wer,
            ...dateiSpalten(item),
          }).select("id").single();
          if (error) throw new Error(`Quelle nicht angelegt: ${error.message}`);
          sourceId = data.id as string;
        } else if (art === "quelle") {
          const id = String(weiche.sourceId ?? "");
          const { data: ziel } = await admin.from("sources").select("id, created_by").eq("id", id).maybeSingle();
          if (!ziel) throw new Error("Die Quelle, an die der Scan soll, gibt es nicht mehr.");
          // Dieselbe Regel wie beim Nachreichen einer Datei im Browser.
          if (ziel.created_by !== wer && !(await hatEinesDerRechte(admin, wer, ["system.integrations"]))) {
            throw new Error("Eine Datei nachreichen darf, wer die Quelle angelegt hat, oder wer die Dateiablage verwaltet.");
          }
          const { error } = await admin.from("sources").update({ ...dateiSpalten(item), file_path: null, file_missing: false }).eq("id", id);
          if (error) throw error;
          sourceId = id;
        } else {
          throw new Error(`Unbekanntes Ziel: ${art || "(keines)"}`);
        }
      }
      const { error: auftrag } = await admin.from("source_text_jobs").insert({ file_key: b.finish_item_id, created_by: wer });
      // 23505: schon bestellt.
      if (auftrag && auftrag.code !== "23505") throw auftrag;
      await scanOrdnerLoeschen(t, b.id);
      const { error: weg } = await admin.from("scan_projects").delete().eq("id", b.id);
      if (weg) throw weg;
      return json({ sourceId });
    }

    case "buch-fehler": {
      const b = await buch();
      const { error } = await admin.from("scan_projects")
        .update({ finish_failed_at: new Date().toISOString(), finish_error: String(body.fehler ?? "unbekannt").slice(0, 500) })
        .eq("id", b.id);
      if (error) throw error;
      return json({ ok: true });
    }

    case "doppelt-loeschen": {
      const q = await quelle();
      const { data: ich } = await admin.from("sources").select("created_at").eq("id", q.id).single();
      const { data: andere } = await admin.from("sources").select("id, drive_item_id")
        .eq("title", q.title).eq("file_size", q.file_size ?? -1).neq("id", q.id)
        .lt("created_at", ich!.created_at as string).not("drive_item_id", "is", null);
      const bleibt = (andere ?? []).find((a) => a.drive_item_id !== q.drive_item_id);
      if (!bleibt) throw new Error("Keine ältere Quelle mit gleichem Titel und gleicher Grösse – nicht gelöscht.");
      const { count } = await admin.from("library_sources").select("*", { count: "exact", head: true }).eq("collection_source_id", q.id);
      if (count) throw new Error("Auf diese Quelle wird verwiesen – nicht gelöscht.");
      await quelleLoeschen(admin, await target(), q);
      return json({ geloescht: q.id, bleibt: bleibt.id });
    }

    case "kopie-loeschen": {
      const q = await quelle();
      const { data: original } = await admin.from("sources").select("id, title, drive_item_id, file_name")
        .eq("id", String(body.originalId ?? "")).maybeSingle();
      const istPdf = (n: string | null | undefined) => /\.pdf$/i.test(n ?? "");
      if (!original?.drive_item_id || original.id === q.id || original.drive_item_id === q.drive_item_id) throw new Error("originalId ist keine andere Quelle mit Datei – nicht gelöscht.");
      if (!istPdf(q.file_name ?? q.title) || !istPdf((original.file_name as string | null) ?? (original.title as string))) throw new Error("Beide müssen PDFs sein – nicht gelöscht.");
      const zahl = async (key: string, nurText: boolean) => {
        let abfrage = admin.from("source_pages").select("*", { count: "exact", head: true }).eq("file_key", key);
        if (nurText) abfrage = abfrage.neq("body", "");
        return (await abfrage).count ?? 0;
      };
      const [seitenKopie, seitenOriginal, mitText] = await Promise.all([zahl(q.drive_item_id, false), zahl(original.drive_item_id as string, false), zahl(original.drive_item_id as string, true)]);
      if (!seitenKopie || seitenKopie !== seitenOriginal) throw new Error(`Seitenzahl verschieden (${seitenKopie} / ${seitenOriginal}) – nicht gelöscht.`);
      if (mitText < 100 || mitText < seitenOriginal / 2) throw new Error(`Das Original hat erst ${mitText} von ${seitenOriginal} Seiten mit Text – nicht gelöscht.`);
      const { count } = await admin.from("library_sources").select("*", { count: "exact", head: true }).eq("collection_source_id", q.id);
      if (count) throw new Error("Auf diese Quelle wird verwiesen – nicht gelöscht.");
      await quelleLoeschen(admin, await target(), q);
      return json({ geloescht: q.id, original: original.id, seiten: seitenOriginal });
    }

    case "txt-loeschen": {
      const q = await quelle();
      if (!/\.txt$/i.test(q.file_name ?? q.title)) throw new Error("Das ist keine Textdatei (.txt) – nicht gelöscht.");
      const { data: pdf } = await admin.from("sources").select("id, title, drive_item_id, file_name")
        .eq("id", String(body.pdfId ?? "")).maybeSingle();
      if (!pdf?.drive_item_id || !/\.pdf$/i.test((pdf.file_name as string | null) ?? (pdf.title as string))) throw new Error("pdfId ist kein PDF der Sammlung – nicht gelöscht.");
      const { count: alle } = await admin.from("source_pages").select("*", { count: "exact", head: true }).eq("file_key", pdf.drive_item_id);
      const { count: mitText } = await admin.from("source_pages").select("*", { count: "exact", head: true }).eq("file_key", pdf.drive_item_id).neq("body", "");
      if ((mitText ?? 0) < 100 || (mitText ?? 0) < (alle ?? 0) / 2) throw new Error(`Das PDF hat erst ${mitText ?? 0} von ${alle ?? 0} Seiten mit Text – nicht gelöscht.`);
      const { count } = await admin.from("library_sources").select("*", { count: "exact", head: true }).eq("collection_source_id", q.id);
      if (count) throw new Error("Auf diese Quelle wird verwiesen – nicht gelöscht.");
      await quelleLoeschen(admin, await target(), q);
      return json({ geloescht: q.id, pdf: pdf.id, seitenMitText: mitText });
    }

    default:
      throw new Abweisung(`Unbekannte Aktion: ${action}`, 400);
  }
}, { kopf: KOPF });
