import type { ScanSeite } from "./speicher";

/** Ist die Seite breiter als hoch? */
export const liegtQuer = (s: Pick<ScanSeite, "breite" | "hoehe">) => s.breite > s.hoehe;

/** Was beim Neurechnen einer Aufnahme mit ihren Seiten geschieht. */
export interface Auffrischung {
  /** Die Seiten der Aufnahme danach. */
  seiten: ScanSeite[];
  /** Seiten, die ein neues Bild bekommen haben: das alte und das neue. */
  getauscht: { alt: ScanSeite; neu: ScanSeite }[];
  /** Neu gerechnete Seiten, die nicht gebraucht werden. */
  verworfen: ScanSeite[];
}

/**
 * Setzt neu gerechnete Bilder in die bisherigen Seiten einer Aufnahme. Die
 * Seiten behalten ihre Kennung und damit ihren gelesenen Text. Eine von Hand
 * gedrehte Seite, die danach anders läge, bleibt, wie sie war; ebenso alle,
 * wenn die Zahl der Seiten nicht mehr stimmt. Lag die Seite so, wie die
 * Aufbereitung sie selbst gedreht hatte, gilt die neue Lage.
 *
 * @param alt Die bisherigen Seiten.
 * @param neu Die neu gerechneten Seiten in derselben Reihenfolge.
 * @param stelltSichAuf Bilder neuer Seiten, die die Schärfeprüfung gleich danach
 *            selbst dreht. Sie ersetzen auch eine von Hand gedrehte Seite.
 */
export function seitenAuffrischen(alt: ScanSeite[], neu: ScanSeite[], stelltSichAuf: ReadonlySet<string> = new Set()): Auffrischung {
  if (alt.length !== neu.length) return { seiten: alt, getauscht: [], verworfen: neu };
  const vonHandGedreht = (s: ScanSeite) => liegtQuer(s) !== (s.befund?.quer === true);
  const getauscht: Auffrischung["getauscht"] = [];
  const verworfen: ScanSeite[] = [];
  const seiten = alt.map((a, i) => {
    const n = neu[i];
    if (liegtQuer(a) !== liegtQuer(n) && vonHandGedreht(a) && !stelltSichAuf.has(n.bildId)) {
      verworfen.push(n);
      return a;
    }
    getauscht.push({ alt: a, neu: n });
    return { ...a, bildId: n.bildId, breite: n.breite, hoehe: n.hoehe, befund: n.befund };
  });
  return { seiten, getauscht, verworfen };
}
