// Die Ablage der Vorschaubilder der Bibliothek. Wo sie liegen, weiss nur diese
// Datei: Ziehen sie auf einen anderen Server um, ändert sich nichts ausserhalb.

import type { SupabaseClient } from "./datenbank.ts";
import { type Anstoss, stosseAn } from "./githubAction.ts";

/** Nicht öffentlich. Lässt sich aus SharePoint jederzeit neu füllen. */
export const VORSCHAU_ABLAGE = "library-previews";

/** So lange gilt eine Adresse, und so lange behält der Browser das Bild. */
const GUELTIG_S = 24 * 60 * 60;
/** Mit weniger Rest gibt es eine neue: Die Seite fragt erst nach einer Stunde wieder nach. */
const MINDESTREST_MS = 3 * 60 * 60 * 1000;

interface Vorschau {
  path: string;
  file: string;
  address: string | null;
  address_until: string | null;
}

/**
 * Die Adressen der Vorschaubilder, je Bildpfad. Was noch keines hat, fehlt.
 *
 * Wer sie herausgibt, prüft vorher die Rechte: Die Adressen gelten ohne Anmeldung.
 */
export async function vorschauAdressen(admin: SupabaseClient, pfade: string[]): Promise<Map<string, string>> {
  const { data, error } = await admin.rpc("library_previews_current", { _paths: pfade });
  if (error) throw error;
  const zeilen = (data ?? []) as Vorschau[];
  const genug = Date.now() + MINDESTREST_MS;
  const gilt = (z: Vorschau) => z.address && z.address_until && Date.parse(z.address_until) > genug;
  const adressen = new Map(zeilen.filter(gilt).map((z) => [z.path, z.address!]));
  const faellig = zeilen.filter((z) => !gilt(z));
  if (!faellig.length) return adressen;

  const bis = new Date(Date.now() + GUELTIG_S * 1000).toISOString();
  const { data: neue, error: abgelehnt } = await admin.storage.from(VORSCHAU_ABLAGE).createSignedUrls(faellig.map((z) => z.file), GUELTIG_S);
  if (abgelehnt) throw abgelehnt;
  const jeDatei = new Map((neue ?? []).map((n) => [n.path, n.error ? null : n.signedUrl]));
  await Promise.all(faellig.map(async ({ path, file }) => {
    const address = jeDatei.get(file);
    if (address) adressen.set(path, address);
    // Ohne Datei ist der Vermerk falsch, etwa nach dem Einspielen einer
    // Sicherung. Ohne Vermerk legt der nächste Lauf das Bild neu an.
    const { error: nichtVermerkt } = address
      ? await admin.from("library_image_previews").update({ address, address_until: bis }).eq("path", path).eq("file", file)
      : await admin.from("library_image_previews").delete().eq("path", path).eq("file", file);
    if (nichtVermerkt) console.error(`Vorschaubild ${path}: ${nichtVermerkt.message}`);
  }));
  return adressen;
}

/** Wohin und wie ein neues Vorschaubild hochgeladen wird; die Adresse gilt zwei Stunden. */
export async function vorschauHochladen(admin: SupabaseClient, datei: string): Promise<{ url: string; kopf: Record<string, string> }> {
  const { data, error } = await admin.storage.from(VORSCHAU_ABLAGE).createSignedUploadUrl(datei, { upsert: true });
  if (error) throw error;
  return { url: data.signedUrl, kopf: { "content-type": "image/webp", "cache-control": `max-age=${GUELTIG_S}`, "x-upsert": "true" } };
}

export async function vorschauLoeschen(admin: SupabaseClient, dateien: string[]): Promise<void> {
  for (let i = 0; i < dateien.length; i += 100) {
    const { error } = await admin.storage.from(VORSCHAU_ABLAGE).remove(dateien.slice(i, i + 100));
    if (error) throw error;
  }
}

/**
 * Lässt fehlende Vorschaubilder gleich nach dem Einlesen anlegen. Den Zeitplan
 * in vorschaubilder.yml führt GitHub oft erst nach Stunden aus.
 *
 * Wirft nicht: Das Einlesen ist fertig, und der Zeitplan holt das Anlegen nach.
 */
export async function vorschauAnstossen(admin: SupabaseClient): Promise<Anstoss> {
  try {
    // Ohne fehlendes Bild kein Lauf: Sonst liesse er sich beliebig oft starten.
    const { data, error } = await admin.rpc("library_previews_missing", { _limit: 1 });
    if (error) throw error;
    return data?.length ? await stosseAn("vorschaubilder.yml") : { angestossen: false, grund: "nichts zu tun" };
  } catch (e) {
    console.error("Vorschaubilder nicht angestossen:", e);
    return { angestossen: false, grund: "Fehler" };
  }
}
