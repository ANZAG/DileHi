import { createClient, type SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2";
import { corsHeadersMit } from "../_shared/http.ts";
import {
  ensureFolder, graph, graphJson, graphReason, missingSecrets, resolveTarget, safeFileName, SICHERUNGEN,
  type DriveItem,
} from "../_shared/sharepoint.ts";

/**
 * Vollständiger Abzug der Datenbank – ohne Datenbank-Passwort.
 *
 * Ohne Verbindungszeichenfolge fällt `pg_dump` von außen aus. Der Abzug
 * entsteht deshalb hier mit dem Service-Role-Schlüssel aus der Umgebung und
 * wird von außen nur abgeholt und verschlüsselt abgelegt.
 *
 * Abgesichert über ein eigenes Geheimnis (BACKUP_TOKEN), denn ein
 * Zeitplandienst hat keine Sitzung. Nicht dasselbe wie für die
 * Tageszusammenfassung: Diese Funktion gibt den gesamten Datenbestand heraus.
 *
 * In Abschnitten, weil source_pages allein grösser ist als der Speicher einer
 * Edge Function (rund 150 MB). Der Sicherungslauf (.github/workflows/backup.yml)
 * fragt erst die Übersicht ab
 *   { "teil": "liste", "files": true|false }
 * und dann jede Tabelle Stück für Stück
 *   { "teil": "tabelle", "name": "…", "ab": 0 }
 * bis `weiter` null ist, und setzt sie selbst zusammen. Die fertige,
 * verschlüsselte Datei legt er über
 *   { "teil": "ablage", "name": "dilehi-sicherung-….tar.gz.gpg" }
 * zusätzlich in SharePoint ab, wenn die Dateiablage dort eingerichtet ist.
 */

const corsHeaders = corsHeadersMit("x-backup-token");

/** So lange bleiben Sicherungen in SharePoint liegen. */
const AUFBEWAHRUNG_TAGE = 90;

/** PostgREST liefert höchstens 1000 Zeilen je Anfrage. */
const PAGE = 1000;

/** Höchstens so viel Text je Abschnitt; mit JSON und Objekten braucht er ein Mehrfaches an Speicher. */
const ABSCHNITT_ZEICHEN = 12_000_000;
const MAX_STORAGE_DEPTH = 6;

interface Tabelle {
  table_name: string;
  approx_rows: number;
  key_columns: string[];
  columns: string[];
}

interface StorageEntry {
  bucket: string;
  name: string;
  size: number | null;
  mimetype: string | null;
  updated_at: string | null;
  url?: string;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  const expected = Deno.env.get("BACKUP_TOKEN");
  const provided = req.headers.get("x-backup-token");
  if (!expected || provided !== expected) {
    return json({ error: "Nicht berechtigt" }, 401);
  }

  let body: { teil?: string; files?: boolean; name?: string; ab?: number } = {};
  try {
    body = (await req.json()) ?? {};
  } catch {
    // Kein Rumpf: dann die Übersicht ohne Dateien.
  }

  const admin = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!
  );

  if (body.teil === "ablage") {
    try {
      return json(await ablageOeffnen(admin, String(body.name ?? "")), 200);
    } catch (err) {
      return json({ error: err instanceof Error ? err.message : String(err) }, 502);
    }
  }

  const { data: manifest, error: manifestError } = await admin.rpc("backup_manifest");
  if (manifestError) {
    return json({ error: `Tabellenliste nicht lesbar: ${manifestError.message}` }, 500);
  }
  const tabellen = (manifest ?? []) as Tabelle[];

  if (body.teil === "tabelle") {
    const tabelle = tabellen.find((t) => t.table_name === body.name);
    if (!tabelle) return json({ error: `Unbekannte Tabelle: ${body.name}` }, 400);
    return json(await abschnitt(admin, tabelle, Math.max(0, Number(body.ab) || 0)), 200);
  }

  const warnungen: string[] = [];
  const { data: ddl, error: ddlError } = await admin.rpc("backup_schema_ddl");
  if (ddlError) warnungen.push(`Schema: ${ddlError.message}`);

  // Nur die Liste plus zeitlich begrenzte Adressen: Die Dateien selbst
  // sprengten den Speicher; der Sicherungslauf lädt sie einzeln nach.
  let dateien: StorageEntry[] = [];
  if (body.files === true) {
    const { data: buckets, error: bucketError } = await admin.storage.listBuckets();
    if (bucketError) {
      warnungen.push(`Speicher: ${bucketError.message}`);
    } else {
      for (const bucket of buckets ?? []) {
        try {
          const found = await walkBucket(admin, bucket.id, "", 0);
          const paths = found.map((f) => f.name);
          for (let i = 0; i < paths.length; i += 100) {
            const chunk = paths.slice(i, i + 100);
            const { data: signed } = await admin.storage
              .from(bucket.id)
              .createSignedUrls(chunk, 3600);
            for (const s of signed ?? []) {
              const hit = found.find((f) => f.name === (s as { path?: string }).path);
              if (hit && s.signedUrl) hit.url = s.signedUrl;
            }
          }
          dateien = dateien.concat(found);
        } catch (err) {
          warnungen.push(`Speicher ${bucket.id}: ${err instanceof Error ? err.message : err}`);
        }
      }
    }
  }

  return json({
    erzeugt_am: new Date().toISOString(),
    hinweis:
      "Datenabzug ueber die API. Der Aufbau steht zusaetzlich als Migrationen im " +
      "Repository; schema_ddl ist der tatsaechliche Ist-Zustand der Datenbank. " +
      "Suchindizes (tsvector) und berechnete Spalten fehlen mit Absicht: Sie " +
      "entstehen beim Einspielen neu.",
    schema_ddl: ddl ?? null,
    tabellen,
    dateien,
    warnungen,
  }, 200);
});

