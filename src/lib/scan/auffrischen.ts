import type { ScanSeite } from "./speicher";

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
 * Seiten behalten ihre Kennung und damit ihren gelesenen Text. Eine Seite,
 * die danach anders liegt (von Hand gedreht: Hoch- und Querformat
 * vertauscht), bleibt, wie sie war; ebenso alle, wenn die Zahl der Seiten
 * nicht mehr stimmt.
 *
 * @param alt Die bisherigen Seiten.
 * @param neu Die neu gerechneten Seiten in derselben Reihenfolge.
 */
export function seitenAuffrischen(alt: ScanSeite[], neu: ScanSeite[]): Auffrischung {
  if (alt.length !== neu.length) return { seiten: alt, getauscht: [], verworfen: neu };
  const quer = (s: ScanSeite) => s.breite > s.hoehe;
  const getauscht: Auffrischung["getauscht"] = [];
  const verworfen: ScanSeite[] = [];
  const seiten = alt.map((a, i) => {
    const n = neu[i];
    if (quer(a) !== quer(n)) {
      verworfen.push(n);
      return a;
    }
    getauscht.push({ alt: a, neu: n });
    return { ...a, bildId: n.bildId, breite: n.breite, hoehe: n.hoehe, befund: n.befund };
  });
  return { seiten, getauscht, verworfen };
}
