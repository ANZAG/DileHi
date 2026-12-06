// Kleinere Fassungen der Bilder im Speicher, damit der Browser über `srcset`
// die Breite wählt, die er braucht, statt auf dem Handy das ganze Foto zu laden.
//
// Die Fassungen liegen unter _fassungen/<breite>/<pfad>. Ins `srcset` kommt nur,
// was in der Bildzeile steht (site_images.fassungen, gallery_images.fassungen);
// ein Bild ohne Eintrag zeigt das Original.
//
// Genutzt von der Anwendung, vom Bau (scripts/vorabSeiten.mjs) und von
// scripts/bilder-verkleinern.mjs.

export const FASSUNGEN_ORDNER = "_fassungen";

/**
 * Breiten der Fassungen, nach den Plätzen der Seite: Kachel und Kopfbild auf dem
 * Handy (mal Pixeldichte 2–3), halbe und ganze Spalte am Rechner.
 */
export const BREITEN = [400, 640, 960, 1280];

/** Welche Fassungen ein Bild dieser Breite bekommt: nur deutlich kleinere, denn knapp darunter spart nichts. */
export function noetigeBreiten(breite) {
  const b = Number(breite) || 0;
  return BREITEN.filter((w) => w <= b * 0.85);
}

/** Wo die Fassung eines Bildes in der Ablage liegt. */
export function fassungPfad(pfad, breite) {
  return `${FASSUNGEN_ORDNER}/${breite}/${String(pfad).replace(/^\/+/, "")}`;
}

const ABLAGE = "/storage/v1/object/public/gallery/";

/**
 * Bildet das `srcset` zu einem Bild aus der Ablage – oder `undefined`, wenn es
 * keine Fassungen hat oder nicht aus der Ablage kommt.
 *
 * Gebildet aus der öffentlichen Adresse des Originals, damit Anwendung und Bau
 * dieselbe Zeichenkette erzeugen: Nur dann nutzt der Browser das vorgeladene Kopfbild.
 */
export function srcsetVon(bild) {
  const src = bild?.src;
  const breite = Number(bild?.breite) || 0;
  const fassungen = Array.isArray(bild?.fassungen) ? bild.fassungen : [];
  if (!src || !breite || fassungen.length === 0) return undefined;
  const i = src.indexOf(ABLAGE);
  if (i < 0) return undefined;
  const basis = src.slice(0, i + ABLAGE.length);
  const rest = src.slice(i + ABLAGE.length);
  const teile = [...new Set(fassungen.map(Number))]
    .filter((w) => Number.isInteger(w) && w > 0 && w < breite)
    .sort((a, b) => a - b)
    .map((w) => `${basis}${FASSUNGEN_ORDNER}/${w}/${rest} ${w}w`);
  if (teile.length === 0) return undefined;
  return [...teile, `${src} ${breite}w`].join(", ");
}