/**
 * Liest ein Stück einer Tabelle ab Zeile `ab`, sortiert nach dem
 * Primärschlüssel – ohne feste Reihenfolge fehlten beim Weiterblättern Zeilen
 * oder kämen doppelt. Tabellen ohne Primärschlüssel sind klein; reicht ein
 * Stück nicht, sagt eine Warnung es.
 */
async function abschnitt(admin: SupabaseClient, tabelle: Tabelle, ab: number) {
  const spalten = tabelle.columns.map((s) => (/^[a-z_][a-z0-9_]*$/.test(s) ? s : `"${s}"`)).join(",");
  const zeilen: unknown[] = [];
  const warnungen: string[] = [];
  let zeichen = 0;
  let von = ab;

  for (;;) {
    let abfrage = admin.from(tabelle.table_name).select(spalten || "*");
    for (const schluessel of tabelle.key_columns) abfrage = abfrage.order(schluessel, { ascending: true });
    const { data, error } = await abfrage.range(von, von + PAGE - 1);
    if (error) {
      // Eine unlesbare Tabelle darf die übrigen nicht mitreissen – aber sie
      // muss auffallen, sonst hält man eine Teilsicherung für vollständig.
      warnungen.push(`Tabelle ${tabelle.table_name}: ${error.message}`);
      return { name: tabelle.table_name, zeilen, weiter: null, warnungen };
    }
    const stueck = data ?? [];
    zeilen.push(...stueck);
    von += stueck.length;
    zeichen += JSON.stringify(stueck).length;
    if (stueck.length < PAGE) return { name: tabelle.table_name, zeilen, weiter: null, warnungen };
    if (zeichen >= ABSCHNITT_ZEICHEN) {
      if (tabelle.key_columns.length === 0) {
        warnungen.push(`Tabelle ${tabelle.table_name}: ohne Primärschlüssel in Stücken gelesen – Reihenfolge nicht gesichert.`);
      }
      return { name: tabelle.table_name, zeilen, weiter: von, warnungen };
    }
  }
}

/**
 * Öffnet in SharePoint eine Hochladesitzung für die fertige Sicherung und
 * räumt alte Sicherungen dort ab.
 *
 * Die Adresse der Sitzung gilt ohne Anmeldung. So lädt der Sicherungslauf die
 * Datei direkt zu Microsoft, und die Zugangsdaten für SharePoint bleiben hier.
 *
 * @returns `uploadUrl` oder, wenn SharePoint nicht eingerichtet ist, `null`
 *          mit dem Grund.
 */
