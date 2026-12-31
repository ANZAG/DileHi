import { invokeFunction } from "@/lib/functionError";
import { folgeDownload, speichereAls } from "@/lib/herunterladen";

/**
 * Dateien der Quellensammlung in SharePoint – die Seite im Browser.
 *
 * Hochgeladen wird in Stücken: Die Edge Function `sharepoint-files` besorgt nur
 * die Hochladeadresse und legt danach die Quelle an. Deshalb gilt die Grenze
 * von Supabase (50 MB je Datei) hier nicht – ein Scan hat bis zu 500 MB.
 */

/** Graph verlangt Stücke, die ein Vielfaches von 320 KiB sind. */
export const CHUNK = 320 * 1024 * 32; // 10 MiB

export interface DriveItem {
  id: string;
  name: string;
  size?: number;
  file?: { mimeType?: string };
}

/** Die Bereiche, in denen eine Datei hochgeladen wird: [erstes, letztes] Byte. */
export function chunkRanges(total: number, chunk = CHUNK): [number, number][] {
  if (total <= 0) return [];
  const ranges: [number, number][] = [];
  for (let start = 0; start < total; start += chunk) {
    ranges.push([start, Math.min(start + chunk, total) - 1]);
  }
  return ranges;
}

/**
 * Eine Datei nach SharePoint laden. `onProgress` bekommt einen Anteil 0…1.
 *
 * Ein Stück, das scheitert, wird bis zu dreimal neu geschickt. Bei einer
 * 466-MB-Datei über ein Vereinsheim-WLAN ist ein einzelner Aussetzer kein
 * Grund, von vorn anzufangen.
 */
export async function uploadToSharePoint(
  file: File,
  epoch: string,
  onProgress: (fraction: number) => void,
  fetchImpl: typeof fetch = fetch,
  /** In den Posteingang statt nach Quellensammlung/<Epoche>. */
  inbox = false
): Promise<DriveItem> {
  const { uploadUrl } = await invokeFunction<{ uploadUrl: string }>("sharepoint-files", {
    body: { action: "upload-session", fileName: file.name, size: file.size, epoch, inbox },
  });

  const ranges = chunkRanges(file.size);
  if (ranges.length === 0) throw new Error("Die Datei ist leer.");

  for (const [start, end] of ranges) {
    let response: Response | null = null;
    for (let attempt = 1; attempt <= 3; attempt++) {
      try {
        // Keine Anmeldung an diese Adresse: Sie gilt von selbst, und Graph
        // lehnt einen Authorization-Kopf dort ab.
        response = await fetchImpl(uploadUrl, {
          method: "PUT",
          headers: { "Content-Range": `bytes ${start}-${end}/${file.size}` },
          body: file.slice(start, end + 1),
        });
        if (response.status < 500) break;
      } catch {
        response = null;
      }
      await new Promise((r) => setTimeout(r, 1000 * attempt));
    }
    if (!response) throw new Error("Die Verbindung zu SharePoint ist abgerissen.");
    onProgress((end + 1) / file.size);
    if (response.status === 200 || response.status === 201) return (await response.json()) as DriveItem;
    if (response.status !== 202) {
      throw new Error(`SharePoint hat das Hochladen abgelehnt (${response.status}).`);
    }
  }
  throw new Error("SharePoint hat das Hochladen nicht abgeschlossen.");
}

/** Die hochgeladene Datei als neue Quelle anlegen. */
export function registerSource(input: {
  driveItemId: string;
  title: string;
  epoch: string;
  folderId: string | null;
}) {
  return invokeFunction<{ ok: boolean; id: string }>("sharepoint-files", {
    body: { action: "register", ...input },
  });
}

/** Eine hochgeladene Datei an eine bestehende Quelle hängen („Datei fehlt“). */
export function attachFile(sourceId: string, driveItemId: string) {
  return invokeFunction("sharepoint-files", { body: { action: "attach", sourceId, driveItemId } });
}

/**
 * Adresse zum Ansehen oder Herunterladen. Gilt nur kurz.
 *
 * @param wahl.lesefassung Die kleinere Fassung fürs Handy; gibt es keine
 *                         passende, kommt das Original.
 * @param wahl.ansehen     Zum Einbinden als Bild statt zum Speichern.
 */
export function downloadUrl(sourceId: string, wahl: { lesefassung?: boolean; ansehen?: boolean } = {}) {
  return invokeFunction<Abholung>("sharepoint-files", { body: { action: "download-url", sourceId, ...wahl } });
}

interface Abholung {
  url: string;
  name: string;
  mimeType: string | null;
  size: number | null;
  /** Der Server reicht die Datei selbst durch; grosse holt der Browser dann in Stücken. */
  inStuecken?: boolean;
}

/** Ab dieser Grösse in Stücken: Der Server beendet jede Antwort nach 150 Sekunden. */
const GROSS = 40 * 1024 * 1024;

/**
 * Speichert die Datei einer Quelle auf dem Gerät.
 *
 * @param onProgress Bekommt bei grossen Dateien den geladenen Anteil 0…1.
 */
export async function quelleSpeichern(sourceId: string, lesefassung: boolean, onProgress?: (anteil: number) => void): Promise<void> {
  const { url, name, size, mimeType, inStuecken } = await downloadUrl(sourceId, { lesefassung });
  if (!inStuecken || !size || size <= GROSS) return folgeDownload(url);
  speichereAls(await ladeInStuecken(url, size, mimeType, onProgress), name);
}

/** Holt eine Datei in Ausschnitten und setzt sie zusammen. */
export async function ladeInStuecken(
  url: string, size: number, mimeType: string | null, onProgress?: (anteil: number) => void, fetchImpl: typeof fetch = fetch
): Promise<Blob> {
  const teile: Blob[] = [];
  for (const [von, bis] of chunkRanges(size)) {
    teile.push(await ladeAusschnitt(url, von, bis, fetchImpl));
    onProgress?.((bis + 1) / size);
  }
  return new Blob(teile, { type: mimeType ?? "" });
}

/** Holt die Bytes `von` bis einschliesslich `bis`, bei einem Aussetzer bis zu dreimal. */
export async function ladeAusschnitt(url: string, von: number, bis: number, fetchImpl: typeof fetch = fetch): Promise<Blob> {
  for (let versuch = 1; ; versuch++) {
    try {
      const antwort = await fetchImpl(url, { headers: { Range: `bytes=${von}-${bis}` } });
      const teil = antwort.status === 206 ? await antwort.blob() : null;
      if (teil?.size === bis - von + 1) return teil;
    } catch {
      // Abgerissen: wie ein unvollständiges Stück noch einmal.
    }
    if (versuch >= 3) throw new Error("Die Verbindung ist beim Herunterladen abgerissen.");
    await new Promise((r) => setTimeout(r, 1000 * versuch));
  }
}

/**
 * Vorschau, die seitenweise blättert und deshalb auch grosse Scans zeigt: in
 * `url` die von SharePoint zum Einbetten, in `pdf` die Datei für `PdfAnzeige`.
 *
 * @param lesefassung Wie bei `downloadUrl`.
 */
export function previewUrl(sourceId: string, lesefassung = false) {
  return invokeFunction<{ url?: string; pdf?: { adresse: string; groesse: number } }>("sharepoint-files", {
    body: { action: "preview-url", sourceId, lesefassung },
  });
}

/** Quelle löschen; eine Datei in SharePoint geht in den Papierkorb der Website. */
export function deleteSourceWithFile(sourceId: string) {
  return invokeFunction("sharepoint-files", { body: { action: "delete", sourceId } });
}
