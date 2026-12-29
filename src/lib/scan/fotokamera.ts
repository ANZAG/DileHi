/**
 * Echte Fotos aus der laufenden Kamera (`ImageCapture.takePhoto`) statt
 * eingefrorener Videobilder. Chrome auf Android kann das seit Langem, Safari
 * auf dem iPhone ab iOS 18.4.
 *
 * Verlassen kann man sich darauf nicht: Die Kamera kann ablehnen, nie
 * antworten oder – in manchen Fassungen von Safari – die Seite mitreissen
 * (https://bugs.webkit.org/show_bug.cgi?id=311754). Deshalb bricht jede
 * Aufnahme nach einer Frist ab, und wer hier kein Foto bekommt, nimmt das
 * Videobild.
 */

interface Spanne { min?: number; max?: number }

interface FotoFaehigkeiten {
  imageWidth?: Spanne;
  imageHeight?: Spanne;
  fillLightMode?: string[];
}

export interface FotoWunsch {
  imageWidth?: number;
  imageHeight?: number;
  fillLightMode?: string;
}

/** Der benutzte Teil von `ImageCapture`; lib.dom kennt die Schnittstelle nicht. */
interface Bildaufnahme {
  getPhotoCapabilities(): Promise<FotoFaehigkeiten>;
  takePhoto(wunsch?: FotoWunsch): Promise<Blob>;
}

type BildaufnahmeKlasse = new (spur: MediaStreamTrack) => Bildaufnahme;

const klasse = () => (globalThis as { ImageCapture?: BildaufnahmeKlasse }).ImageCapture;

/** Kann dieser Browser aus der laufenden Kamera fotografieren? */
export const fotoMoeglich = (): boolean => typeof klasse()?.prototype?.takePhoto === "function";

/** Mehr Bildpunkte sprengen beim Verarbeiten den Speicher, den Safari einer Seite lässt. */
const ZIEL_PUNKTE = 4032 * 3024;
const FRIST_MS = 5000;
const FEHLVERSUCHE = 3;

/**
 * Was die Kamera liefern soll: so viel sie kann, höchstens rund 12 Megapixel.
 * Ohne Grösse nähme Safari die kleinste, die es gibt.
 */
export function fotoWunsch(kann: FotoFaehigkeiten): FotoWunsch {
  const wunsch: FotoWunsch = {};
  if (kann.fillLightMode?.includes("off")) wunsch.fillLightMode = "off";
  const b = kann.imageWidth?.max;
  const h = kann.imageHeight?.max;
  if (!b || !h) return wunsch;
  const f = Math.min(1, Math.sqrt(ZIEL_PUNKTE / (b * h)));
  wunsch.imageWidth = Math.max(kann.imageWidth?.min ?? 1, Math.floor(b * f));
  wunsch.imageHeight = Math.max(kann.imageHeight?.min ?? 1, Math.floor(h * f));
  return wunsch;
}

class FristAbgelaufen extends Error {
  constructor() { super("Die Kamera hat nicht geantwortet"); }
}

function mitFrist<T>(p: Promise<T>, ms: number): Promise<T> {
  return new Promise((ok, nein) => {
    const t = setTimeout(() => nein(new FristAbgelaufen()), ms);
    p.then((w) => { clearTimeout(t); ok(w); }, (e) => { clearTimeout(t); nein(e); });
  });
}

/** Fotografiert mit einer geöffneten Kamera, bis sie sich als unzuverlässig erweist. */
export class Fotokamera {
  private aufnahme: Bildaufnahme;
  private wunsch: FotoWunsch | null = null;
  private fehlversuche = 0;
  /** Warum es keine Fotos mehr gibt; `null`, solange es geht. */
  grund: string | null = null;

  /** @throws Wenn der Browser keine Fotos aufnehmen kann (`fotoMoeglich`) oder die Spur ablehnt. */
  constructor(spur: MediaStreamTrack, private frist = FRIST_MS) {
    this.aufnahme = new (klasse()!)(spur);
  }

  /** @returns Das Foto, oder `null`, wenn keines kam – der Grund steht dann vielleicht in `grund`. */
  async fotografieren(): Promise<Blob | null> {
    if (this.grund) return null;
    let gefragt = false;
    try {
      this.wunsch ??= fotoWunsch(await mitFrist(this.aufnahme.getPhotoCapabilities(), this.frist));
      gefragt = true;
      const foto = await mitFrist(this.aufnahme.takePhoto(this.wunsch), this.frist);
      if (!foto.size) throw new Error("Das Foto war leer");
      return foto;
    } catch (err) {
      // Hängt noch eine Anfrage, käme die nächste ihr in die Quere.
      this.fehlgeschlagen(err instanceof Error ? err.message : String(err), !gefragt || err instanceof FristAbgelaufen);
      return null;
    }
  }

  /** Ein brauchbares Foto: Die Zählung der Fehlversuche beginnt von vorn. */
  gelungen(): void {
    this.fehlversuche = 0;
  }

  /** Ein Fehlversuch – auch ein Foto, das sich nicht verwenden liess. Nach dreien in Folge ist Schluss. */
  fehlgeschlagen(warum: string, endgueltig = false): void {
    this.fehlversuche++;
    if (endgueltig || this.fehlversuche >= FEHLVERSUCHE) this.grund = warum;
  }
}
