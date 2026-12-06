import { createClient, type SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2";

/**
 * Vollständiger Abzug der Datenbank – ohne Datenbank-Passwort.
 *
 * In der Lovable-Cloud gibt es weder eine Verbindungszeichenfolge noch das
 * Passwort, `pg_dump` von außen fällt damit aus. Der Service-Role-Schlüssel
 * muss deshalb aber niemandem ausgehändigt werden: Er steht hier ohnehin in
 * der Umgebung. Der Abzug entsteht also innen; von außen wird er nur abgeholt
 * und verschlüsselt abgelegt.
 *
 * Abgesichert über ein gemeinsames Geheimnis (BACKUP_TOKEN) – wie die
 * Tageszusammenfassung, denn ein Zeitplandienst hat keine Sitzung. Bewusst ein
 * EIGENES Geheimnis und nicht dasselbe wie für die Zusammenfassung: Diese
 * Funktion gibt den gesamten Datenbestand heraus, die andere verschickt nur
 * Mails. Ein durchgesickertes Geheimnis soll nicht beides öffnen.
 *
 * In Abschnitten, seit der erkannte Text der Quellen (source_pages) dazukam:
 * Allein diese Tabelle ist grösser als der Speicher einer Edge Function
 * (rund 150 MB), und der Abzug in einem Stück scheiterte vom 23. November an
 * jeden Tag mit WORKER_RESOURCE_LIMIT. Jetzt fragt der Sicherungslauf
 * (.github/workflows/backup.yml) erst die Übersicht ab
 *   { "teil": "liste", "files": true|false }
 * und dann jede Tabelle Stück für Stück
 *   { "teil": "tabelle", "name": "…", "ab": 0 }
 * bis `weiter` null ist. Zusammengesetzt wird auf dem Rechner von GitHub.
 */

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-backup-token",
};

/** PostgREST liefert höchstens 1000 Zeilen je Anfrage. */
const PAGE = 1000;

/**
 * So viel Text höchstens je Abschnitt. Mit dem Umweg über JSON und die
 * Objekte dazwischen braucht ein Abschnitt ein Mehrfaches davon an Speicher.
 */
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

  // ── Übersicht ─────────────────────────────────────────────────────────────
  const warnungen: string[] = [];
  const { data: ddl, error: ddlError } = await admin.rpc("backup_schema_ddl");
  if (ddlError) warnungen.push(`Schema: ${ddlError.message}`);

  // ── Dateien ───────────────────────────────────────────────────────────────
  //
  // Nur die Liste plus zeitlich begrenzte Adressen. Die Dateien selbst durch
  // diese Antwort zu schleusen würde den Speicher der Funktion sprengen; sie
  // werden vom Sicherungslauf einzeln nachgeladen.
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
 * Ein Stück einer Tabelle, ab Zeile `ab`, sortiert nach dem Primärschlüssel.
 * Ohne feste Reihenfolge könnten beim Weiterblättern Zeilen doppelt
 * vorkommen oder fehlen. Tabellen ohne Primärschlüssel sind klein und kommen
 * in einem Stück; reicht eins nicht, sagt eine Warnung es.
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
