/** Eine waagerechte Strecke im Bild, in Bildpunkten. */
export interface Leiste {
  x0: number;
  x1: number;
  y: number;
}

/** Bilddaten, wie sie `getImageData` liefert. */
export type Bilddaten = Pick<ImageData, "data" | "width" | "height">;

const KUERZESTE = 34;
const DICKSTE = 6;
const HOECHSTER_STRICH = 44;
/** So weit darf die Helligkeit einer Linie schwanken, etwa durch die Kompression eines JPEG. */
const TOLERANZ = 24;

/**
 * Sucht in einem Bildschirmfoto die Maßstabsleiste der Karte: eine waagerechte,
 * graue, weiße oder schwarze Linie mit zwei kurzen, gleich hohen Strichen an den
 * Enden, wie Google Maps und OpenStreetMap sie zeichnen.
 *
 * @returns Die unterste gefundene Leiste, dort steht sie in den Karten; sonst `null`.
 */
export function findeLeiste({ data, width, height }: Bilddaten): Leiste | null {
  const hell = new Float32Array(width * height);
  const bunt = new Uint8Array(width * height);
  for (let i = 0, j = 0; i < hell.length; i++, j += 4) {
    hell[i] = (data[j] + data[j + 1] + data[j + 2]) / 3;
    bunt[i] = Math.max(data[j], data[j + 1], data[j + 2]) - Math.min(data[j], data[j + 1], data[j + 2]);
  }
  const mittel = (x0: number, x1: number, y: number) => {
    let summe = 0;
    for (let x = x0; x <= x1; x++) summe += hell[y * width + x];
    return summe / (x1 - x0 + 1);
  };
  /** Anteil der Punkte einer Zeile zwischen x0 und x1, die so hell sind wie die Linie. */
  const anteil = (ton: number, x0: number, x1: number, y: number) => {
    let gleich = 0;
    for (let x = x0; x <= x1; x++) if (Math.abs(hell[y * width + x] - ton) < TOLERANZ) gleich++;
    return gleich / (x1 - x0 + 1);
  };

  /**
   * Prüft einen gleichfarbigen Lauf in Zeile y auf die Striche an seinen Enden.
   * Beim Verkleinern verwaschen sie, deshalb zählt, was näher an der Linie liegt als am Grund.
   */
  const alsLeiste = (x0: number, x1: number, y: number): Leiste | null => {
    const ton = mittel(x0 + 4, x1 - 4, y);
    if (anteil(ton, x0 + 4, x1 - 4, y + 1) > 0.15 && y + 2 < height && anteil(ton, x0 + 4, x1 - 4, y + 2) > 0.15) return null;
    let dick = 1;
    while (dick <= DICKSTE && y - dick > 0 && anteil(ton, x0 + 6, x1 - 6, y - dick) > 0.8) dick++;
    if (dick > DICKSTE || y - dick - 2 < 0) return null;
    // Zwischen Linie und Grund kann eine verwaschene Zeile liegen.
    const oben = y - dick - 1;
    const grund = mittel(x0 + 6, x1 - 6, oben);
    if (Math.abs(ton - grund) < 36) return null;
    const an = (x: number, zeile: number) => x >= 0 && x < width && (hell[zeile * width + x] - (ton + grund) / 2) * Math.sign(ton - grund) > 0;
    /** Der Strich an einem Ende: seine äußerste Spalte und wie weit er hinaufreicht. */
    const strich = (x: number, aussen: 1 | -1) => {
      const spalte = [2, 1, 0, -1, -2, -3].map((d) => x + d * aussen).find((s) => an(s, oben) && an(s, oben - 1));
      if (spalte === undefined) return null;
      let hoch = 0;
      while (hoch <= HOECHSTER_STRICH && oben - hoch >= 0 && an(spalte, oben - hoch)) hoch++;
      return { spalte, hoch };
    };
    const links = strich(x0, -1), rechts = strich(x1, 1);
    if (!links || !rechts) return null;
    const hoch = Math.min(links.hoch, rechts.hoch);
    if (Math.max(links.hoch, rechts.hoch) > HOECHSTER_STRICH || Math.abs(links.hoch - rechts.hoch) > 2) return null;
    // Bei einem Kasten läge oben noch eine Linie, bei einer Fläche wäre innen dieselbe Farbe.
    for (const zeile of [oben, oben - (hoch >> 1), oben - hoch + 1, oben - hoch]) {
      if (zeile >= 0 && anteil(ton, x0 + 6, x1 - 6, zeile) > 0.4) return null;
    }
    return { x0: links.spalte, x1: rechts.spalte + 1, y: y - (dick >> 1) };
  };

  const laengste = Math.min(width * 0.45, 700);
  for (let y = height - 2; y > 4; y--) {
    let x0 = 0, summe = hell[y * width];
    for (let x = 1; x <= width; x++) {
      const i = y * width + x;
      if (x < width && Math.abs(hell[i] - summe / (x - x0)) < TOLERANZ) { summe += hell[i]; continue; }
      const laenge = x - x0;
      if (laenge >= KUERZESTE && laenge <= laengste && bunt[y * width + x0 + (laenge >> 1)] < 34) {
        const leiste = alsLeiste(x0, x - 1, y);
        if (leiste) return leiste;
      }
      x0 = x;
      summe = hell[i];
    }
  }
  return null;
}

/** Lädt ein Bild und sucht darin die Maßstabsleiste; lässt es sich nicht auslesen, gilt sie als nicht gefunden. */
export async function sucheLeiste(adresse: string): Promise<Leiste | null> {
  try {
    const bild = new Image();
    bild.crossOrigin = "anonymous";
    bild.src = adresse;
    await bild.decode();
    const flaeche = document.createElement("canvas");
    flaeche.width = bild.naturalWidth;
    flaeche.height = bild.naturalHeight;
    const stift = flaeche.getContext("2d", { willReadFrequently: true });
    if (!stift) return null;
    stift.drawImage(bild, 0, 0);
    return findeLeiste(stift.getImageData(0, 0, flaeche.width, flaeche.height));
  } catch {
    return null;
  }
}