async function ablageOeffnen(admin: SupabaseClient, name: string) {
  if (!/^dilehi-sicherung-[\w.-]+\.gpg$/.test(name)) throw new Error(`Unerwarteter Dateiname: ${name}`);

  const { data: settings } = await admin.from("app_settings").select("sharepoint_site_url").maybeSingle();
  const siteUrl = (settings?.sharepoint_site_url as string | null) ?? "";
  if (!siteUrl) return { uploadUrl: null, grund: "Keine SharePoint-Website eingetragen (Verwaltung → Dateiablage)." };
  const fehlt = missingSecrets();
  if (fehlt.length) return { uploadUrl: null, grund: `Bei Supabase fehlen die Geheimnisse ${fehlt.join(", ")}.` };

  const target = await resolveTarget(siteUrl);
  const ordner = await ensureFolder(target, SICHERUNGEN);
  const entfernt = await alteSicherungenLoeschen(target.driveId, ordner.id);

  const weg = `${encodeURIComponent(SICHERUNGEN)}/${encodeURIComponent(safeFileName(name))}`;
  const session = await graphJson<{ uploadUrl: string }>(
    `/drives/${target.driveId}/root:/${weg}:/createUploadSession`,
    // Ein zweiter Lauf am selben Tag ersetzt den ersten, statt Kopien zu sammeln.
    { method: "POST", body: JSON.stringify({ item: { "@microsoft.graph.conflictBehavior": "replace" } }) }
  );
  return { uploadUrl: session.uploadUrl, ordner: `${target.siteName}/${SICHERUNGEN}`, entfernt };
}

/** Löscht Sicherungen im Ordner, die älter als AUFBEWAHRUNG_TAGE sind. */
async function alteSicherungenLoeschen(driveId: string, ordnerId: string): Promise<string[]> {
  const grenze = Date.now() - AUFBEWAHRUNG_TAGE * 24 * 60 * 60 * 1000;
  const entfernt: string[] = [];
  let adresse: string | undefined =
    `/drives/${driveId}/items/${encodeURIComponent(ordnerId)}/children?$select=id,name,file,createdDateTime&$top=200`;
  while (adresse) {
    const seite: { value: (DriveItem & { createdDateTime?: string })[]; "@odata.nextLink"?: string } =
      await graphJson(adresse);
    for (const eintrag of seite.value) {
      // Nur eigene Dateien: Was jemand von Hand dazulegt, bleibt.
      if (!eintrag.file || !eintrag.name.startsWith("dilehi-sicherung-")) continue;
      if (!eintrag.createdDateTime || Date.parse(eintrag.createdDateTime) >= grenze) continue;
      const antwort = await graph(`/drives/${driveId}/items/${encodeURIComponent(eintrag.id)}`, { method: "DELETE" });
      if (!antwort.ok && antwort.status !== 404) throw new Error(`SharePoint: ${await graphReason(antwort)}`);
      entfernt.push(eintrag.name);
    }
    adresse = seite["@odata.nextLink"];
  }
  return entfernt;
}

/** Speicher-Ordner sind nicht rekursiv abfragbar – also selbst hinabsteigen. */
async function walkBucket(
  admin: SupabaseClient,
  bucket: string,
  prefix: string,
  depth: number
): Promise<StorageEntry[]> {
  if (depth > MAX_STORAGE_DEPTH) return [];

  const out: StorageEntry[] = [];
  let offset = 0;

  for (;;) {
    const { data, error } = await admin.storage
      .from(bucket)
      .list(prefix, { limit: PAGE, offset });
    if (error) throw new Error(error.message);
    if (!data || data.length === 0) break;

    for (const item of data) {
      const full = prefix ? `${prefix}/${item.name}` : item.name;
      // Ordner haben keine id – daran sind sie zu erkennen.
      if (item.id === null || item.id === undefined) {
        out.push(...(await walkBucket(admin, bucket, full, depth + 1)));
      } else {
        out.push({
          bucket,
          name: full,
          size: (item.metadata?.size as number | undefined) ?? null,
          mimetype: (item.metadata?.mimetype as string | undefined) ?? null,
          updated_at: item.updated_at ?? null,
        });
      }
    }

    if (data.length < PAGE) break;
    offset += PAGE;
  }

  return out;
}

function json(body: unknown, status: number) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}
