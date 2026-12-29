import { ladeKurzadressen, legeDateiAb } from "@/daten/ablage";

/**
 * Bucket für Bilder in Forenbeiträgen. Er ist bewusst nicht öffentlich – Fotos
 * aus dem Mitgliederbereich gehören nicht ins offene Netz. Im Beitrag steht
 * deshalb nur der Ablageort (`data-path`); die ablaufende Adresse entsteht erst
 * beim Anzeigen.
 */
export const FORUM_IMAGE_BUCKET = "forum-images";

/** Muss zum file_size_limit des Buckets passen (Migration 20260908040000). */
export const MAX_IMAGE_BYTES = 8 * 1024 * 1024;

const ALLOWED_TYPES = ["image/jpeg", "image/png", "image/webp", "image/avif", "image/gif"];

const EXTENSIONS: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/avif": "avif",
  "image/gif": "gif",
};

export async function uploadForumImage(
  file: File,
  userId: string
): Promise<{ path: string; url: string }> {
  if (!ALLOWED_TYPES.includes(file.type)) {
    throw new Error("Das geht nur mit Bildern (JPG, PNG, WebP, AVIF oder GIF).");
  }
  if (file.size > MAX_IMAGE_BYTES) {
    throw new Error(
      `Das Bild ist ${(file.size / 1024 / 1024).toFixed(1)} MB groß. Mehr als 8 MB gehen nicht.`
    );
  }

  // Der erste Ordner ist die eigene Kennung; die Policy lässt nichts anderes zu
  // und man sieht später, wer was hochgeladen hat.
  const path = `${userId}/${crypto.randomUUID()}.${EXTENSIONS[file.type] ?? "bin"}`;

  await legeDateiAb(FORUM_IMAGE_BUCKET, path, file);

  const urls = await signForumImages([path]);
  return { path, url: urls[path] ?? "" };
}

/** Signierte Adressen für mehrere Bilder auf einmal – ein Aufruf pro Beitrag. */
export const signForumImages = (paths: string[]) => ladeKurzadressen(FORUM_IMAGE_BUCKET, paths);
