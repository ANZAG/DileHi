import {
  abholAdresse, graph, graphJson, graphReason, inhaltsweg, isInFolder, vorschauAdresse, wirdDurchgereicht,
} from "../_shared/sharepoint.ts";
import { nebenlaeufig } from "../_shared/abruf.ts";

/** Was Graph über eine Datei oder einen Ordner sagt. */
export interface Item {
  id: string;
  name: string;
  eTag?: string;
  size?: number;
  lastModifiedDateTime?: string;
  file?: { mimeType?: string };
  folder?: { childCount?: number };
  image?: { width?: number; height?: number };
  parentReference?: { path?: string };
  thumbnails?: { large?: { url?: string } }[];
  "@microsoft.graph.downloadUrl"?: string;
}

/**
 * Führt etwas im Laufwerk der Bibliothek aus und nimmt dafür das gemerkte: Es
 * zu ermitteln kostet zwei Anfragen an SharePoint, vor jedem Bild. Findet sich
 * dort nichts (`null`), wird es neu ermittelt.
 */
export async function mitLaufwerk<T>(
  gemerkt: string | null,
  ermitteln: () => Promise<string>,
  tun: (driveId: string) => Promise<T | null>,
): Promise<T | null> {
  if (gemerkt) {
    const ergebnis = await tun(gemerkt);
    if (ergebnis !== null) return ergebnis;
  }
  const driveId = await ermitteln();
  return driveId === gemerkt ? null : await tun(driveId);
}

/**
 * Schlägt Dateien im Laufwerk nach, je Bildpfad. Was nicht im Ordner der
 * Bibliothek liegt, fehlt: Die Kennung stammt aus der Datenbank, geprüft wird
 * trotzdem.
 *
 * @param zusatz Anhang an jede Anfrage, etwa `?$expand=thumbnails`.
 * @returns `bekannt` ist falsch, wenn SharePoint keine einzige der Dateien kennt.
 */
export async function dateienNachschlagen(
  driveId: string,
  folder: string,
  bilder: { path: string; item_id: string }[],
  zusatz = "",
): Promise<{ dateien: Map<string, Item>; bekannt: boolean }> {
  const dateien = new Map<string, Item>();
  let bekannt = false;
  // Mehr als 20 Anfragen nimmt Graph je Bündel nicht an.
  const buendel = Array.from({ length: Math.ceil(bilder.length / 20) }, (_, i) => bilder.slice(i * 20, i * 20 + 20));
  await nebenlaeufig(buendel, 5, async (teil) => {
    const antwort = await graphJson<{ responses: { id: string; status: number; body: Item }[] }>("/$batch", {
      method: "POST",
      body: JSON.stringify({
        requests: teil.map((b, n) => ({
          id: String(n),
          method: "GET",
          url: `/drives/${driveId}/items/${encodeURIComponent(b.item_id)}${zusatz}`,
        })),
      }),
    });
    for (const r of antwort.responses) {
      if (r.status !== 200) continue;
      bekannt = true;
      if (isInFolder(r.body.parentReference?.path, folder)) dateien.set(teil[Number(r.id)].path, r.body);
    }
  });
  return { dateien, bekannt };
}

/**
 * Die Adressen zu Dateien im Laufwerk, je Bildpfad.
 *
 * @returns `null`, wenn SharePoint keine einzige der Dateien kennt.
 */
export async function adressenHolen(
  driveId: string,
  folder: string,
  bilder: { path: string; item_id: string }[],
): Promise<Record<string, { full: string; preview: string | null }> | null> {
  const durchgereicht = wirdDurchgereicht();
  const { dateien, bekannt } = await dateienNachschlagen(driveId, folder, bilder, durchgereicht ? "" : "?$expand=thumbnails");
  const urls: Record<string, { full: string; preview: string | null }> = {};
  for (const [path, item] of dateien) {
    const full = await abholAdresse({ driveId }, item);
    if (!full) continue;
    urls[path] = {
      full,
      preview: durchgereicht ? await vorschauAdresse({ driveId }, item) : item.thumbnails?.[0]?.large?.url ?? null,
    };
  }
  return bekannt ? urls : null;
}

/**
 * Die Datei eines 3D-Modells.
 *
 * @returns `null`, wenn es sie im Laufwerk nicht gibt oder sie nicht im Ordner der Bibliothek liegt.
 */
export async function modellHolen(driveId: string, folder: string, itemId: string): Promise<Response | null> {
  const [angaben, inhalt] = await Promise.all([
    graph(`/drives/${driveId}/items/${encodeURIComponent(itemId)}?$select=id,name,parentReference`),
    graph(inhaltsweg(driveId, itemId)),
  ]);
  if (angaben.status !== 404) {
    for (const antwort of [angaben, inhalt]) {
      if (!antwort.ok) throw new Error(`SharePoint: ${await graphReason(antwort)}`);
    }
    if (isInFolder((await angaben.json() as Item).parentReference?.path, folder)) return inhalt;
  }
  await inhalt.body?.cancel();
  return null;
}
