import { supabase } from "@/integrations/supabase/client";

/** Die Ablagen des Speichers. Nur „gallery“ ist ohne Anmeldung lesbar. */
export type Ablage = "documents" | "forum-images" | "gallery" | "internal-files" | "library-requests" | "receipts";

const EINE_STUNDE = 3600;

export async function legeDateiAb(ablage: Ablage, pfad: string, datei: File): Promise<void> {
  const { error } = await supabase.storage
    .from(ablage)
    .upload(pfad, datei, { contentType: datei.type || undefined });
  if (error) throw error;
}

/**
 * Entfernt Dateien. Ein Fehler bleibt ohne Folgen: Der Eintrag, der auf die
 * Datei zeigte, ist zu diesem Zeitpunkt schon weg.
 */
export async function entferneDateien(ablage: Ablage, pfade: string[]): Promise<void> {
  if (pfade.length > 0) await supabase.storage.from(ablage).remove(pfade);
}

/**
 * Legt eine Datei ab und trägt sie ein. Scheitert der Eintrag, verschwindet die
 * Datei wieder – sonst läge sie im Speicher, ohne dass jemand davon wüsste.
 *
 * @param eintragen Schreibt den Eintrag, der auf die Datei zeigt.
 */
export async function legeDateiMitEintragAb<T>(
  ablage: Ablage, pfad: string, datei: File, eintragen: () => Promise<T>,
): Promise<T> {
  await legeDateiAb(ablage, pfad, datei);
  try {
    return await eintragen();
  } catch (fehler) {
    await entferneDateien(ablage, [pfad]);
    throw fehler;
  }
}

/**
 * Kopiert ein internes Bild in die öffentliche Galerie. Liegt die Kopie dort
 * schon, ist das kein Fehler.
 */
export async function kopiereInGalerie(pfad: string, ziel: string): Promise<void> {
  const { error } = await supabase.storage.from("internal-files").copy(pfad, ziel, { destinationBucket: "gallery" });
  if (error && !/exists/i.test(error.message)) throw error;
}

/** Eine Adresse, unter der eine nicht öffentliche Datei kurz erreichbar ist. */
export async function ladeKurzadresse(ablage: Ablage, pfad: string, sekunden = 600): Promise<string> {
  const { data, error } = await supabase.storage.from(ablage).createSignedUrl(pfad, sekunden);
  if (error) throw error;
  return data.signedUrl;
}

/**
 * Dasselbe für mehrere Dateien in einem Aufruf.
 *
 * @returns Pfad → Adresse; fehlt eine Datei, fehlt auch ihr Eintrag.
 */
export async function ladeKurzadressen(
  ablage: Ablage, pfade: string[], sekunden = EINE_STUNDE,
): Promise<Record<string, string>> {
  if (pfade.length === 0) return {};
  const { data, error } = await supabase.storage.from(ablage).createSignedUrls(pfade, sekunden);
  if (error) throw error;
  return Object.fromEntries(
    data.flatMap((eintrag, i) => (eintrag.signedUrl ? [[eintrag.path ?? pfade[i], eintrag.signedUrl]] : [])),
  );
}

export async function ladeDatei(ablage: Ablage, pfad: string): Promise<Blob> {
  const { data, error } = await supabase.storage.from(ablage).download(pfad);
  if (error) throw error;
  return data;
}

/**
 * Die dauerhafte Adresse eines Bildes in der öffentlichen Galerie.
 *
 * Ein Pfad mit führendem Schrägstrich meint eine Datei, die mit der Website
 * ausgeliefert wird, und bleibt, wie er ist.
 */
export const galerieAdresse = (pfad: string): string =>
  pfad.startsWith("/") ? pfad : supabase.storage.from("gallery").getPublicUrl(pfad).data.publicUrl;
