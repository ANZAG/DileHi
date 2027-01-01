import { beharrlich, nebenlaeufig } from "../_shared/abruf.ts";
import type { SupabaseClient } from "../_shared/datenbank.ts";
import { Abweisung } from "../_shared/http.ts";
import { graph, graphReason, type SharePointTarget } from "../_shared/sharepoint.ts";
import type { Item } from "./adressen.ts";
import type { GemerkterText, Textspeicher } from "./texte.ts";

/** Eine Datei im Ordner, mit dem Weg ab dem Ordner der Bibliothek. */
export interface Datei {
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

export const MARKDOWN = /\.md$/i;
const BILD = /\.(jpe?g|png|webp|gif)$/i;
export const MODELL = /\.glb$/i;
/** Obergrenze, damit ein versehentlich falsch gesetzter Ordner die Funktion nicht sprengt. */
const MAX_DATEIEN = 20_000;

export const ordnerweg = (folder: string) =>
  folder.split("/").filter(Boolean).map(encodeURIComponent).join("/");

/** Entwürfe von Themenseiten; nur auf Wunsch gelesen. */
const ENTWURFSORDNER = "_themen_entwurf";

/**
 * Alle Dateien unter dem Ordner. Unterordner, die mit _ beginnen, bleiben aussen vor.
 *
 * @param ab Nur diese Unterordner; einer, den es noch nicht gibt, gilt als leer.
 */
export async function auflisten(
  target: SharePointTarget,
  folder: string,
  { entwuerfe = false, bis, ab }: { entwuerfe?: boolean; bis: number; ab?: string[] },
): Promise<Datei[]> {
  const dateien: Datei[] = [];

  const besuche = async (relativ: string): Promise<string[]> => {
    const weg = [ordnerweg(folder), ...relativ.split("/").filter(Boolean).map(encodeURIComponent)].join("/");
    let adresse: string | undefined = `/drives/${target.driveId}/root:/${weg}:/children?$top=200`;
    const unterordner: string[] = [];
    while (adresse) {
      const naechste: string = adresse;
      const antwort = await beharrlich(() => graph(naechste), { bis });
      if (antwort.status === 404 && ab) return [];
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
  let ebene = ab ?? [""];
  for (let tiefe = 0; tiefe <= 6 && ebene.length; tiefe++) {
    const darunter: string[] = [];
    await nebenlaeufig(ebene, 6, async (ordner) => void darunter.push(...await besuche(ordner)));
    ebene = darunter;
  }
  dateien.sort((a, b) => (a.path < b.path ? -1 : 1));
  return dateien;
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

/**
 * Der Zwischenspeicher der Texte in library_file_texts.
 *
 * @param nur Nur diese Pfade. Die übrigen gälten sonst als verschwunden und würden vergessen.
 */
export function textspeicher(admin: SupabaseClient, nur?: string[]): Textspeicher {
  const tabelle = () => admin.from("library_file_texts");
  // In Stücken: Die Pfade stehen in der Adresse der Anfrage.
  const stuecke = (pfade: string[]) => Array.from({ length: Math.ceil(pfade.length / 100) }, (_, i) => pfade.slice(i * 100, (i + 1) * 100));
  const zeilen = async (spalten: string): Promise<GemerkterText[]> => {
    if (!nur) return await alle<GemerkterText>((von, bis) => tabelle().select(spalten).order("path").range(von, bis));
    const gefunden: GemerkterText[] = [];
    for (const teil of stuecke(nur)) {
      const { data, error } = await tabelle().select(spalten).in("path", teil);
      if (error) throw new Error(error.message);
      gefunden.push(...(data ?? []) as unknown as GemerkterText[]);
    }
    return gefunden;
  };
  return {
    fassungen: async () => new Map((await zeilen("path, etag")).map((z) => [z.path, z.etag])),
    texte: () => zeilen("path, etag, content"),
    async merken(neu) {
      const { error } = await tabelle().upsert(neu);
      if (error) throw new Error(error.message);
    },
    async vergessen(pfade) {
      for (const teil of stuecke(pfade)) {
        const { error } = await tabelle().delete().in("path", teil);
        if (error) throw new Error(error.message);
      }
    },
  };
}
