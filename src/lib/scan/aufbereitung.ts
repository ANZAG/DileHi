import type { Pixel } from "./geometrie";
import { FELDER_MIN, textOderBild, zeilenAnteil } from "./textzeilen";
import { luekenFuellen } from "./finger";

/**
 * Aufbereitung einer zugeschnittenen Seite – für die Texterkennung und für
 * das Bild im PDF.
 *
 * Fotos sind am Bund und an den Rändern dunkler als in der Mitte und haben
 * einen Grau- oder Gelbstich. Mit einer Schwelle für die ganze Seite gehen
 * dann am dunklen Rand ganze Zeilenenden verloren. Deshalb wird erst die
 * Helligkeit des Papiers geschätzt – Feld für Feld, das hellste Zehntel
 * eines Feldes ist Papier, nicht Schrift – und das Bild durch sie geteilt:
 * Das Papier wird überall gleich weiss, die Schrift gleich dunkel.
 * Abbildungen und farbige Flächen zählen nicht als Papier; dort wird die
 * Helligkeit aus dem Papier ringsum ergänzt, sie bleiben also, wie sie sind.
 *
 * Dazu ein Befund: dunkle Seite (Einband, helle Schrift auf dunklem Grund),
 * leere Seite, Schärfe, Schräglage, quer liegender Text.
 */

export interface Befund {
  /** Überwiegend dunkel (Einband): nicht aufhellen, für die Erkennung umkehren. */
  dunkel: boolean;
  /** Kaum Tinte: leere Seite (bleibt, damit die Zählung zum Buch stimmt). */
  leer: boolean;
  /** Anteil der Tinte (dunkle Bildpunkte) nach der Korrektur. */
  tinte: number;
  /** Schärfe für Text (siehe `schaerfeMessen`). */
  schaerfe: number;
  /** Schärfe der schärfsten Stellen – für Bildseiten (siehe `schaerfeMessen`). */
  schaerfeBild?: number;
  /** Felder mit Kontrast, auf denen die Schärfe gemessen ist. */
  schaerfeFelder?: number;
  /**
   * Lesbarkeit für die Texterkennung (siehe `lesbarkeit` in pruefung.ts),
   * gemessen an zwei Streifen gleich nach der Aufnahme. `null`: zu wenig
   * Text dafür; fehlt sie, ist die Seite noch nicht gelesen.
   */
  lesbarkeit?: number | null;
  /** Schräglage des Textes in Grad (so viel wurde gegen den Uhrzeigersinn zurückgedreht). */
  schraeg: number;
  /** Die Zeilen liefen senkrecht: Die Seite lag um 90° gedreht und wurde gedreht. */
  quer: boolean;
  /**
   * Wie deutlich die Tinte in Zeilen steht (0 = gar nicht). Textseiten liegen
   * hoch, Karten und Abbildungen niedrig – so lässt sich „wenig Text
   * erkannt" von „hier steht kein Text“ unterscheiden.
   */
  zeilen: number;
  /** Auf der Seite steht Text in Zeilen. Fehlt bei älteren Aufnahmen, dann zählt `zeilen`. */
  textzeilen?: boolean;
  /**
   * Bildseite (Karte, Tafel, Einband): wenig Zeilen oder viel Farbe. Sie
   * bleibt farbig und wird nur sanft aufgehellt, damit der Ton des
   * Originals bleibt.
   */
  bildseite: boolean;
  /** Das Bild ist farbig gespeichert (Bildseite oder „Farbig“ eingeschaltet). */
  farbig?: boolean;
  /**
   * Wie aufrecht der Text steht (siehe `textAufrecht`): deutlich unter null
   * heisst „auf dem Kopf“. Nur bei Textseiten mit genug Zeilen gemessen.
   */
  aufrecht?: number;
}

const lum = (d: Uint8ClampedArray, i: number) => (d[i] * 77 + d[i + 1] * 150 + d[i + 2] * 29) / 256;

/**
 * Ein kleines Graubild: Mittel je Feld – oder das Dunkelste je Feld, damit
 * feine Striche der Schrift beim Verkleinern nicht im Papier verschwinden.
 */
function verkleinern(bild: Pixel, zielBreite: number, dunkelstes = false): { g: Float32Array; w: number; h: number } {
  const f = Math.max(1, bild.breite / zielBreite);
  const w = Math.max(1, Math.round(bild.breite / f)), h = Math.max(1, Math.round(bild.hoehe / f));
  const g = new Float32Array(w * h).fill(dunkelstes ? 255 : 0), n = new Float32Array(w * h);
  const d = bild.daten;
  for (let y = 0; y < bild.hoehe; y++) {
    const yy = Math.min(h - 1, (y / f) | 0);
    for (let x = 0; x < bild.breite; x++) {
      const k = yy * w + Math.min(w - 1, (x / f) | 0);
      const l = lum(d, (y * bild.breite + x) * 4);
      if (dunkelstes) { if (l < g[k]) g[k] = l; } else { g[k] += l; n[k]++; }
    }
  }
  if (!dunkelstes) for (let k = 0; k < g.length; k++) g[k] /= n[k] || 1;
  return { g, w, h };
}

/** So weit (logarithmisch) weicht die Farbe des Papiers im Schatten oder Lampenlicht höchstens von der Mitte der Seite ab. */
const STICH_SPANNE = 0.15;

/**
 * Der Farbstich des Lichts über die Seite: Im Schatten oder im warmen Licht
 * einer Lampe ist Papier bräunlich, daneben im Tageslicht weiss – auf
 * derselben Seite. Das ist keine Farbe der Seite, sondern des Lichts, und
 * es ändert sich sanft von einer Ecke zur anderen. Eine Abbildung dagegen
 * hat scharfe Grenzen.
 *
 * Gemessen wird je Feld die Farbe des hellsten Zehntels (Papier, nicht
 * Schrift) als Verhältnis Rot/Grün und Blau/Grün; durch die Felder wird je
 * eine glatte Fläche gelegt (Polynom 3. Grades in x und y, mehrmals
 * gerechnet, wobei Felder abseits der Fläche – Abbildungen – herausfallen).
 * Ergebnis: Faktoren für Rot und Blau, die das Papier an jeder Stelle
 * farblos machen.
 *
 * Ohne diesen Ausgleich gälte eine Textseite im Schatten als farbige
 * Bildseite und würde nicht geweisst.
 */
export function farbstich(bild: Pixel): (x: number, y: number) => [number, number] {
  const { breite: w, hoehe: h, daten: d } = bild;
  const feld = Math.max(4, Math.round(Math.max(w, h) / 48));
  const gw = Math.ceil(w / feld), gh = Math.ceil(h / feld);
  const schritt = Math.max(1, Math.floor(feld / 10));
  const rg = new Float32Array(gw * gh), bg = new Float32Array(gw * gh), hell = new Float32Array(gw * gh);
  const verteilung = new Uint32Array(64);
  for (let fy = 0; fy < gh; fy++) for (let fx = 0; fx < gw; fx++) {
    verteilung.fill(0);
    let n = 0;
    const x1 = Math.min(w, (fx + 1) * feld), y1 = Math.min(h, (fy + 1) * feld);
    for (let y = fy * feld; y < y1; y += schritt) for (let x = fx * feld; x < x1; x += schritt) { verteilung[lum(d, (y * w + x) * 4) >> 2]++; n++; }
    let s = 0, b = 63;
    for (; b > 0; b--) { s += verteilung[b]; if (s >= n * 0.1) break; }
    let r = 0, g = 0, bl = 0;
    for (let y = fy * feld; y < y1; y += schritt) for (let x = fx * feld; x < x1; x += schritt) {
      const i = (y * w + x) * 4;
      if ((lum(d, i) >> 2) < b) continue;
      r += d[i]; g += d[i + 1]; bl += d[i + 2];
    }
    const k = fy * gw + fx;
    rg[k] = Math.log(Math.max(1, r) / Math.max(1, g));
    bg[k] = Math.log(Math.max(1, bl) / Math.max(1, g));
    hell[k] = b * 4 + 2;
  }
  const sortiert = Float32Array.from(hell).sort();
  const papierHell = sortiert[Math.floor(sortiert.length * 0.8)] || 1;
  const merkmale = (u: number, v: number) => [1, u, v, u * u, u * v, v * v, u * u * u, u * u * v, u * v * v, v * v * v];
  const M = 10;
  const anpassen = (werte: Float32Array): number[] => {
    let nimm = new Uint8Array(gw * gh);
    let zahl = 0, summe = 0;
    // Gleich zu Beginn ohne deutlich andere Farben: Zwei Finger in einer Ecke
    // zögen die Fläche sonst zu sich und gälten danach selbst als farblos.
    const sortierteWerte = werte.filter((_, k) => hell[k] >= papierHell * 0.4).sort();
    const mitte = sortierteWerte[sortierteWerte.length >> 1] ?? 0;
    for (let k = 0; k < nimm.length; k++) if (hell[k] >= papierHell * 0.4 && Math.abs(werte[k] - mitte) <= STICH_SPANNE) { nimm[k] = 1; zahl++; summe += werte[k]; }
    // Zu wenig Papier für eine Fläche: ein Stich für die ganze Seite.
    let c: number[] = [zahl ? summe / zahl : 0, ...new Array(M - 1).fill(0)];
    if (zahl < 60) return c;
    for (let runde = 0; runde < 4; runde++) {
      const a = Array.from({ length: M }, () => new Array(M + 1).fill(0));
      let n = 0;
      for (let fy = 0; fy < gh; fy++) for (let fx = 0; fx < gw; fx++) {
        const k = fy * gw + fx;
        if (!nimm[k]) continue;
        const m = merkmale((fx + 0.5) / gw - 0.5, (fy + 0.5) / gh - 0.5);
        for (let i = 0; i < M; i++) {
          for (let j = 0; j < M; j++) a[i][j] += m[i] * m[j];
          a[i][M] += m[i] * werte[k];
        }
        n++;
      }
      if (n < 60) break;
      for (let i = 0; i < M; i++) a[i][i] += 1e-6 * n;
      for (let i = 0; i < M; i++) {
        let piv = i;
        for (let r = i + 1; r < M; r++) if (Math.abs(a[r][i]) > Math.abs(a[piv][i])) piv = r;
        [a[i], a[piv]] = [a[piv], a[i]];
        if (a[i][i] === 0) continue;
        for (let r = 0; r < M; r++) {
          if (r === i) continue;
          const f = a[r][i] / a[i][i];
          for (let j = i; j <= M; j++) a[r][j] -= f * a[i][j];
        }
      }
      c = a.map((z, i) => (z[i] ? z[M] / z[i] : 0));
      // Felder abseits der Fläche (mehr als 6 %): Abbildung, nicht Licht.
      const neu = new Uint8Array(gw * gh);
      for (let fy = 0; fy < gh; fy++) for (let fx = 0; fx < gw; fx++) {
        const k = fy * gw + fx;
        if (hell[k] < papierHell * 0.4) continue;
        const m = merkmale((fx + 0.5) / gw - 0.5, (fy + 0.5) / gh - 0.5);
        let f = 0;
        for (let i = 0; i < M; i++) f += m[i] * c[i];
        if (Math.abs(werte[k] - f) <= 0.06) neu[k] = 1;
      }
      nimm = neu;
    }
    return c;
  };
  const cr = anpassen(rg), cb = anpassen(bg);
  // Ausgeschrieben statt über `merkmale`: Die Funktion läuft je Rasterfeld
  // und je Stichprobe; ein neues Feld je Aufruf wäre spürbar langsam.
  const [r0, r1, r2, r3, r4, r5, r6, r7, r8, r9] = cr;
  const [b0, b1, b2, b3, b4, b5, b6, b7, b8, b9] = cb;
  return (x, y) => {
    const u = (x < 0 ? 0 : x > w ? 1 : x / w) - 0.5, v = (y < 0 ? 0 : y > h ? 1 : y / h) - 0.5;
    const uu = u * u, uv = u * v, vv = v * v;
    const r = r0 + r1 * u + r2 * v + r3 * uu + r4 * uv + r5 * vv + r6 * uu * u + r7 * uu * v + r8 * u * vv + r9 * vv * v;
    const b = b0 + b1 * u + b2 * v + b3 * uu + b4 * uv + b5 * vv + b6 * uu * u + b7 * uu * v + b8 * u * vv + b9 * vv * v;
    return [Math.exp(-r), Math.exp(-b)];
  };
}

interface Hintergrund {
  /** Papierhelligkeit je Feld (Raster gw × gh, Feldgrösse `feld`). */
  hell: Float32Array;
  gw: number;
  gh: number;
  feld: number;
  /** Farbe des Papiers (Mittel der Papierfelder) für den Weissabgleich. */
  papier: [number, number, number];
  /** Anteil der Felder, die Papier sind. */
  papierAnteil: number;
  /** Median der Helligkeit der ganzen Seite. */
  median: number;
  /** Helligkeit des hellsten Papiers (oberes Fünftel der Felder). */
  papierHell: number;
  /** Anteil der bunten Felder (Abbildungen in Farbe). */
  buntAnteil: number;
  /** Hellstes Zehntel je Feld, ungeglättet und ohne Füllung. */
  roh: Float32Array;
  /** Feld ist Papier (hell genug, nicht bunt). */
  istPapier: Uint8Array;
  /**
   * Wie sehr ein Feld Abbildung ist (0 = Papier und Schrift, 1 = Bild),
   * weich an den Rändern. Dort bleibt das Bild, wie es ist; alles andere
   * wird geweisst.
   */
  bild: Float32Array;
  /** Rechtecke der Abbildungen, in Feldern (einschliesslich der Grenzen). */
  abbildungen: Rechteck[];
  /** Anteil der Bildfelder an der Seite. */
  bildAnteil: number;
  /** Farbstich je Feld (Faktoren für Rot und Blau). */
  stichR: Float32Array;
  stichB: Float32Array;
}

/** Ab diesem Anteil der Felder zählt eine zusammenhängende Bildfläche als Teil einer Abbildung. */
const ABBILDUNG_MIN = 0.01;
/** So viele Felder muss sie mindestens breit und hoch sein (kein Streifen am Rand). */
const ABBILDUNG_SEITE = 4;

/** Ein achsenparalleles Rechteck, die Grenzen eingeschlossen. */
export interface Rechteck { x0: number; y0: number; x1: number; y1: number }

/** Eine zusammenhängende Fläche aus Bildfeldern und ihr umschliessendes Rechteck. */
interface BildFlaeche { felder: number[]; x0: number; y0: number; x1: number; y1: number }

/** Die grösseren zusammenhängenden Bildflächen (8er-Nachbarschaft). */
function grosseBildFlaechen(bildFeld: Uint8Array, gw: number, gh: number): BildFlaeche[] {
  const marke = new Uint8Array(gw * gh);
  const stapel: number[] = [];
  const flaechen: BildFlaeche[] = [];
  for (let start = 0; start < gw * gh; start++) {
    if (!bildFeld[start] || marke[start]) continue;
    const f: BildFlaeche = { felder: [], x0: gw, y0: gh, x1: -1, y1: -1 };
    marke[start] = 1;
    stapel.push(start);
    while (stapel.length) {
      const k = stapel.pop()!;
      f.felder.push(k);
      const x = k % gw, y = (k / gw) | 0;
      if (x < f.x0) f.x0 = x;
      if (x > f.x1) f.x1 = x;
      if (y < f.y0) f.y0 = y;
      if (y > f.y1) f.y1 = y;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const xx = x + dx, yy = y + dy;
        if (xx < 0 || yy < 0 || xx >= gw || yy >= gh) continue;
        const n = yy * gw + xx;
        if (bildFeld[n] && !marke[n]) { marke[n] = 1; stapel.push(n); }
      }
    }
    if (f.felder.length >= gw * gh * ABBILDUNG_MIN && f.x1 - f.x0 + 1 >= ABBILDUNG_SEITE && f.y1 - f.y0 + 1 >= ABBILDUNG_SEITE) flaechen.push(f);
  }
  return flaechen;
}

/**
 * Abbildungen in Büchern sind Rechtecke. Erkannt werden aber nur ihre
 * dunklen, bunten oder unruhigen Teile; helle, glatte Flächen darin (eine
 * Fassade, Pergament, Himmel) sähen wie Papier aus und würden weiss.
 *
 * Darum zählt ein Feld auch als Bild, wenn in seiner Zeile links und rechts
 * und in seiner Spalte oben und unten grössere Bildflächen liegen: Es ist
 * von Abbildung umschlossen. Text zwischen zwei Abbildungen bleibt Text,
 * weil links und rechts von ihm kein Bild liegt.
 *
 * @returns Wie viele Felder dazukamen.
 */
function bildLueckenFuellen(bildFeld: Uint8Array, gw: number, gh: number): number {
  const zeileVon = new Int32Array(gh).fill(gw), zeileBis = new Int32Array(gh).fill(-1);
  const spalteVon = new Int32Array(gw).fill(gh), spalteBis = new Int32Array(gw).fill(-1);
  for (const f of grosseBildFlaechen(bildFeld, gw, gh)) for (const k of f.felder) {
    const x = k % gw, y = (k / gw) | 0;
    if (x < zeileVon[y]) zeileVon[y] = x;
    if (x > zeileBis[y]) zeileBis[y] = x;
    if (y < spalteVon[x]) spalteVon[x] = y;
    if (y > spalteBis[x]) spalteBis[x] = y;
  }
  let dazu = 0;
  for (let y = 0; y < gh; y++) for (let x = zeileVon[y] + 1; x < zeileBis[y]; x++) {
    const k = y * gw + x;
    if (!bildFeld[k] && y > spalteVon[x] && y < spalteBis[x]) { bildFeld[k] = 1; dazu++; }
  }
  return dazu;
}

/** Ab diesem Anteil an ihrem Rechteck gilt eine Bildfläche als Abbildung, die es ganz füllt. */
const ABBILDUNG_FUELLE = 0.6;
/** Ein Vollbild bedeckt mindestens so viel der Seite. */
const VOLLBILD_MIN = 0.4;
/** So breit darf der Streifen zwischen Vollbild und Seitenrand höchstens sein. */
const VOLLBILD_RAND = 0.25;
/** Papier ist mindestens so hell, gemessen am hellsten Papier der Seite. */
const VOLLBILD_PAPIER = 0.8;

/** Zeilen und Spalten, in denen eine Fläche weniger als diesen Teil ihrer breitesten hat, zählen nicht zum Rechteck. */
const KERN_ANTEIL = 0.3;

/**
 * Das Rechteck, das eine Bildfläche im Kern füllt: ohne dünne Ausläufer.
 * Hängt am Bild ein schmaler Streifen am Seitenrand (Buchschnitt, Schatten),
 * reichte das umschliessende Rechteck sonst über den Papierrand darunter.
 *
 * @returns Das Rechteck und wie viele Felder der Fläche darin liegen.
 */
function kernRechteck(f: BildFlaeche, gw: number): { x0: number; y0: number; x1: number; y1: number; drin: number } {
  const zeilen = new Uint32Array(f.y1 - f.y0 + 1), spalten = new Uint32Array(f.x1 - f.x0 + 1);
  for (const k of f.felder) { zeilen[((k / gw) | 0) - f.y0]++; spalten[(k % gw) - f.x0]++; }
  const grenzen = (z: Uint32Array) => {
    const schwelle = Math.max(...z) * KERN_ANTEIL;
    let a = 0, b = z.length - 1;
    while (a < b && z[a] < schwelle) a++;
    while (b > a && z[b] < schwelle) b--;
    return [a, b];
  };
  const [ya, yb] = grenzen(zeilen), [xa, xb] = grenzen(spalten);
  const r = { x0: f.x0 + xa, y0: f.y0 + ya, x1: f.x0 + xb, y1: f.y0 + yb, drin: 0 };
  for (const k of f.felder) {
    const x = k % gw, y = (k / gw) | 0;
    if (x >= r.x0 && x <= r.x1 && y >= r.y0 && y <= r.y1) r.drin++;
  }
  return r;
}

/**
 * Füllt das Rechteck einer Abbildung ganz, wenn die erkannten Teile es
 * weitgehend füllen: Am Rand eines Gemäldes liegen oft helle Himmel oder
 * Rauch, die weder links noch rechts von Bild umschlossen sind.
 *
 * Reicht ein grosses Bild fast bis an den Seitenrand, gehört auch der
 * Streifen davor zum Bild, soweit er dunkler ist als Papier: ein Gemälde
 * bis zum Rand, dessen dunkler, glatter Grund sonst weiss würde. Ein heller
 * Rand bleibt Papier.
 *
 * @param p90 Hellstes Zehntel je Feld.
 * @param schatten Papier im Schatten (siehe `schattenFelder`).
 * @returns Die gefüllten Rechtecke.
 */
function bildRechteckeFuellen(
  bildFeld: Uint8Array, gw: number, gh: number, p90: Float32Array, papierHell: number, schatten: Uint8Array,
): Rechteck[] {
  const rechtecke: Rechteck[] = [];
  const setzen = (x0: number, y0: number, x1: number, y1: number) => {
    for (let y = y0; y <= y1; y++) bildFeld.fill(1, y * gw + x0, y * gw + x1 + 1);
  };
  // Vom Bild nach aussen, Zeile für Zeile, solange es dunkler ist als
  // Papier: Ein heller Rand, der Buchschnitt oder Schrift auf Papier hält an.
  const nachAussen = (k: number, schritt: number, anzahl: number) => {
    for (let i = 0; i < anzahl; i++, k += schritt) {
      if (bildFeld[k]) continue;
      if (schatten[k] || p90[k] >= papierHell * VOLLBILD_PAPIER) return;
      bildFeld[k] = 1;
    }
  };
  for (const f of grosseBildFlaechen(bildFeld, gw, gh)) {
    const { x0, y0, x1, y1, drin } = kernRechteck(f, gw);
    const fb = x1 - x0 + 1, fh = y1 - y0 + 1;
    if (drin < fb * fh * ABBILDUNG_FUELLE) continue;
    setzen(x0, y0, x1, y1);
    rechtecke.push({ x0, y0, x1, y1 });
    if (fb * fh < gw * gh * VOLLBILD_MIN) continue;
    const randX = gw * VOLLBILD_RAND, randY = gh * VOLLBILD_RAND;
    for (let y = y0; y <= y1; y++) {
      if (x0 > 0 && x0 <= randX) nachAussen(y * gw + x0 - 1, -1, x0);
      if (x1 < gw - 1 && gw - 1 - x1 <= randX) nachAussen(y * gw + x1 + 1, 1, gw - 1 - x1);
    }
    for (let x = 0; x < gw; x++) {
      if (y0 > 0 && y0 <= randY) nachAussen((y0 - 1) * gw + x, -gw, y0);
      if (y1 < gh - 1 && gh - 1 - y1 <= randY) nachAussen((y1 + 1) * gw + x, gw, gh - 1 - y1);
    }
  }
  return rechtecke;
}

/** So tief ragen Unterlage, Buchschnitt und Schatten vom Seitenrand herein (Anteil der kürzeren Seite). */
const RANDSTUECK_TIEFE = 0.1;
/** Eine Linie (Kante der Blätter darunter) ist im Mittel höchstens so dick und mindestens so lang, in Feldern. */
const LINIE_DICKE = 2.5;
const LINIE_LAENGE = 8;
/** So viele Felder einer Abbildung sind mindestens sicher; ein Schatten hat nur vereinzelte. */
const ABBILDUNG_SICHER = 0.03;

/** Was ein Feld für die Suche nach Abbildungen ist. */
const PAPIERFELD = 0, NUR_DUNKEL = 1, BILDFELD = 2;

/** So viel der Helligkeit bleibt in einem Schatten von einem Feld zum nächsten mindestens; der Rand einer Abbildung ist steiler. */
const SCHATTEN_WEICH = 0.92;
/** So viele Felder hat ein Schatten, der vom Rand oder vom Bund kommt, mindestens im Streifen am Seitenrand … */
const SCHATTEN_AM_RAND = 12;
/** … der so breit ist, weil ganz außen oft noch eine Spur von Tisch, Buchschnitt oder weißer Ecke liegt. */
const SCHATTEN_RANDSTREIFEN = 3;
/** Im Mittel bleibt Papier im Schatten heller als dieser Anteil des hellen Papiers; darunter ist es der dunkle Grund eines Fotos oder Einbands. */
const SCHATTEN_HELL = 0.56;

/**
 * Papier im Schatten: Wölbt sich die Seite vom Licht weg, wird sie zum Rand
 * hin dunkler, als die Beleuchtungsfläche es erwartet. Der Schatten läuft
 * weich ins helle Papier aus und reicht bis an den Seitenrand. Eine
 * Abbildung hat eine Kante, und ihr heller Himmel endet vor dem Rand.
 * Ohne diese Trennung zählte der Schatten zur Abbildung, die er berührt.
 *
 * @param marke Je Feld PAPIERFELD, NUR_DUNKEL oder BILDFELD.
 * @param p90   Hellstes Zehntel je Feld.
 * @param papierHell Helligkeit des Papiers im Licht.
 * @returns 1 für jedes Feld, das nur im Schatten liegt.
 */
function schattenFelder(marke: Uint8Array, p90: Float32Array, papierHell: number, gw: number, gh: number): Uint8Array {
  const erreicht = new Uint8Array(marke.length);
  const offen: number[] = [];
  for (let k = 0; k < marke.length; k++) if (marke[k] === PAPIERFELD) { erreicht[k] = 1; offen.push(k); }
  while (offen.length) {
    const k = offen.pop()!, x = k % gw, y = (k / gw) | 0;
    for (const n of [x > 0 ? k - 1 : -1, x < gw - 1 ? k + 1 : -1, y > 0 ? k - gw : -1, y < gh - 1 ? k + gw : -1]) {
      if (n < 0 || erreicht[n] || marke[n] !== NUR_DUNKEL || p90[n] < p90[k] * SCHATTEN_WEICH) continue;
      erreicht[n] = 1;
      offen.push(n);
    }
  }
  const weich = erreicht.map((e, k) => (e && marke[k] === NUR_DUNKEL ? 1 : 0));
  const aus = new Uint8Array(marke.length), gesehen = new Uint8Array(marke.length);
  for (let start = 0; start < marke.length; start++) {
    if (!weich[start] || gesehen[start]) continue;
    const stueck = zusammenhang(weich, gesehen, gw, gh, start, 1);
    const amRand = stueck.filter((k) => {
      const x = k % gw, y = (k / gw) | 0;
      return Math.min(x, y, gw - 1 - x, gh - 1 - y) < SCHATTEN_RANDSTREIFEN;
    }).length;
    if (amRand < SCHATTEN_AM_RAND) continue;
    const hell = stueck.reduce((summe, k) => summe + p90[k], 0) / stueck.length;
    if (hell >= papierHell * SCHATTEN_HELL) for (const k of stueck) aus[k] = 1;
  }
  return aus;
}

/** Alles, was von `start` aus über Felder mit mindestens dem Wert `ab` zusammenhängt (8er-Nachbarschaft). */
function zusammenhang(marke: Uint8Array, gesehen: Uint8Array, gw: number, gh: number, start: number, ab: number): number[] {
  const felder = [start];
  gesehen[start] = 1;
  for (let i = 0; i < felder.length; i++) {
    const x = felder[i] % gw, y = (felder[i] / gw) | 0;
    for (let yy = Math.max(0, y - 1); yy <= Math.min(gh - 1, y + 1); yy++) for (let xx = Math.max(0, x - 1); xx <= Math.min(gw - 1, x + 1); xx++) {
      const n = yy * gw + xx;
      if (marke[n] >= ab && !gesehen[n]) { gesehen[n] = 1; felder.push(n); }
    }
  }
  return felder;
}

/**
 * Trennt Abbildungen von Schatten. Ein Feld, das nur dunkler ist als
 * erwartet, zählt, wo es an sichere Bildfelder grenzt (Himmel eines Fotos).
 * Für sich allein ist es ein Schatten – der Hand, am Bund, neben einem
 * Finger – und stünde als grauer Kasten auf der Textseite. Ebenso, wenn das
 * Sichere daneben gar kein Bild ist:
 *   - Unterlage und Buchschnitt, dunkle Stücke in einem schmalen Band am
 *     Seitenrand; eine Abbildung bis an den Rand reicht tiefer hinein;
 *   - die Kante der Blätter darunter, eine lange dünne Linie.
 * Was an den Seitenrand stösst, braucht zudem einen Kern von 3 × 3
 * Bildfeldern: Dort liegen die Schatten.
 *
 * @param marke Je Feld PAPIERFELD, NUR_DUNKEL oder BILDFELD.
 * @returns 1 für jedes Feld einer Abbildung.
 */
function abbildungsFelder(marke: Uint8Array, gw: number, gh: number): Uint8Array {
  const amRand = (k: number, breit: number) => {
    const x = k % gw, y = (k / gw) | 0;
    return Math.min(x, y, gw - 1 - x, gh - 1 - y) < breit;
  };
  const tief = Math.ceil(Math.min(gw, gh) * RANDSTUECK_TIEFE);
  const rein = marke.slice();
  let gesehen = new Uint8Array(marke.length);
  for (let start = 0; start < marke.length; start++) {
    if (marke[start] !== BILDFELD || gesehen[start]) continue;
    const stueck = zusammenhang(marke, gesehen, gw, gh, start, BILDFELD);
    const xs = stueck.map((k) => k % gw), ys = stueck.map((k) => (k / gw) | 0);
    const laenge = Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)) + 1;
    const linie = laenge >= LINIE_LAENGE && stueck.length <= laenge * LINIE_DICKE;
    const randstueck = stueck.some((k) => amRand(k, 1)) && stueck.every((k) => amRand(k, tief));
    if (linie || randstueck) for (const k of stueck) rein[k] = PAPIERFELD;
  }
  const kern = (k: number) => {
    if (amRand(k, 1)) return false;
    for (const n of [k - gw - 1, k - gw, k - gw + 1, k - 1, k, k + 1, k + gw - 1, k + gw, k + gw + 1]) if (rein[n] !== BILDFELD) return false;
    return true;
  };
  const aus = new Uint8Array(marke.length);
  gesehen = new Uint8Array(marke.length);
  for (let start = 0; start < marke.length; start++) {
    if (rein[start] !== BILDFELD || gesehen[start]) continue;
    const flaeche = zusammenhang(rein, gesehen, gw, gh, start, NUR_DUNKEL);
    const sicher = flaeche.filter((k) => rein[k] === BILDFELD);
    if (sicher.length < flaeche.length * ABBILDUNG_SICHER) continue;
    if (flaeche.some((k) => amRand(k, 1)) && !sicher.some(kern)) continue;
    for (const k of flaeche) aus[k] = 1;
  }
  return aus;
}

/** So weit liegen die Farbkanäle in einer blassen Abbildung im Mittel eines Feldes auseinander; weisses Papier bleibt unter 8. */
const TON_ABBILDUNG = 15, TON_PAPIER = 9;
/** Eine blasse Abbildung füllt ihr Rechteck fast ganz; ein Fleck oder der Schein eines Fingers nicht. */
const TON_FUELLE = 0.85;
/** Ab diesem Anteil der Seite ist es das Papier selbst, das getönt ist. */
const TON_SEITE = 0.7;
/** So viele Felder misst eine solche Abbildung mindestens auf jeder Seite; getönte Tabellenzeilen und Kästen sind flacher. */
const TON_SEITENLAENGE = 15;

/**
 * Abbildungen ohne kräftige Farben und Mitteltöne: Vergilbtes Pergament ist
 * so hell wie Papier und nur an seinem Ton zu erkennen, eine glatte Steinwand
 * nur daran, dass sie dunkler ist. Damit kein Lichtschein und kein Schatten
 * als Bild gilt, muss die Fläche ein Rechteck auf weissem Grund sein.
 *
 * @param marke Je Feld PAPIERFELD, NUR_DUNKEL oder BILDFELD; gefundene Felder werden BILDFELD.
 * @param bunt  Abstand der Farbkanäle je Feld, ohne den Farbstich des Lichts.
 */
function blasseAbbildungen(marke: Uint8Array, bunt: Float32Array, gw: number, gh: number): void {
  const kandidat = Uint8Array.from(bunt, (b, k) => (b >= TON_ABBILDUNG || marke[k] !== PAPIERFELD ? 1 : 0));
  for (const f of grosseBildFlaechen(kandidat, gw, gh)) {
    const { x0, y0, x1, y1, drin } = kernRechteck(f, gw);
    const flaeche = (x1 - x0 + 1) * (y1 - y0 + 1);
    if (Math.min(x1 - x0, y1 - y0) + 1 < TON_SEITENLAENGE || drin < flaeche * TON_FUELLE || flaeche > gw * gh * TON_SEITE) continue;
    // Das Feld gleich daneben liegt oft halb auf dem Bild; erst das nächste ist Papier.
    const rand: number[] = [];
    for (let x = x0; x <= x1; x++) for (const y of [y0 - 2, y1 + 2]) if (y >= 0 && y < gh) rand.push(y * gw + x);
    for (let y = y0; y <= y1; y++) for (const x of [x0 - 2, x1 + 2]) if (x >= 0 && x < gw) rand.push(y * gw + x);
    if (rand.filter((k) => bunt[k] < TON_PAPIER && marke[k] === PAPIERFELD).length < rand.length * 0.8) continue;
    for (const k of f.felder) marke[k] = BILDFELD;
  }
}

function hintergrundSchaetzen(bild: Pixel): Hintergrund {
  const { breite: w, hoehe: h, daten: d } = bild;
  const feld = Math.max(8, Math.round(Math.max(w, h) / 90));
  const gw = Math.ceil(w / feld), gh = Math.ceil(h / feld);
  const p90 = new Float32Array(gw * gh);
  const farbe = new Float32Array(gw * gh * 3);
  const bunt = new Float32Array(gw * gh);
  const mitte = new Float32Array(gw * gh);
  const tinte = new Float32Array(gw * gh);
  const stichRFeld = new Float32Array(gw * gh), stichBFeld = new Float32Array(gw * gh);
  const gesamt = new Uint32Array(64);
  const verteilung = new Uint32Array(64);
  const stich = farbstich(bild);
  for (let fy = 0; fy < gh; fy++) for (let fx = 0; fx < gw; fx++) {
    verteilung.fill(0);
    let n = 0;
    const x1 = Math.min(w, (fx + 1) * feld), y1 = Math.min(h, (fy + 1) * feld);
    for (let y = fy * feld; y < y1; y += 2) for (let x = fx * feld; x < x1; x += 2) {
      const l = lum(d, (y * w + x) * 4) >> 2;
      verteilung[Math.min(63, l)]++;
      gesamt[Math.min(63, l)]++;
      n++;
    }
    // Hellstes Zehntel: Papier, nicht Schrift.
    let s = 0, b = 63;
    for (; b > 0; b--) { s += verteilung[b]; if (s >= n * 0.1) break; }
    // Mitteltöne: Punkte zwischen Tinte und Papier des Feldes. Schrift ist
    // schwarz auf weiss (wenig dazwischen), eine Abbildung fast nur dazwischen.
    let mt = 0;
    for (let q = Math.ceil(b * 0.45); q <= Math.floor(b * 0.8); q++) mt += verteilung[q];
    let ti = 0;
    for (let q = 0; q < b * 0.45; q++) ti += verteilung[q];
    let m = 0, sr = 0, sg = 0, sb = 0, sc = 0;
    const [stichR, stichB] = stich((fx + 0.5) * feld, (fy + 0.5) * feld);
    for (let y = fy * feld; y < y1; y += 2) for (let x = fx * feld; x < x1; x += 2) {
      const i = (y * w + x) * 4;
      if ((lum(d, i) >> 2) < b) continue;
      sr += d[i]; sg += d[i + 1]; sb += d[i + 2];
      // Bunt ist, was nach Abzug des Farbstichs noch Farbe hat.
      const R = d[i] * stichR, B = d[i + 2] * stichB;
      sc += Math.max(R, d[i + 1], B) - Math.min(R, d[i + 1], B);
      m++;
    }
    const k = fy * gw + fx;
    p90[k] = b * 4 + 2;
    farbe[k * 3] = sr / (m || 1); farbe[k * 3 + 1] = sg / (m || 1); farbe[k * 3 + 2] = sb / (m || 1);
    bunt[k] = sc / (m || 1);
    mitte[k] = mt / (n || 1);
    tinte[k] = ti / (n || 1);
    stichRFeld[k] = stichR; stichBFeld[k] = stichB;
  }
  let alle = 0;
  for (const v of gesamt) alle += v;
  let median = 0;
  for (let s = 0; median < 63 && s + gesamt[median] < alle / 2; median++) s += gesamt[median];
  // Helligkeit des Papiers: das obere Fünftel der Felder.
  const sortiert = Float32Array.from(p90).sort();
  const papierHell = sortiert[Math.floor(sortiert.length * 0.8)] || 1;
  const gewicht = new Float32Array(gw * gh);
  const hellFarbe = new Float32Array(gw * gh * 3);
  const papier: [number, number, number] = [0, 0, 0];
  let zahl = 0, buntZahl = 0;
  for (let k = 0; k < gw * gh; k++) {
    if (bunt[k] >= 48) buntZahl++;
    hellFarbe[k * 3] = hellFarbe[k * 3 + 1] = hellFarbe[k * 3 + 2] = p90[k];
    // Papier: nicht zu dunkel, nicht bunt (Abbildungen, farbige Tafeln).
    if (p90[k] >= papierHell * 0.42 && bunt[k] < 48) {
      gewicht[k] = 1;
      papier[0] += farbe[k * 3]; papier[1] += farbe[k * 3 + 1]; papier[2] += farbe[k * 3 + 2];
      zahl++;
    }
  }
  if (zahl) { papier[0] /= zahl; papier[1] /= zahl; papier[2] /= zahl; } else papier.fill(papierHell);
  if (zahl && zahl < gw * gh) luekenFuellen(hellFarbe, gewicht, gw, gh);
  // Glätten: zweimal 3 × 3 mitteln.
  let hell = new Float32Array(gw * gh);
  for (let k = 0; k < hell.length; k++) hell[k] = hellFarbe[k * 3];
  for (let runde = 0; runde < 2; runde++) {
    const neu = new Float32Array(hell.length);
    for (let y = 0; y < gh; y++) for (let x = 0; x < gw; x++) {
      let s = 0, n = 0;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const xx = x + dx, yy = y + dy;
        if (xx < 0 || yy < 0 || xx >= gw || yy >= gh) continue;
        s += hell[yy * gw + xx]; n++;
      }
      neu[y * gw + x] = s / n;
    }
    hell = neu;
  }
  const istPapier = new Uint8Array(gw * gh);
  for (let k = 0; k < gw * gh; k++) istPapier[k] = gewicht[k] > 0 ? 1 : 0;
  const hg: Hintergrund = {
    hell, gw, gh, feld, papier, papierAnteil: zahl / (gw * gh), median: median * 4 + 2, papierHell, buntAnteil: buntZahl / (gw * gh), roh: p90, istPapier,
    bild: new Float32Array(gw * gh), abbildungen: [], bildAnteil: 0, stichR: stichRFeld, stichB: stichBFeld,
  };
  // Bildfelder: bunt, dunkel, voller Mitteltöne – oder deutlich dunkler, als
  // das Papier laut Beleuchtungsfläche hier sein müsste. Sonst sähen glatte,
  // helle Flächen (Himmel eines Fotos, grauer Grund mit weisser Schrift) wie
  // Papier aus und würden weiss gewaschen; ein weicher Schatten folgt der
  // Fläche und bleibt Papier.
  const sollHell = beleuchtungsFlaeche(hg);
  // Schatten am Bund: ein senkrechtes Band, über die ganze Höhe dunkler,
  // als die Fläche es erwartet (ein Polynom folgt dem steilen Abfall nicht).
  // Je Spalte der Median über das Papier; ein Schatten zieht ihn herunter,
  // eine Abbildung, die nur einen Teil der Höhe füllt, nicht.
  // Nur am Rand der Seite, wo der Bund liegen kann: Mitten in der Seite
  // ist ein dunkles Band eine Abbildung, kein Schatten.
  const spalteSchatten = new Float32Array(gw).fill(1);
  if (sollHell) {
    const werte: number[] = [];
    const rand = Math.ceil(gw * 0.2);
    for (let x = 0; x < gw; x++) {
      if (x >= rand && x < gw - rand) continue;
      werte.length = 0;
      for (let y = 0; y < gh; y++) {
        const k = y * gw + x;
        if (bunt[k] < 48 && p90[k] >= papierHell * 0.42) werte.push(p90[k] / sollHell((x + 0.5) * feld, (y + 0.5) * feld));
      }
      if (werte.length < gh * 0.5) continue;
      werte.sort((a, b) => a - b);
      spalteSchatten[x] = Math.min(1, werte[werte.length >> 1]);
    }
  }
  const marke = new Uint8Array(gw * gh);
  for (let y = 0; y < gh; y++) for (let x = 0; x < gw; x++) {
    const k = y * gw + x;
    // Schrift im Schatten am Bund ist auch dunkler als die Fläche (sie folgt
    // dem Schatten nicht), aber sie hat Tinte: Sie bleibt Papier und Schrift.
    const schriftImSchatten = spalteSchatten[x] < 0.97 && tinte[k] >= 0.03;
    const zuDunkel = sollHell && !schriftImSchatten ? p90[k] < sollHell((x + 0.5) * feld, (y + 0.5) * feld) * spalteSchatten[x] * 0.88 : false;
    if (bunt[k] >= 48 || p90[k] < papierHell * 0.42 || mitte[k] > 0.4) marke[k] = BILDFELD;
    else if (zuDunkel) marke[k] = NUR_DUNKEL;
  }
  const schatten = schattenFelder(marke, p90, papierHell, gw, gh);
  for (let k = 0; k < marke.length; k++) if (schatten[k]) marke[k] = PAPIERFELD;
  blasseAbbildungen(marke, bunt, gw, gh);
  const roh01 = abbildungsFelder(marke, gw, gh);
  // Nur, wo mehrere beisammenliegen: Ein einzelnes Feld ist eher eine fette
  // Überschrift oder unscharfe Schrift als eine Abbildung.
  const bildFeld = new Uint8Array(gw * gh);
  let bildZahl = 0;
  for (let y = 0; y < gh; y++) for (let x = 0; x < gw; x++) {
    if (!roh01[y * gw + x]) continue;
    let nachbarn = 0;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      const xx = x + dx, yy = y + dy;
      if ((dx || dy) && xx >= 0 && yy >= 0 && xx < gw && yy < gh && roh01[yy * gw + xx]) nachbarn++;
    }
    if (nachbarn >= 4) { bildFeld[y * gw + x] = 1; bildZahl++; }
  }
  bildZahl += bildLueckenFuellen(bildFeld, gw, gh);
  // Nicht mitgezählt: Der Anteil entscheidet, ob eine Textseite mit Bild
  // farbig bleibt, und war ohne diese Füllung abgestimmt.
  hg.abbildungen = bildRechteckeFuellen(bildFeld, gw, gh, p90, papierHell, schatten);
  // Die Bildfelder ein Feld weiter fassen (der Rand der Abbildung) und weich
  // auslaufen lassen.
  let bildWeich = new Float32Array(gw * gh);
  for (let y = 0; y < gh; y++) for (let x = 0; x < gw; x++) {
    let an = 0;
    for (let dy = -1; dy <= 1 && !an; dy++) for (let dx = -1; dx <= 1; dx++) {
      const xx = x + dx, yy = y + dy;
      if (xx >= 0 && yy >= 0 && xx < gw && yy < gh && bildFeld[yy * gw + xx]) { an = 1; break; }
    }
    bildWeich[y * gw + x] = an;
  }
  {
    const neu = new Float32Array(gw * gh);
    for (let y = 0; y < gh; y++) for (let x = 0; x < gw; x++) {
      let sm = 0, nn = 0;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const xx = x + dx, yy = y + dy;
        if (xx < 0 || yy < 0 || xx >= gw || yy >= gh) continue;
        sm += bildWeich[yy * gw + xx]; nn++;
      }
      neu[y * gw + x] = sm / nn;
    }
    bildWeich = neu;
  }
  hg.bild = bildWeich;
  hg.bildAnteil = bildZahl / (gw * gh);
  return hg;
}

/**
 * Für Bildseiten: die Beleuchtung als glatte Fläche (Polynom 2. Grades in x
 * und y) durch die hellen Papierfelder, mehrmals gerechnet, wobei Felder
 * deutlich unter der Fläche (Abbildung, nicht Papier) herausfallen. Anders
 * als das feldweise Papier füllt sie nichts aus einer grossen Farbfläche
 * auf – sonst würden matte Flächen einer Tafel (grüner Rock) fleckig weiss.
 * Gibt eine Funktion (x, y) → Papierhelligkeit zurück.
 */
function beleuchtungsFlaeche(hg: Hintergrund): ((x: number, y: number) => number) | null {
  const { gw, gh, roh, istPapier, papierHell } = hg;
  const merkmale = (fx: number, fy: number) => {
    const u = (fx + 0.5) / gw - 0.5, v = (fy + 0.5) / gh - 0.5;
    return [1, u, v, u * u, u * v, v * v];
  };
  let nimm = new Uint8Array(gw * gh);
  for (let k = 0; k < gw * gh; k++) nimm[k] = istPapier[k] && roh[k] >= papierHell * 0.7 ? 1 : 0;
  let c: number[] | null = null;
  for (let runde = 0; runde < 4; runde++) {
    const a = Array.from({ length: 6 }, () => new Array(7).fill(0));
    let n = 0;
    for (let fy = 0; fy < gh; fy++) for (let fx = 0; fx < gw; fx++) {
      const k = fy * gw + fx;
      if (!nimm[k]) continue;
      const m = merkmale(fx, fy);
      for (let i = 0; i < 6; i++) {
        for (let j = 0; j < 6; j++) a[i][j] += m[i] * m[j];
        a[i][6] += m[i] * roh[k];
      }
      n++;
    }
    if (n < 30) return c ? wert(c) : null;
    for (let i = 0; i < 6; i++) a[i][i] += 1e-6 * n;
    // Gauss-Elimination.
    for (let i = 0; i < 6; i++) {
      let p = i;
      for (let r = i + 1; r < 6; r++) if (Math.abs(a[r][i]) > Math.abs(a[p][i])) p = r;
      [a[i], a[p]] = [a[p], a[i]];
      for (let r = 0; r < 6; r++) {
        if (r === i || a[i][i] === 0) continue;
        const f = a[r][i] / a[i][i];
        for (let j = i; j < 7; j++) a[r][j] -= f * a[i][j];
      }
    }
    c = a.map((z, i) => (z[i] ? z[6] / z[i] : 0));
    const neu = new Uint8Array(gw * gh);
    for (let fy = 0; fy < gh; fy++) for (let fx = 0; fx < gw; fx++) {
      const k = fy * gw + fx;
      const m = merkmale(fx, fy);
      const f = m.reduce((s, v, i) => s + v * c![i], 0);
      neu[k] = istPapier[k] && roh[k] >= f * 0.92 ? 1 : 0;
    }
    nimm = neu;
  }
  return c ? wert(c) : null;

  function wert(k: number[]) {
    const lo = papierHell * 0.5, hi = 255;
    return (x: number, y: number) => {
      const m = merkmale(x / hg.feld - 0.5, y / hg.feld - 0.5);
      return Math.min(hi, Math.max(lo, m.reduce((s, v, i) => s + v * k[i], 0)));
    };
  }
}

/** Papierhelligkeit am Bildpunkt (bilinear zwischen den Feldmitten). */
function hellAn(hg: Hintergrund, x: number, y: number): number {
  const fx = Math.min(hg.gw - 1, Math.max(0, x / hg.feld - 0.5));
  const fy = Math.min(hg.gh - 1, Math.max(0, y / hg.feld - 0.5));
  const x0 = fx | 0, y0 = fy | 0, x1 = Math.min(hg.gw - 1, x0 + 1), y1 = Math.min(hg.gh - 1, y0 + 1);
  const ax = fx - x0, ay = fy - y0;
  const h = hg.hell;
  return (h[y0 * hg.gw + x0] * (1 - ax) + h[y0 * hg.gw + x1] * ax) * (1 - ay) + (h[y1 * hg.gw + x0] * (1 - ax) + h[y1 * hg.gw + x1] * ax) * ay;
}

/** Das Papier einer Seite, wie es das Foto zeigt. */
export interface Papier {
  /** Faktoren für Rot und Blau, mit denen es farblos wird. */
  rot: number;
  blau: number;
  /** Helligkeit, 0…255. */
  hell: number;
}

/** Bringt ein farbiges Blatt auf das Licht der Nachbarseite: ihr Papier wäre damit weiss, seine eigene Farbe bleibt. */
function anPapierAngleichen(bild: Pixel, weiss: Papier): void {
  const { daten: d } = bild;
  const f = 245 / Math.max(60, weiss.hell);
  for (let i = 0; i < d.length; i += 4) {
    d[i] *= weiss.rot * f;
    d[i + 1] *= f;
    d[i + 2] *= weiss.blau * f;
  }
}

export interface AufbereitenOptionen {
  /** Farbig lassen (Bildtafeln): nur Weissabgleich und sanfte Korrektur. */
  farbig: boolean;
  /** Nicht um 90° drehen, auch wenn die Zeilen senkrecht zu laufen scheinen. */
  nichtVierteln?: boolean;
  /** Die Seite ist ein randloses farbiges Bild; hier das weisse Papier der Nachbarseite (siehe `farbigesBlatt`). */
  farbigesBlatt?: Papier;
}

/**
 * Für jede Bildspalte die beiden benachbarten Gitterfelder und den Anteil
 * dazwischen – einmal vorab, weil sie für alle Zeilen gleich sind.
 */
function spaltenImGitter(w: number, gw: number, feld: number) {
  const xi = new Int32Array(w), xj = new Int32Array(w), xa = new Float32Array(w);
  for (let x = 0; x < w; x++) {
    const fx = Math.min(gw - 1, Math.max(0, x / feld - 0.5));
    xi[x] = fx | 0; xj[x] = Math.min(gw - 1, xi[x] + 1); xa[x] = fx - xi[x];
  }
  return { xi, xj, xa };
}

/** So weit reicht der Streifen am Seitenrand, in dem `papierRahmen` Papier sucht (Anteil der Breite). */
const RAHMEN_TIEFE = 0.07;

/**
 * Steht das Dunkle auf Papier? Eine Tafel über fast die ganze Seite ist so
 * dunkel wie ein Einband, hat aber ringsum einen hellen Papierrand. Eine
 * Seite darf fehlen: Am Bund liegt oft Schatten.
 */
function papierRahmen(hg: Hintergrund): boolean {
  if (hg.papierHell < hg.median * 1.5) return false;
  const { gw, gh, roh, istPapier } = hg;
  const tiefe = Math.max(2, Math.round(gw * RAHMEN_TIEFE));
  // Das äußerste Feld bleibt weg: Dort liegt oft noch der Tisch.
  const anteil = (x0: number, x1: number, y0: number, y1: number) => {
    let papier = 0, n = 0;
    for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
      n++;
      if (istPapier[y * gw + x] && roh[y * gw + x] >= hg.papierHell * 0.7) papier++;
    }
    return n ? papier / n : 0;
  };
  const seiten = [
    anteil(1, gw - 1, 1, tiefe), anteil(1, gw - 1, gh - tiefe, gh - 1),
    anteil(1, tiefe, 1, gh - 1), anteil(gw - tiefe, gw - 1, 1, gh - 1),
  ].sort((a, b) => b - a);
  return seiten[2] >= 0.7;
}

/** Ergebnis von `aufbereiten`: was über die Seite bekannt wurde. */
export interface Aufbereitet {
  dunkel: boolean;
  buntAnteil: number;
  bildAnteil: number;
  /** Wo Abbildungen liegen, je Feld (siehe `Hintergrund.bild`). */
  maske: { bild: Float32Array; gw: number; feld: number; abbildungen: Rechteck[] };
}

/**
 * Ändert das Bild selbst: Beleuchtung ausgleichen, grau (oder farbig mit
 * Weissabgleich). Eine dunkle Seite (Einband) bleibt, wie sie ist.
 */
export function aufbereiten(bild: Pixel, o: AufbereitenOptionen): Aufbereitet {
  const hg = hintergrundSchaetzen(bild);
  const befund = (dunkel: boolean): Aufbereitet =>
    ({ dunkel, buntAnteil: hg.buntAnteil, bildAnteil: hg.bildAnteil, maske: { bild: hg.bild, gw: hg.gw, feld: hg.feld, abbildungen: hg.abbildungen } });
  // Ein dunkler Einband: Die meisten Punkte sind viel dunkler als das
  // Helle der Seite (helle Schrift, Abbildung).
  const dunkel = (hg.median < 95 || hg.median < hg.papierHell * 0.6 || hg.papierAnteil < 0.2) && !papierRahmen(hg);
  if (dunkel) return befund(dunkel);
  const { breite: w, hoehe: h, daten: d } = bild;
  const pl = (hg.papier[0] * 77 + hg.papier[1] * 150 + hg.papier[2] * 29) / 256;
  // Weissabgleich: das Papier soll neutral sein.
  const wb = hg.papier.map((c) => pl / Math.max(1, c));
  const tabelle = new Uint8ClampedArray(1024);
  {
    // Wie dunkel ist die Schrift (relativ zum Papier)? Das dunkelste
    // Prozent wird schwarz – auf einer blassen, unscharfen Seite liegt es
    // bei 0,5, auf einer guten bei 0,15.
    const verteilung = new Uint32Array(1024);
    let n = 0;
    for (let y = 0; y < h; y += 3) for (let x = 0; x < w; x += 3) {
      const v = lum(d, (y * w + x) * 4) / Math.max(8, hellAn(hg, x, y));
      verteilung[Math.min(1023, Math.round((v / 1.25) * 1023))]++;
      n++;
    }
    let schwarz = 0;
    for (let s = 0; schwarz < 1023 && s + verteilung[schwarz] < n * 0.01; schwarz++) s += verteilung[schwarz];
    const sw = Math.min(0.55, (schwarz / 1023) * 1.25 + 0.05);
    const weiss = 0.9;
    // Grau: Papier (≥ 0,9) weiss, Schrift kräftig, weicher Übergang.
    for (let i = 0; i < 1024; i++) {
      const v = (i / 1023) * 1.25; // Anteil der Papierhelligkeit, 0 … 1,25
      const t = Math.min(1, Math.max(0, (v - sw) / (weiss - sw)));
      tabelle[i] = Math.round(255 * Math.pow(t, 1.3));
    }
  }
  const flaeche = o.farbig ? beleuchtungsFlaeche(hg) : null;
  if (!o.farbig) {
    // Der häufige Fall, einmal je Bildpunkt: Die Papierhelligkeit wird wie
    // in `hellAn` zwischen den Feldmitten gemittelt, aber die Lage in x
    // steht für alle Zeilen fest und wird nur einmal gerechnet.
    const { gw, gh, feld, hell } = hg;
    const { xi, xj, xa } = spaltenImGitter(w, gw, feld);
    const faktor = 1023 / 1.25;
    for (let y = 0, i = 0; y < h; y++) {
      const fy = Math.min(gh - 1, Math.max(0, y / feld - 0.5));
      const y0 = (fy | 0) * gw, y1 = Math.min(gh - 1, (fy | 0) + 1) * gw, ay = fy - (fy | 0);
      for (let x = 0; x < w; x++, i += 4) {
        const ax = xa[x], a = xi[x], b = xj[x];
        const p = (hell[y0 + a] * (1 - ax) + hell[y0 + b] * ax) * (1 - ay) + (hell[y1 + a] * (1 - ax) + hell[y1 + b] * ax) * ay;
        const l = (d[i] * 77 + d[i + 1] * 150 + d[i + 2] * 29) / 256;
        const k = Math.round((l / (p < 8 ? 8 : p)) * faktor);
        d[i] = d[i + 1] = d[i + 2] = tabelle[k > 1023 ? 1023 : k];
      }
    }
    return befund(dunkel);
  }
  // Farbig: Das Papier wird geweisst wie auf einer grauen Seite, nur bleibt
  // die Farbe erhalten (rote Überschriften bleiben rot). Abbildungen bekommen
  // nur den sanften Ausgleich der Beleuchtung.
  {
    const { gw, gh, feld, hell, bild: bildFeld, stichR, stichB } = hg;
    // Unter einer grossen Abbildung gibt es kein Papier, an dem sich die
    // Beleuchtung messen liesse; die Fläche sackt dort ab, und helle Stellen
    // des Bildes (Pergament, Himmel) würden reinweiss. Darum nie stärker
    // aufhellen, als es knapp unter dem hellsten Papier nötig wäre.
    const boden = Math.max(8, hg.papierHell * 0.9);
    const { xi, xj, xa } = spaltenImGitter(w, gw, feld);
    const faktor = 1023 / 1.25;
    for (let y = 0, i = 0; y < h; y++) {
      const fy = Math.min(gh - 1, Math.max(0, y / feld - 0.5));
      const y0 = (fy | 0) * gw, y1 = Math.min(gh - 1, (fy | 0) + 1) * gw, ay = fy - (fy | 0);
      for (let x = 0; x < w; x++, i += 4) {
        const ax = xa[x], a = xi[x], b = xj[x];
        const m = (bildFeld[y0 + a] * (1 - ax) + bildFeld[y0 + b] * ax) * (1 - ay) + (bildFeld[y1 + a] * (1 - ax) + bildFeld[y1 + b] * ax) * ay;
        let r = d[i], g = d[i + 1], bl = d[i + 2];
        let wr = 0, wg = 0, wb2 = 0;
        if (m < 0.999) {
          // Papier und Schrift: Helligkeit über die Kurve, Farbe bleibt.
          const p = (hell[y0 + a] * (1 - ax) + hell[y0 + b] * ax) * (1 - ay) + (hell[y1 + a] * (1 - ax) + hell[y1 + b] * ax) * ay;
          const R = r * stichR[y0 + a], B = bl * stichB[y0 + a];
          const l = (R * 77 + g * 150 + B * 29) / 256;
          const k = Math.round(((r * 77 + g * 150 + bl * 29) / 256 / (p < 8 ? 8 : p)) * faktor);
          const ziel = tabelle[k > 1023 ? 1023 : k];
          if (ziel >= 250) { wr = wg = wb2 = 255; } else {
            const f = ziel / (l < 1 ? 1 : l);
            wr = R * f; wg = g * f; wb2 = B * f;
          }
        }
        if (m > 0.001) {
          // Abbildung: sanft, Papier knapp weiss, Farben behalten.
          const f = 245 / Math.max(boden, flaeche ? flaeche(x, y) : hellAn(hg, x, y));
          r = r * wb[0] * f; g = g * wb[1] * f; bl = bl * wb[2] * f;
          d[i] = r * m + wr * (1 - m); d[i + 1] = g * m + wg * (1 - m); d[i + 2] = bl * m + wb2 * (1 - m);
        } else {
          d[i] = wr; d[i + 1] = wg; d[i + 2] = wb2;
        }
      }
    }
  }
  return befund(dunkel);
}

/**
 * Schärfe, feldweise: Die Seite (auf ≈ 600 Punkten Breite, ohne Rand) in
 * Felder von 30 × 30 Punkten; in jedem Feld mit deutlichem Kontrast (Schrift,
 * Konturen – nicht leeres Papier, nicht glatte Farbfläche) die Varianz des
 * Laplace-Filters geteilt durch die Varianz der Helligkeit (× 1000), also
 * unabhängig vom Kontrast. `text` ist das obere Viertel dieser Felder
 * (Textseiten: fast jedes Feld trägt Schrift), `bild` das obere Zehntel
 * (Bildtafeln: nur Bildunterschrift und Konturen sind scharf zu messen).
 * Ein Mittel über die ganze Seite liesse glatte Farbflächen einer scharfen
 * Tafel unscharf erscheinen.
 *
 * Messwerte an Handyfotos: Text unscharf um 3000, scharf 4300–5700; Tafel
 * unscharf um 500, scharf 3100–4500.
 */
export function schaerfeMessen(bild: Pixel): { text: number; bild: number; felder: number } {
  const { g, w, h } = verkleinern(bild, 600);
  const feld = 30;
  const rx = Math.max(1, Math.round(w * 0.08)), ry = Math.max(1, Math.round(h * 0.06));
  const werte: number[] = [];
  for (let ty = ry; ty + feld <= h - ry; ty += feld) for (let tx = rx; tx + feld <= w - rx; tx += feld) {
    let s = 0, s2 = 0, m1 = 0, m2 = 0, n = 0;
    for (let y = ty; y < ty + feld; y++) for (let x = tx; x < tx + feld; x++) {
      const k = y * w + x;
      const l = g[k - 1] + g[k + 1] + g[k - w] + g[k + w] - 4 * g[k];
      s += l; s2 += l * l; m1 += g[k]; m2 += g[k] * g[k]; n++;
    }
    const streuung = m2 / n - (m1 / n) ** 2;
    if (streuung < 400) continue; // Papier oder glatte Fläche: sagt nichts über die Schärfe
    werte.push(((s2 / n - (s / n) ** 2) / streuung) * 1000);
  }
  if (!werte.length) return { text: 0, bild: 0, felder: 0 };
  werte.sort((a, b) => a - b);
  const anteil = (q: number) => werte[Math.floor((werte.length - 1) * q)];
  return { text: anteil(0.75), bild: anteil(0.9), felder: werte.length };
}

/** Ab hier gilt eine Textseite als scharf genug (`schaerfeMessen().text`). */
export const SCHAERFE_GRENZE = 3700;
/**
 * Darunter ist eine Bildseite verwackelt (`schaerfeMessen().bild`). Bleistift-
 * zeichnungen, Fotos und weiche Lithografien messen scharf schon ab etwa 700;
 * erst eine verwackelte Tafel liegt deutlich darunter. Die Grenze warnt
 * deshalb nur bei grober Unschärfe, alles andere sieht man am Bild selbst.
 */
export const SCHAERFE_GRENZE_BILD = 600;

/**
 * Anteil deutlich farbiger Punkte im Inneren der Seite (ohne 10 % Rand, wo
 * Tisch, Nachbarseite oder Finger liegen). Vorher wird der Farbstich des
 * Lichts abgezogen (`farbstich`), damit vergilbtes Papier und eine Seite im
 * Schatten nicht als Farbe zählen. Gezählt wird ein Punkt, wenn sein
 * stärkster und schwächster Kanal mehr als 45 auseinander liegen.
 *
 * Text- und Tabellenseiten liegen bei 0–0,1 %, eine Karte mit farbigen
 * Truppen bei 0,2 %, eine Seite mit farbiger Abbildung bei mehreren Prozent.
 */
export function farbAnteil(bild: Pixel, stich: (x: number, y: number) => [number, number] = farbstich(bild)): number {
  const { breite: w, hoehe: h, daten: d } = bild;
  const x0 = Math.floor(w * 0.1), x1 = Math.ceil(w * 0.9), y0 = Math.floor(h * 0.1), y1 = Math.ceil(h * 0.9);
  const schritt = Math.max(1, Math.floor(Math.sqrt(((x1 - x0) * (y1 - y0)) / 200000)));
  const lum: number[] = [];
  for (let y = y0; y < y1; y += schritt) for (let x = x0; x < x1; x += schritt) {
    const i = (y * w + x) * 4;
    lum.push(d[i] * 0.3 + d[i + 1] * 0.59 + d[i + 2] * 0.11);
  }
  if (lum.length === 0) return 0;
  let bunt = 0;
  for (let y = y0; y < y1; y += schritt) for (let x = x0; x < x1; x += schritt) {
    const i = (y * w + x) * 4;
    const [fr, fb] = stich(x, y);
    const R = d[i] * fr, G = d[i + 1], B = d[i + 2] * fb;
    if (Math.max(R, G, B) - Math.min(R, G, B) > 45) bunt++;
  }
  return bunt / lum.length;
}

/** Ab diesem `farbAnteil` bleibt eine Seite farbig. */
export const FARB_GRENZE = 0.003;

/** So weit liegen in einer farbigen Abbildung die Kanäle im bunten Zehntel der Felder auseinander. */
const BLASSE_FARBE = 14;

/**
 * Ist eine der Abbildungen farbig, auch wenn ihre Farben matt sind (Aquarell,
 * nachgedunkeltes Gemälde)? `farbAnteil` zählt nur kräftige Farbe; matte geht
 * im einzelnen Bildpunkt im Rauschen unter und zeigt sich erst im Mittel
 * eines kleinen Feldes. Gemessen am bunten Zehntel: Schwarzweissbilder
 * höchstens 10, matte Gemälde ab 20.
 *
 * @param rechtecke Die Abbildungen in Bildpunkten von `bild`.
 */
export function farbigeAbbildung(bild: Pixel, rechtecke: Rechteck[]): boolean {
  if (!rechtecke.length) return false;
  const { breite: w, daten: d } = bild, stich = farbstich(bild), feld = 16;
  return rechtecke.some((r) => {
    const abstand: number[] = [];
    for (let y = r.y0; y + feld <= r.y1; y += feld) for (let x = r.x0; x + feld <= r.x1; x += feld) {
      let R = 0, G = 0, B = 0;
      for (let yy = y; yy < y + feld; yy += 2) for (let xx = x; xx < x + feld; xx += 2) {
        const i = (yy * w + xx) * 4;
        R += d[i]; G += d[i + 1]; B += d[i + 2];
      }
      const [fr, fb] = stich(x + feld / 2, y + feld / 2);
      R *= fr; B *= fb;
      abstand.push((Math.max(R, G, B) - Math.min(R, G, B)) / (feld * feld / 4));
    }
    abstand.sort((a, b) => a - b);
    return (abstand[Math.floor((abstand.length - 1) * 0.9)] ?? 0) >= BLASSE_FARBE;
  });
}

/**
 * Tinte (dunkle Punkte im aufbereiteten Bild), Schräglage und Richtung der
 * Zeilen. Die Zeilen ergeben im Profil quer zu ihnen scharfe Spitzen; die
 * Drehung mit den schärfsten Spitzen ist die richtige.
 */
export function textLage(bild: Pixel): { tinte: number; schraeg: number; quer: boolean; zeilen: number } {
  const { g, w, h } = verkleinern(bild, 500, true);
  const punkte: number[] = [];
  let tinte = 0;
  // Ränder (5 %) auslassen: Dort liegen Schatten und Nachbarseiten.
  const rx = Math.round(w * 0.05), ry = Math.round(h * 0.05);
  let flaeche = 0;
  for (let y = ry; y < h - ry; y++) for (let x = rx; x < w - rx; x++) {
    flaeche++;
    if (g[y * w + x] < 128) { tinte++; punkte.push(x - w / 2, y - h / 2); }
  }
  const anteil = flaeche ? tinte / flaeche : 0;
  if (punkte.length < 200) return { tinte: anteil, schraeg: 0, quer: false, zeilen: 0 };
  const schaerfe = (winkel: number, senkrecht: boolean) => {
    const a = (winkel * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a);
    const groesse = Math.ceil(Math.hypot(w, h)) + 2;
    const profil = new Float32Array(groesse);
    for (let i = 0; i < punkte.length; i += 2) {
      const x = punkte[i], y = punkte[i + 1];
      const v = senkrecht ? x * c + y * s : -x * s + y * c;
      profil[Math.round(v + groesse / 2)]++;
    }
    let q = 0;
    for (let i = 1; i < groesse; i++) { const dd = profil[i] - profil[i - 1]; q += dd * dd; }
    return q;
  };
  let beste = 0, besteWert = -1;
  for (let a = -5; a <= 5.001; a += 0.25) {
    const v = schaerfe(a, false);
    if (v > besteWert) { besteWert = v; beste = a; }
  }
  let querWert = -1;
  for (let a = -5; a <= 5.001; a += 0.5) querWert = Math.max(querWert, schaerfe(a, true));
  // Nur bei deutlichen Zeilen drehen: Textseiten liegen bei 4 bis 16, eine
  // Farbtafel bei etwa 1,4.
  const quer = anteil > 0.01 && querWert > besteWert * 3;
  // Schärfe des Profils je Tintenpunkt, gegen die Richtung quer dazu.
  const zeilen = Math.max(besteWert, querWert) / Math.max(1, Math.min(besteWert, querWert)) - 1;
  return { tinte: anteil, schraeg: quer ? 0 : beste, quer, zeilen };
}

/** Unter so vielen Zeilen ist der Unterschied oben/unten Zufall. */
const AUFRECHT_MIN_ZEILEN = 5;
/** Erst darunter gilt eine Seite als verkehrt; aufrechte Textseiten liegen fast alle über 0,1. */
const KOPF_GRENZE = -0.15;

/**
 * Steht eine Aufnahme auf dem Kopf? Entschieden wird über alle ihre Seiten
 * gemeinsam, weil beide Hälften einer Doppelseite gleich liegen: im Mittel
 * deutlich verkehrt, und keine Seite deutlich aufrecht. Bildseiten und
 * Seiten mit wenig Text zählen nicht mit.
 *
 * @returns `true` nur, wenn mindestens eine Seite messbar war und alle
 *          messbaren dafür sprechen.
 */
export function stehtAufDemKopf(befunde: (Befund | undefined)[]): boolean {
  const werte = befunde.map((b) => b?.aufrecht).filter((w): w is number => w !== undefined);
  if (werte.length === 0) return false;
  const mittel = werte.reduce((a, b) => a + b, 0) / werte.length;
  return mittel < KOPF_GRENZE && werte.every((w) => w < 0.1);
}

/**
 * Steht der Text aufrecht oder auf dem Kopf? Ohne Texterkennung, an den
 * Zeilen selbst: Über die Mittellänge ragen viel mehr Buchstaben hinaus
 * (Grossbuchstaben, b d f h k l t, in Fraktur dazu ſ) als darunter (g j p
 * q y). In jeder Zeile steht deshalb oberhalb des dichten Kerns mehr Tinte
 * als unterhalb – auf dem Kopf ist es umgekehrt.
 *
 * Erwartet eine aufbereitete, gerade gerichtete Seite mit waagrechten Zeilen.
 *
 * @returns −1 … 1: deutlich über 0 aufrecht, deutlich unter 0 auf dem Kopf,
 *          nahe 0 oder bei zu wenig Zeilen unklar. `zeilen` ist die Zahl der
 *          ausgewerteten Zeilen.
 */
export function textAufrecht(bild: Pixel): { wert: number; zeilen: number } {
  const { g, w, h } = verkleinern(bild, 1000, true);
  const rx = Math.round(w * 0.05);
  const profil = new Float32Array(h);
  for (let y = 0; y < h; y++) {
    let n = 0;
    for (let x = rx; x < w - rx; x++) if (g[y * w + x] < 128) n++;
    profil[y] = n;
  }
  let maxZeile = 0;
  for (const v of profil) if (v > maxZeile) maxZeile = v;
  // Zwischen den Zeilen ist (fast) keine Tinte; ein Rest von Flecken bleibt darunter.
  const leer = Math.max(2, maxZeile * 0.04);
  let oben = 0, unten = 0, zeilen = 0;
  for (let y = 0; y < h; ) {
    if (profil[y] <= leer) { y++; continue; }
    const anfang = y;
    while (y < h && profil[y] > leer) y++;
    const ende = y - 1;
    const hoehe = ende - anfang + 1;
    if (hoehe < 5 || hoehe > h * 0.15) continue;
    let spitze = 0;
    for (let i = anfang; i <= ende; i++) spitze = Math.max(spitze, profil[i]);
    // Kern: die Mittellänge, wo die Zeile am dichtesten ist.
    let k0 = anfang, k1 = ende;
    while (k0 < ende && profil[k0] < spitze * 0.5) k0++;
    while (k1 > anfang && profil[k1] < spitze * 0.5) k1--;
    if (k1 <= k0) continue;
    for (let i = anfang; i < k0; i++) oben += profil[i];
    for (let i = k1 + 1; i <= ende; i++) unten += profil[i];
    zeilen++;
  }
  if (zeilen < 3 || oben + unten === 0) return { wert: 0, zeilen };
  return { wert: (oben - unten) / (oben + unten), zeilen };
}

/** Um einen kleinen Winkel drehen (Grad, im Uhrzeigersinn), Ecken weiss. */
export function geradeDrehen(bild: Pixel, grad: number): Pixel {
  if (Math.abs(grad) < 0.2) return bild;
  const { breite: w, hoehe: h, daten: d } = bild;
  const a = (grad * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a);
  const aus = new Uint8ClampedArray(d.length);
  const mx = w / 2, my = h / 2;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    // Rückwärts: Woher kommt dieser Punkt?
    const dx = x - mx, dy = y - my;
    const sx = dx * c + dy * s + mx, sy = -dx * s + dy * c + my;
    const o = (y * w + x) * 4;
    const x0 = Math.floor(sx), y0 = Math.floor(sy);
    if (x0 < 0 || y0 < 0 || x0 >= w - 1 || y0 >= h - 1) { aus[o] = aus[o + 1] = aus[o + 2] = 255; aus[o + 3] = 255; continue; }
    const ax = sx - x0, ay = sy - y0;
    for (let k = 0; k < 3; k++) {
      const i = (y0 * w + x0) * 4 + k;
      aus[o + k] = (d[i] * (1 - ax) + d[i + 4] * ax) * (1 - ay) + (d[i + w * 4] * (1 - ax) + d[i + w * 4 + 4] * ax) * ay;
    }
    aus[o + 3] = 255;
  }
  return { breite: w, hoehe: h, daten: aus };
}

/**
 * Dunkle Streifen am Rand entfernen: Scannerdeckel, Buchschnitt, ein
 * Streifen der Nachbarseite, schwarze Kanten nach dem Geradedrehen, die
 * Unterlage rings um das Blatt. Entfernt wird, was dunkel ist, den Bildrand berührt und ganz in einem schmalen
 * Band am Rand liegt (`band`, Anteil der kürzeren Seite) – eine Abbildung,
 * die bis an den Rand reicht, ragt weiter hinein und bleibt. Übermalt wird
 * mit der Papierfarbe. Gibt den Anteil der übermalten Fläche zurück.
 *
 * @param schutz Rechtecke der Abbildungen in Bildpunkten: Darin wird nichts
 *               übermalt, auch dunkle Stücke am Rand nicht.
 */
export function randSaeubern(bild: Pixel, band = 0.06, schutz: Rechteck[] = []): number {
  const { breite: w, hoehe: h, daten: d } = bild;
  const zelle = Math.max(1, Math.round(Math.max(w, h) / 500));
  const gw = Math.ceil(w / zelle), gh = Math.ceil(h / zelle);
  // Je Zelle der dunkelste Punkt (Linien bleiben sichtbar) und die Helligkeit.
  const min = new Uint8Array(gw * gh).fill(255);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = (y * w + x) * 4, k = Math.floor(y / zelle) * gw + Math.floor(x / zelle);
    const l = (d[i] * 77 + d[i + 1] * 150 + d[i + 2] * 29) >> 8;
    if (l < min[k]) min[k] = l;
  }
  const dunkel = (k: number) => min[k] < 110;
  // Papierfarbe: Mittel der hellsten Zellen (aus dem Bild selbst).
  const hellste = [...min].sort((a, b) => b - a)[Math.floor(min.length * 0.2)];
  let pr = 0, pg = 0, pb = 0, pn = 0;
  for (let y = 0; y < h; y += zelle) for (let x = 0; x < w; x += zelle) {
    const i = (y * w + x) * 4;
    if (min[Math.floor(y / zelle) * gw + Math.floor(x / zelle)] >= hellste) { pr += d[i]; pg += d[i + 1]; pb += d[i + 2]; pn++; }
  }
  const papier = pn ? [pr / pn, pg / pn, pb / pn] : [255, 255, 255];
  const tief = Math.max(2, Math.round((Math.min(gw, gh) * band)));
  // Auch der Schnitt selbst kann als schmale Bildfläche erkannt sein: Schutz
  // gibt nur ein Rechteck, das breiter ist als zwei Randbänder.
  const breitBand = 2 * band * Math.min(w, h);
  const bilder = schutz.filter((r) => Math.min(r.x1 - r.x0, r.y1 - r.y0) + 1 > breitBand);
  const inBild = (x0: number, x1: number, y0: number, y1: number) =>
    bilder.some((r) => x0 * zelle >= r.x0 && (x1 + 1) * zelle - 1 <= r.x1 && y0 * zelle >= r.y0 && (y1 + 1) * zelle - 1 <= r.y1);
  const saum = Math.max(1, Math.round(tief / 8));
  const marke = new Int32Array(gw * gh).fill(-1);
  const weg: number[] = [];
  // Lange, dünne Linien am Rand (Schnitt, Kante der Nachbarseite) sind nie
  // Teil einer Abbildung und gehen auch in deren Rechteck weg.
  const linie = new Uint8Array(gw * gh);
  // Je Seite (links, rechts, oben, unten) die Spanne quer zum Rand.
  const entfernt: { seite: number; a: number; b: number }[] = [];
  const rahmen = new Set<number>();
  const uebrig: { seite: number; a: number; b: number; von: number; bis: number; glied: number[]; allein: boolean }[] = [];
  // Ist es zur Seitenmitte hin auf einige Zellen frei? Ein Buchstabe hat
  // seine Nachbarn im Wort dicht daneben, ein Strich am Schnitt nicht.
  const luecke = Math.max(3, Math.round(tief / 4));
  const frei = (x0: number, x1: number, y0: number, y1: number, rx: number, ry: number) => {
    const ax = rx > 0 ? x1 + 1 : rx < 0 ? x0 - luecke : x0, bx = rx > 0 ? x1 + luecke : rx < 0 ? x0 - 1 : x1;
    const ay = ry > 0 ? y1 + 1 : ry < 0 ? y0 - luecke : y0, by = ry > 0 ? y1 + luecke : ry < 0 ? y0 - 1 : y1;
    for (let y = Math.max(0, ay); y <= Math.min(gh - 1, by); y++) for (let x = Math.max(0, ax); x <= Math.min(gw - 1, bx); x++) {
      if (dunkel(y * gw + x)) return false;
    }
    return true;
  };
  let teil = 0;
  // Alle dunklen Stücke; entfernt wird, was im Randband liegt und entweder
  // den Rand berührt oder eine lange, dünne Linie entlang des Randes ist
  // (Buchschnitt, Kante der Nachbarseite mit einem Spalt Papier davor).
  for (let start = 0; start < gw * gh; start++) {
    if (marke[start] !== -1 || !dunkel(start)) continue;
    const stapel = [start], glied: number[] = [];
    marke[start] = teil;
    let x0 = gw, x1 = -1, y0 = gh, y1 = -1;
    while (stapel.length) {
      const k = stapel.pop()!;
      glied.push(k);
      const x = k % gw, y = (k - x) / gw;
      if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
      for (const n of [x > 0 ? k - 1 : -1, x < gw - 1 ? k + 1 : -1, y > 0 ? k - gw : -1, y < gh - 1 ? k + gw : -1]) {
        if (n >= 0 && marke[n] === -1 && dunkel(n)) { marke[n] = teil; stapel.push(n); }
      }
    }
    teil++;
    const links = x1 < tief, rechts = x0 >= gw - tief, oben = y1 < tief, unten = y0 >= gh - tief;
    // Nach dem Geradedrehen liegt zwischen Schnitt und Bildrand oft ein
    // schmaler weisser Keil: „berührt“ heisst darum bis auf wenige Zellen.
    const beruehrt = (links && x0 <= saum) || (rechts && x1 >= gw - 1 - saum) || (oben && y0 <= saum) || (unten && y1 >= gh - 1 - saum);
    const senkrecht = (links || rechts) && y1 - y0 + 1 >= gh * 0.15 && x1 - x0 + 1 <= Math.max(2, tief / 2);
    const waagrecht = (oben || unten) && x1 - x0 + 1 >= gw * 0.15 && y1 - y0 + 1 <= Math.max(2, tief / 2);
    // Eine Linie ganz in einer Abbildung, die den Rand nicht berührt, ist
    // deren Rahmen oder Zeichnung, nicht der Schnitt.
    if (!beruehrt && (senkrecht || waagrecht) && inBild(x0, x1, y0, y1)) continue;
    if (beruehrt || senkrecht || waagrecht) {
      weg.push(...glied);
      if (senkrecht || waagrecht) for (const k of glied) linie[k] = 1;
      if (links || rechts) entfernt.push({ seite: links ? 0 : 1, a: x0, b: x1 });
      if (oben || unten) entfernt.push({ seite: oben ? 2 : 3, a: y0, b: y1 });
      continue;
    }
    if (links || rechts) uebrig.push({ seite: links ? 0 : 1, a: x0, b: x1, von: y0, bis: y1, glied, allein: frei(x0, x1, y0, y1, links ? 1 : rechts ? -1 : 0, 0) });
    if (oben || unten) uebrig.push({ seite: oben ? 2 : 3, a: y0, b: y1, von: x0, bis: x1, glied, allein: frei(x0, x1, y0, y1, 0, oben ? 1 : -1) });
    // Ein Rahmen rund um die Seite (die Unterlage, wenn das Viereck etwas
    // grösser ist als das Blatt – der Normalfall) hängt über die Ecken
    // zusammen und liegt deshalb in keinem einzelnen Randband. Er wird
    // Stelle für Stelle geprüft: Was vom Bildrand her dunkel ist und
    // innerhalb des Bandes endet, ist Rand und fällt weg; was tiefer
    // hineinreicht (eine Abbildung bis an den Rand), bleibt.
    if (x0 > 0 && x1 < gw - 1 && y0 > 0 && y1 < gh - 1) continue;
    const nr = teil - 1;
    rahmen.add(nr);
    // Vom Rand nach innen: das Stück, das im Band endet, oder `null`, wenn
    // es tiefer hineinreicht.
    const lauf = (start: number, schritt: number): number[] | null => {
      const stueck: number[] = [];
      let i = 0, k = start;
      for (; i < saum && marke[k] !== nr; i++) k += schritt;
      for (; i < tief; i++, k += schritt) {
        if (marke[k] !== nr) return stueck;
        stueck.push(k);
      }
      return null;
    };
    // Eine Abbildung bis an den Rand hat helle Stellen, an denen das Dunkle
    // schon im Band endet; sonst blieben dort weisse Zacken. Eine solche
    // Zeile gehört zum Bild, wenn nahebei eine Zeile tief ins Bild reicht und
    // sie auf beiden Seiten von Bild oder Papier begrenzt ist – nicht von
    // weiterem Rand, der dort nur an das Bild stösst.
    const kante = (anzahl: number, start: (i: number) => number, schritt: number) => {
      // In den Ecken läuft der Rahmen quer zum Rand weiter und sähe aus wie
      // Bild, das tief hineinreicht; dort zählt keine Zeile als Nachbar.
      const stuecke = Array.from({ length: anzahl }, (_, i) => (i < tief || i >= anzahl - tief ? undefined : lauf(start(i), schritt)));
      const naehe = Math.max(2, Math.round(anzahl * 0.15));
      const naechste = (von: number, schritt: number, passt: (st: number[] | null | undefined) => boolean) => {
        for (let j = von + schritt, n = 1; n <= naehe && j >= 0 && j < anzahl; j += schritt, n++) if (passt(stuecke[j])) return true;
        return false;
      };
      const reichtHinein = (st: number[] | null | undefined) => st === null;
      const grenze = (st: number[] | null | undefined) => st === null || st?.length === 0;
      stuecke.forEach((stueck, i) => {
        if (!stueck?.length) return;
        const imBild = (naechste(i, -1, reichtHinein) || naechste(i, 1, reichtHinein)) && naechste(i, -1, grenze) && naechste(i, 1, grenze);
        if (!imBild) weg.push(...stueck);
      });
    };
    // Die Ecken des Rahmens gehören zu zwei Bändern zugleich.
    for (const k of glied) {
      const x = k % gw, y = (k - x) / gw;
      if ((x < tief || x >= gw - tief) && (y < tief || y >= gh - tief)) weg.push(k);
    }
    kante(gw, (x) => x, gw);
    kante(gw, (x) => (gh - 1) * gw + x, -gw);
    kante(gh, (y) => y * gw, 1);
    kante(gh, (y) => y * gw + gw - 1, -1);
  }
  // Was vom Rahmen im Randband stehen blieb, wird dort für sich betrachtet:
  // Hinter einem Streifen Papier hängen Striche des Schnitts sonst über den
  // Rahmen mit dem Rest zusammen.
  if (rahmen.size) {
    const istWeg = new Uint8Array(gw * gh);
    for (const k of weg) istWeg[k] = 1;
    const imBand = [(x: number) => x < tief, (x: number) => x >= gw - tief, (_x: number, y: number) => y < tief, (_x: number, y: number) => y >= gh - tief];
    for (let seite = 0; seite < 4; seite++) {
      const gesehen = new Uint8Array(gw * gh);
      const drin = (k: number) => !gesehen[k] && !istWeg[k] && rahmen.has(marke[k]) && imBand[seite](k % gw, (k / gw) | 0);
      for (let start = 0; start < gw * gh; start++) {
        if (!drin(start)) continue;
        const stapel = [start], glied: number[] = [];
        gesehen[start] = 1;
        let x0 = gw, x1 = -1, y0 = gh, y1 = -1;
        while (stapel.length) {
          const k = stapel.pop()!;
          glied.push(k);
          const x = k % gw, y = (k - x) / gw;
          if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
          for (const n of [x > 0 ? k - 1 : -1, x < gw - 1 ? k + 1 : -1, y > 0 ? k - gw : -1, y < gh - 1 ? k + gw : -1]) {
            if (n >= 0 && drin(n)) { gesehen[n] = 1; stapel.push(n); }
          }
        }
        // Am inneren Rand des Bandes abgeschnitten: Dort geht es weiter
        // (Abbildung bis an den Rand), das bleibt.
        const abgeschnitten = seite === 0 ? x1 === tief - 1 : seite === 1 ? x0 === gw - tief : seite === 2 ? y1 === tief - 1 : y0 === gh - tief;
        if (abgeschnitten) continue;
        const allein = seite < 2 ? frei(x0, x1, y0, y1, seite === 0 ? 1 : -1, 0) : frei(x0, x1, y0, y1, 0, seite === 2 ? 1 : -1);
        if (seite < 2) uebrig.push({ seite, a: x0, b: x1, von: y0, bis: y1, glied, allein });
        else uebrig.push({ seite, a: y0, b: y1, von: x0, bis: x1, glied, allein });
      }
    }
  }
  // Die Kanten der übrigen Blätter am Schnitt zerfallen in kurze Striche,
  // kaum grösser als ein Buchstabe. Sie liegen aber genau in der Flucht des
  // Schnitts, der schon weg ist; Schrift steht weiter innen.
  // Auch ohne entfernten Schnitt: Viele freistehende Striche übereinander,
  // zusammen über ein Fünftel der Seite lang, sind die Kante des Buchblocks.
  for (const u of uebrig) {
    // Dicht neben einem Nachbarn steht nur ein Buchstabe, auch wenn die Seite
    // knapp am Falz beschnitten ist.
    if (!u.allein) continue;
    if (entfernt.some((e) => e.seite === u.seite && u.a <= e.b && u.b >= e.a)) { weg.push(...u.glied); continue; }
    const reihe = uebrig.filter((v) => v.allein && v.seite === u.seite && v.a <= u.b && v.b >= u.a);
    const laenge = u.seite < 2 ? gh : gw;
    const bedeckt = new Uint8Array(laenge);
    for (const v of reihe) bedeckt.fill(1, v.von, v.bis + 1);
    if (bedeckt.reduce((a, b) => a + b, 0) >= laenge * 0.2) weg.push(...u.glied);
  }
  if (!weg.length) return 0;
  // Übermalen, eine Zelle breiter (der helle Saum am Streifen).
  const malen = new Uint8Array(gw * gh);
  for (const k of weg) {
    const x = k % gw, y = (k - x) / gw;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      const xx = x + dx, yy = y + dy;
      if (xx >= 0 && yy >= 0 && xx < gw && yy < gh) malen[yy * gw + xx] = linie[k] ? 2 : Math.max(malen[yy * gw + xx], 1);
    }
  }
  let zahl = 0;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const m = malen[Math.floor(y / zelle) * gw + Math.floor(x / zelle)];
    if (!m) continue;
    if (m === 1 && bilder.some((r) => x >= r.x0 && x <= r.x1 && y >= r.y0 && y <= r.y1)) continue;
    const i = (y * w + x) * 4;
    d[i] = papier[0]; d[i + 1] = papier[1]; d[i + 2] = papier[2];
    zahl++;
  }
  return zahl / (w * h);
}

/** Eine Abbildung unter diesem Anteil der kürzeren Seite kann ein Stück Buchschnitt sein und wächst nicht. */
const ANSATZ_BREITE = 0.12;
/** Ab so viel Papier (Anteil einer Linie entlang der Bildkante) ist die Abbildung zu Ende. */
const ANSATZ_PAPIER = 0.75;
/** So stark wechselt die Helligkeit entlang der Bildkante mindestens; Buchschnitt und Schatten laufen glatt daran entlang. */
const ANSATZ_WECHSEL = 2.5;

/**
 * Führt die Rechtecke der Abbildungen bis an die gedruckte Bildkante. Sie
 * liegen auf einem groben Raster und lassen blasse Bildteile aus; bei einem
 * Bild bis an den Seitenrand nähmen die Schritte, die den Rand säubern,
 * diesen Rest sonst als Schatten weg.
 *
 * @param bild Die aufbereitete Seite mit weissem Papier.
 */
export function abbildungenBisKante(bild: Pixel, rechtecke: Rechteck[]): Rechteck[] {
  const { breite: w, hoehe: h, daten: d } = bild;
  const zelle = Math.max(1, Math.round(Math.max(w, h) / 500));
  // Eine Linie aus Zellen, die bei (x, y) beginnt und in Richtung (dx, dy) läuft.
  const istBild = (x: number, y: number, dx: number, dy: number, anzahl: number) => {
    let papier = 0, wechsel = 0, vorher = -1;
    for (let i = 0; i < anzahl; i++) {
      let min = 255, summe = 0;
      for (let yy = y + i * dy; yy < y + i * dy + zelle; yy++) for (let xx = x + i * dx; xx < x + i * dx + zelle; xx++) {
        const k = (yy * w + xx) * 4;
        const l = (d[k] * 77 + d[k + 1] * 150 + d[k + 2] * 29) >> 8;
        summe += l;
        if (l < min) min = l;
      }
      if (min >= 240) papier++;
      const mittel = summe / (zelle * zelle);
      if (vorher >= 0) wechsel += Math.abs(mittel - vorher);
      vorher = mittel;
    }
    return papier < anzahl * ANSATZ_PAPIER && wechsel >= (anzahl - 1) * ANSATZ_WECHSEL;
  };
  return rechtecke.map((r) => {
    if (Math.min(r.x1 - r.x0, r.y1 - r.y0) + 1 <= ANSATZ_BREITE * Math.min(w, h)) return r;
    const hoch = Math.floor((r.y1 - r.y0 + 1) / zelle), quer = Math.floor((r.x1 - r.x0 + 1) / zelle);
    let { x0, y0, x1, y1 } = r;
    while (x0 >= zelle && istBild(x0 - zelle, r.y0, 0, zelle, hoch)) x0 -= zelle;
    while (x1 + zelle < w && istBild(x1 + 1, r.y0, 0, zelle, hoch)) x1 += zelle;
    while (y0 >= zelle && istBild(r.x0, y0 - zelle, zelle, 0, quer)) y0 -= zelle;
    while (y1 + zelle < h && istBild(r.x0, y1 + 1, zelle, 0, quer)) y1 += zelle;
    // Was bis auf eine Zelle an den Seitenrand reicht, reicht ganz heran.
    return {
      x0: x0 < zelle ? 0 : x0, y0: y0 < zelle ? 0 : y0,
      x1: x1 + zelle >= w ? w - 1 : x1, y1: y1 + zelle >= h ? h - 1 : y1,
    };
  });
}

/** So tief wird am Rand nach Schatten gesucht (Anteil der kürzeren Seite). */
const SCHATTEN_TIEFE = 0.12;
/** So breit ist ein Schattenstreifen mindestens; darunter ist es eine gedruckte Linie. */
const SCHATTEN_BREITE = 0.007;
/** Ein Streifen läuft auf dieser Länge (Anteil der Seitenlänge) fast ohne Lücke; Schrift hat Lücken zwischen den Zeilen. */
const STREIFEN_FENSTER = 0.06;
const STREIFEN_DICHT = 0.9;
/** Schwarzes, das senkrecht länger ist (Anteil der Seitenhöhe), ist kein Buchstabe, sondern der dunkle Kern einer Falte. */
const BUCHSTABE_HOCH = 0.025;
/** Eine graue Linie ohne Schwarz ist ab dieser Länge (Anteil der Seitenhöhe) die Kante eines Blattes. */
const KANTE_LANG = 0.4;
/** So dick (Anteil der kürzeren Seite) ist eine gezeichnete Linie oder der Balken eines Buchstabens höchstens. */
const LINIE_DICK = 0.012;
/** So tief (Anteil der kürzeren Seite) darf ein Fleck reichen, in dem gar nichts Schwarzes ist. */
const FLECK_TIEFE = 0.2;
/** Neben einem Strich ohne Druck in so vielen Zeilen (Zellen) und so weit (Vielfache von SCHATTEN_BREITE) steht kein Wort. */
const ALLEIN_ZEILEN = 8;
const ALLEIN_WEIT = 8;
/** So nah am Bildrand (in Zellen) gilt etwas als am Rand: Nach dem Glätten bleibt dort oft ein weisser Keil. */
const RAND_SPALT = 4;
/** Auf einer Bildseite geht ein Streifen nur ab dieser Länge (Anteil der Seitenhöhe) weg: Einzelne weisse Kästen im Schatten fallen mehr auf als er. */
const BILDSEITE_LANG = 0.2;

/**
 * Graue Schatten am Rand einer Textseite weissen: die Falte am Bund mit dem
 * Streifen der Nachbarseite und Reste neben einem Finger. `randSaeubern`
 * sieht nur fast Schwarzes; ein Schatten läuft weich aus. Entfernt wird
 *   - ein Streifen, der links oder rechts ohne Lücke entlangläuft, auch wenn
 *     zwischen ihm und dem Bildrand noch Papier liegt (oben und unten sähe
 *     eine Textzeile genauso aus);
 *   - eine lange graue Linie dort: die Kante der Nachbarseite;
 *   - ein weicher Fleck ohne schwarze Striche, der den Bildrand berührt und
 *     nicht weit hineinreicht.
 * Reicht das Graue über das Randband hinaus, ist es eine Abbildung. Dünnes
 * Schwarz ohne grauen Hof ist gedruckt und bleibt: Zeichnungen mit schrägen
 * Linien liegen sonst wie ein Streifen am Rand.
 *
 * @param bild   Die aufbereitete Seite mit weissem Papier.
 * @param schutz Rechtecke der Abbildungen in Bildpunkten.
 * @param bildseite Der Rand einer Abbildung sieht aus wie ein Streifen, und
 *   `schutz` trifft sie nicht genau: Es gehen nur Streifen weg, die am
 *   Bildrand liegen und an leeres Papier grenzen.
 */
export function randSchattenWeissen(bild: Pixel, schutz: Rechteck[] = [], bildseite = false): void {
  const { breite: w, hoehe: h, daten: d } = bild;
  const zelle = Math.max(1, Math.round(Math.max(w, h) / 500));
  const gw = Math.ceil(w / zelle), gh = Math.ceil(h / zelle);
  const grau = new Uint8Array(gw * gh), schwarz = new Uint8Array(gw * gh);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = (y * w + x) * 4, k = ((y / zelle) | 0) * gw + ((x / zelle) | 0);
    const l = (d[i] * 77 + d[i + 1] * 150 + d[i + 2] * 29) >> 8;
    if (l < 240) grau[k] = 1;
    if (l < 80) schwarz[k] = 1;
  }
  const kurz = Math.min(gw, gh);
  const tief = Math.round(kurz * SCHATTEN_TIEFE), breit = Math.max(3, Math.round(kurz * SCHATTEN_BREITE));
  for (const r of schutz) {
    if (Math.min(r.x1 - r.x0, r.y1 - r.y0) + 1 <= 1.5 * tief * zelle) continue;
    for (let y = Math.max(0, (r.y0 / zelle) | 0); y <= Math.min(gh - 1, (r.y1 / zelle) | 0); y++) grau.fill(0, y * gw + Math.max(0, (r.x0 / zelle) | 0), y * gw + Math.min(gw, ((r.x1 / zelle) | 0) + 1));
  }
  const strich = schwarz.slice();
  for (let x = 0; x < gw; x++) for (let y = 0; y < gh; y++) {
    const oben = y;
    while (y < gh && schwarz[y * gw + x]) y++;
    if (y - oben > gh * BUCHSTABE_HOCH) for (let yy = oben; yy < y; yy++) strich[yy * gw + x] = 0;
  }
  const weg = new Uint8Array(gw * gh);
  const linieDick = Math.max(3, Math.round(kurz * LINIE_DICK));
  // Neben Druck wird das Papier sofort weiss, ein Schatten läuft aus.
  const amSchwarz = (k: number) => {
    const x = k % gw, y = (k / gw) | 0;
    for (let yy = Math.max(0, y - 1); yy <= Math.min(gh - 1, y + 1); yy++) for (let xx = Math.max(0, x - 1); xx <= Math.min(gw - 1, x + 1); xx++) {
      if (schwarz[yy * gw + xx]) return true;
    }
    return false;
  };

  const streifen = (zelleAn: (i: number, tiefe: number) => number) => {
    const von = new Int32Array(gh).fill(-1), bis = new Int32Array(gh), schrift = new Int32Array(gh);
    const istDruck = (i: number, a: number, b: number) => {
      let lauf = 0, laengster = 0;
      for (let t = a; t < b; t++) {
        const k = zelleAn(i, t);
        if (grau[k] && !amSchwarz(k)) return false;
        lauf = schwarz[k] ? lauf + 1 : 0;
        laengster = Math.max(laengster, lauf);
      }
      return laengster > 0 && laengster <= linieDick;
    };
    for (let i = 0; i < gh; i++) {
      let t = 0;
      while (t < tief && !grau[zelleAn(i, t)]) t++;
      if (t === tief) continue;
      von[i] = t;
      schrift[i] = tief;
      while (t < tief && (grau[zelleAn(i, t)] || (t + 1 < tief && grau[zelleAn(i, t + 1)]))) {
        if (strich[zelleAn(i, t)] && schrift[i] === tief) schrift[i] = t;
        t++;
      }
      bis[i] = t;
      if (istDruck(i, von[i], t)) von[i] = -1;
    }
    const kante = new Uint8Array(gh);
    for (let i = 0; i < gh; i++) {
      const start = i;
      while (i < gh && von[i] >= 0 && schrift[i] === tief && bis[i] < tief && (i === start || Math.abs(von[i] - von[i - 1]) <= 2)) i++;
      if (i - start >= gh * KANTE_LANG) kante.fill(1, start, i);
    }
    const papierDahinter = (j: number) => {
      for (let t = bis[j]; t < bis[j] + 2 * breit; t++) if (grau[zelleAn(j, t)]) return false;
      return true;
    };
    // Schwarzes im Streifen ohne jeden Druck daneben ist die Kante eines
    // Blattes; neben einem Buchstaben steht das Wort, zu dem er gehört.
    const stehtAllein = (i: number) => {
      for (let j = Math.max(0, i - ALLEIN_ZEILEN); j <= Math.min(gh - 1, i + ALLEIN_ZEILEN); j++) {
        for (let t = bis[i]; t < bis[i] + ALLEIN_WEIT * breit; t++) if (schwarz[zelleAn(j, t)]) return false;
      }
      return true;
    };
    const halb = Math.max(3, Math.round((gh * STREIFEN_FENSTER) / 2));
    const falte: number[] = [];
    for (let i = 0; i < gh; i++) for (let t = Math.max(0, von[i]); t < bis[i]; t++) if (schwarz[zelleAn(i, t)] && !strich[zelleAn(i, t)]) { falte.push(i); break; }
    const weissBis = new Int32Array(gh).fill(-1);
    const falteNahe = (i: number) => falte.some((j) => Math.abs(j - i) <= 4 * halb);
    for (let i = 0; i < gh; i++) {
      if (von[i] < 0) continue;
      const nachbarn: number[] = [];
      let n = 0;
      for (let j = Math.max(0, i - halb); j <= Math.min(gh - 1, i + halb); j++, n++) if (von[j] >= 0) nachbarn.push(j);
      if (nachbarn.length < n * STREIFEN_DICHT) continue;
      if (bildseite && nachbarn.filter((j) => von[j] <= RAND_SPALT && papierDahinter(j)).length < nachbarn.length * STREIFEN_DICHT) continue;
      // Eng gesetzte Zeilen sehen aus wie ein Streifen, und ein Schatten kann
      // bis an die Schrift reichen: Vor schwarzen Strichen ist Schluss. Nur wo
      // fast jede Zeile schwarz ist oder eine Falte hinter sich leeres Papier
      // hat, gehört das Schwarze zum Streifen selbst.
      const mitStrich = nachbarn.filter((j) => schrift[j] < tief);
      const schwarzerStreifen = mitStrich.length >= nachbarn.length * STREIFEN_DICHT
        || (falteNahe(i) && mitStrich.filter(papierDahinter).length >= mitStrich.length * STREIFEN_DICHT);
      const schluss = (j: number) => (schwarzerStreifen ? bis[j] : Math.max(von[j], Math.min(bis[j], schrift[j] - 1)));
      const enden = nachbarn.map(schluss).sort((x, y) => x - y);
      const dicken = nachbarn.map((j) => schluss(j) - von[j]).sort((x, y) => x - y);
      const ende = enden[enden.length >> 1];
      // Eine Textzeile, die bis an den Schatten reicht, bleibt: Ihre
      // Nachbarn zeigen, wo er endet.
      if (ende >= tief || (dicken[dicken.length >> 1] < breit && !kante[i])) continue;
      weissBis[i] = bis[i] <= ende + breit && stehtAllein(i) ? bis[i] : Math.min(schluss(i), ende + 1);
    }
    for (let i = 0; i < gh; i++) {
      const start = i;
      while (i < gh && weissBis[i] >= 0) i++;
      if (bildseite && i - start < gh * BILDSEITE_LANG) continue;
      for (let j = start; j < i; j++) for (let t = von[j]; t < weissBis[j]; t++) weg[zelleAn(j, t)] = 1;
    }
  };
  streifen((i, t) => i * gw + t);
  streifen((i, t) => i * gw + gw - 1 - t);

  const gesehen = new Uint8Array(gw * gh);
  const fleck = (start: number) => {
    if (!grau[start] || gesehen[start]) return;
    const glied = zusammenhang(grau, gesehen, gw, gh, start, 1);
    const xs = glied.map((k) => k % gw), ys = glied.map((k) => (k / gw) | 0);
    const striche = glied.reduce((n, k) => n + strich[k], 0);
    const bisTief = glied.some((k) => schwarz[k]) ? tief : Math.round(kurz * FLECK_TIEFE);
    const inBand = xs.every((x) => x < bisTief) || xs.every((x) => x >= gw - bisTief) || ys.every((y) => y < bisTief) || ys.every((y) => y >= gh - bisTief);
    if (inBand && striche <= glied.length * 0.05) for (const k of glied) weg[k] = 1;
  };
  for (let t = 0; t < RAND_SPALT; t++) {
    for (let x = 0; x < gw; x++) { fleck(t * gw + x); fleck((gh - 1 - t) * gw + x); }
    for (let y = 0; y < gh; y++) { fleck(y * gw + t); fleck(y * gw + gw - 1 - t); }
  }

  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    if (!weg[((y / zelle) | 0) * gw + ((x / zelle) | 0)]) continue;
    const i = (y * w + x) * 4;
    d[i] = d[i + 1] = d[i + 2] = 255;
  }
}

/**
 * Schwarze Streifen am Rand einer Bildseite abschneiden: Unter einem Einband
 * liegt der Schatten des Buches oder die Unterlage als schwarzer Balken.
 * `randSaeubern` kann ihn dort nicht übermalen – auf einem dunklen Einband
 * hängt er mit dem Bild zusammen, und „Papierfarbe“ gibt es keine. Also
 * wird abgeschnitten: Zeilen und Spalten vom Rand her, solange sie weit
 * überwiegend schwarz sind (80 % der Punkte unter 32), höchstens 8 % je Seite.
 */
export function schwarzenRandAbschneiden(bild: Pixel): Pixel {
  const { breite: w, hoehe: h, daten: d } = bild;
  const schwarz = (x: number, y: number) => {
    const i = (y * w + x) * 4;
    return (d[i] * 77 + d[i + 1] * 150 + d[i + 2] * 29) >> 8 < 32;
  };
  const zeileSchwarz = (y: number) => { let n = 0; for (let x = 0; x < w; x += 4) if (schwarz(x, y)) n++; return n >= (w / 4) * 0.8; };
  const spalteSchwarz = (x: number) => { let n = 0; for (let y = 0; y < h; y += 4) if (schwarz(x, y)) n++; return n >= (h / 4) * 0.8; };
  const hoechstY = Math.floor(h * 0.08), hoechstX = Math.floor(w * 0.08);
  let oben = 0, unten = 0, links = 0, rechts = 0;
  while (oben < hoechstY && zeileSchwarz(oben)) oben++;
  while (unten < hoechstY && zeileSchwarz(h - 1 - unten)) unten++;
  while (links < hoechstX && spalteSchwarz(links)) links++;
  while (rechts < hoechstX && spalteSchwarz(w - 1 - rechts)) rechts++;
  if (!oben && !unten && !links && !rechts) return bild;
  const nw = w - links - rechts, nh = h - oben - unten;
  const aus = new Uint8ClampedArray(nw * nh * 4);
  for (let y = 0; y < nh; y++) aus.set(d.subarray(((y + oben) * w + links) * 4, ((y + oben) * w + links + nw) * 4), y * nw * 4);
  return { breite: nw, hoehe: nh, daten: aus };
}

/** Um 90° im Uhrzeigersinn drehen. */
export function vierteldrehen(bild: Pixel): Pixel {
  const { breite: w, hoehe: h, daten: d } = bild;
  const aus = new Uint8ClampedArray(d.length);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = (y * w + x) * 4, o = (x * h + (h - 1 - y)) * 4;
    aus[o] = d[i]; aus[o + 1] = d[i + 1]; aus[o + 2] = d[i + 2]; aus[o + 3] = d[i + 3];
  }
  return { breite: h, hoehe: w, daten: aus };
}

/** Eine Kopie der Seite, auf der die Abbildungen weiss sind. */
function ohneAbbildungen(bild: Pixel, maske: Aufbereitet["maske"]): Pixel {
  const { breite: w, hoehe: h } = bild;
  const daten = new Uint8ClampedArray(bild.daten);
  const { bild: m, gw, feld } = maske;
  for (let y = 0; y < h; y++) {
    const zeile = ((y / feld) | 0) * gw;
    for (let x = 0; x < w; x++) {
      if (m[zeile + ((x / feld) | 0)] < 0.5) continue;
      const i = (y * w + x) * 4;
      daten[i] = daten[i + 1] = daten[i + 2] = 255;
    }
  }
  return { breite: w, hoehe: h, daten };
}

/** Ein Rechteck aus Feldern in Bildpunkten. */
function inPunkten(r: Rechteck, feld: number): Rechteck {
  return { x0: r.x0 * feld, y0: r.y0 * feld, x1: (r.x1 + 1) * feld - 1, y1: (r.y1 + 1) * feld - 1 };
}

/**
 * Abbildungen einer grauen Textseite mit ihren Grautönen einsetzen. Die
 * Textseite wird auf Schwarz und Weiss getrimmt; ein Foto oder ein Stich
 * würde dabei hart. In den Rechtecken der Abbildungen gilt darum das
 * Ergebnis der schonenden Aufbereitung für Bildseiten, in Grau.
 *
 * @param ziel    Die aufbereitete Textseite, gleich gross wie `foto`.
 * @param foto    Das Foto der Seite vor dem Aufbereiten.
 * @param rechtecke Rechtecke der Abbildungen in Bildpunkten.
 * @returns Die Rechtecke, so weit die Abbildungen tatsächlich reichen.
 */
function abbildungenEinsetzen(ziel: Pixel, foto: Pixel, rechtecke: Rechteck[]): Rechteck[] {
  const kurz = Math.min(ziel.breite, ziel.hoehe);
  // Schmale Streifen (Schatten am Bund, Schnitt) sind keine Abbildung.
  const bilder = rechtecke.filter((r) => Math.min(r.x1 - r.x0, r.y1 - r.y0) + 1 > 0.12 * kurz);
  if (!bilder.length) return rechtecke;
  const schonend = { breite: foto.breite, hoehe: foto.hoehe, daten: new Uint8ClampedArray(foto.daten) };
  aufbereiten(schonend, { farbig: true });
  const { breite: w, hoehe: h } = ziel;
  const grau = (i: number) => (schonend.daten[i] * 77 + schonend.daten[i + 1] * 150 + schonend.daten[i + 2] * 29) >> 8;
  // Ist die Zeile (oder Spalte) neben dem Rechteck noch Bild? Papier ist
  // nach dem schonenden Aufbereiten weiss, eine Textzeile grösstenteils
  // auch; im Bild ist selbst heller Himmel noch getönt. Bis dahin wird
  // erweitert, sonst bliebe ein Ausläufer des Bildes neben einem grauen
  // Kasten schwarzweiss.
  const bildDrin = (ax: number, ay: number, bx: number, by: number) => {
    let getoent = 0, linie = 0, n = 0;
    if (bx < ax || by < ay) return false;
    for (let y = ay; y <= by; y++) for (let x = ax; x <= bx; x++, n++) {
      const i = (y * w + x) * 4;
      if (grau(i) < 235) getoent++;
      if (ziel.daten[i] < 200) linie++;
    }
    // Ein grauer Saum ohne jede Linie (Schatten unter dem Bild) ist kein Bild mehr.
    return getoent > n * 0.5 && linie > n * 0.01;
  };
  const gesetzt = rechtecke.filter((r) => !bilder.includes(r));
  for (const r of bilder) {
    let y0 = Math.max(0, r.y0), y1 = Math.min(h - 1, r.y1), x0 = Math.max(0, r.x0), x1 = Math.min(w - 1, r.x1);
    // Eine Strichzeichnung ist fast nur Papier und Linie: Sie bleibt
    // schwarzweiss, sonst stünde sie in einem grauen Kasten.
    let hell = 0, n = 0;
    for (let y = y0; y <= y1; y += 4) for (let x = x0; x <= x1; x += 4, n++) if (grau((y * w + x) * 4) >= 192) hell++;
    if (hell >= n * 0.45) { gesetzt.push(r); continue; }
    const weitX = x1 - x0, weitY = y1 - y0;
    // Nicht in das Randband hinein: Dort liegen Schnitt und Schatten, die
    // `randSaeubern` als Rand erkennen soll.
    const rand = Math.round(0.06 * kurz);
    const innen = (a: number, b: number, n: number) => [Math.max(a, rand), Math.min(b, n - 1 - rand)];
    const [ix0, ix1] = innen(x0, x1, w);
    for (let i = 0; i < weitY && y0 > rand && bildDrin(ix0, y0 - 1, ix1, y0 - 1); i++) y0--;
    for (let i = 0; i < weitY && y1 < h - 1 - rand && bildDrin(ix0, y1 + 1, ix1, y1 + 1); i++) y1++;
    const [iy0, iy1] = innen(y0, y1, h);
    for (let i = 0; i < weitX && x0 > rand && bildDrin(x0 - 1, iy0, x0 - 1, iy1); i++) x0--;
    for (let i = 0; i < weitX && x1 < w - 1 - rand && bildDrin(x1 + 1, iy0, x1 + 1, iy1); i++) x1++;
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      const i = (y * w + x) * 4;
      ziel.daten[i] = ziel.daten[i + 1] = ziel.daten[i + 2] = grau(i);
    }
    gesetzt.push({ x0, y0, x1, y1 });
  }
  return gesetzt;
}

/** Unter diesem Anteil Tinte ist die Seite leer – oder so verwackelt, dass die Schrift grau verschwimmt. */
export const LEER_TINTE = 0.004;
/** Ab dieser Zeilenstärke ist es eine Textseite (Karten < 1, Text > 4). */
export const TEXTSEITE_ZEILEN = 2;
/** So scharf ist das Profil nur an einer einzelnen Linie, nie an Schrift. */
const KEINE_ZEILEN = 100;

/** So viel der gedrehten Seite steht mindestens in Zeilen, damit sie gedreht bleibt … */
const QUER_ZEILEN = 0.7;
/** … und so viel mehr als auf der ungedrehten. */
const QUER_VORSPRUNG = 0.1;

/**
 * Laufen die Zeilen wirklich senkrecht? Das Profil der ganzen Seite (`textLage`)
 * schlägt auch bei senkrechten Linien aus: Türme und Gerüste einer
 * Zeichnung, die Spalten einer aufrechten Tabelle. Textzeilen kehren in
 * gleichem Abstand wieder, solche Linien nicht.
 *
 * Gemessen: quer gedruckter Text gedreht 0,76–1, ungedreht 0,05–0,73;
 * Zeichnungen und Tabellen gedreht 0,03–0,63, meist weniger als ungedreht.
 */
function stehtQuer(probe: Pixel, gedreht: Pixel): boolean {
  const { anteil, felder } = zeilenAnteil(gedreht);
  return felder >= FELDER_MIN && anteil >= QUER_ZEILEN && anteil > zeilenAnteil(probe).anteil + QUER_VORSPRUNG;
}

/**
 * Alles zusammen: Lage prüfen (quer → drehen, schräg → gerade), Beleuchtung
 * ausgleichen, Befund erheben. Gibt das fertige Bild zurück.
 */
export function seiteAufbereiten(eingang: Pixel, o: AufbereitenOptionen): { bild: Pixel; befund: Befund } {
  let bild = eingang;
  // Lage auf einer aufbereiteten Kopie messen (auf dem Foto stört der Schatten).
  const probe = { breite: bild.breite, hoehe: bild.hoehe, daten: new Uint8ClampedArray(bild.daten) };
  const farbe = farbAnteil(eingang);
  const { dunkel, buntAnteil, bildAnteil, maske } = aufbereiten(probe, { farbig: false });
  let abbildungen = maske.abbildungen.map((r) => inPunkten(r, maske.feld));
  const matteFarbe = farbe <= FARB_GRENZE && farbigeAbbildung(eingang, abbildungen);
  let lage = dunkel ? { tinte: 0, schraeg: 0, quer: false, zeilen: 0 } : textLage(probe);
  // Linien in Abbildungen (Siegelreihen, Mauern, Säbel) täuschen Zeilen vor:
  // Schräglage und Richtung nur am Text messen. Tinte und Zeilen gelten für
  // die ganze Seite, sie entscheiden über leer und Bildseite.
  const schrift = !dunkel && bildAnteil > 0.02 ? ohneAbbildungen(probe, maske) : probe;
  if (schrift !== probe) {
    const nurText = textLage(schrift);
    // Neben einem Vollbild bleibt oft nur ein Rest unter 1 % Tinte, dessen
    // Profil zufällig scharf wirkt; eine Bildunterschrift liegt darüber. Ohne
    // deutliche Zeilen im Text gilt die Schräglage der ganzen Seite, aber
    // keine Vierteldrehung: Die käme dann nur von Kanten im Bild.
    const verlaesslich = nurText.zeilen >= 2 && nurText.tinte >= 0.01;
    lage = verlaesslich ? { ...lage, schraeg: nurText.schraeg, quer: nurText.quer } : { ...lage, quer: false };
  }
  const gedreht = lage.quer && !o.nichtVierteln ? vierteldrehen(probe) : null;
  // Säulen und Fenster einer Abbildung kehren wieder wie Zeilen: Es zählt nur die Schrift.
  const querText = gedreht !== null && stehtQuer(schrift, schrift === probe ? gedreht : vierteldrehen(schrift));
  // Die Schräglage ist dann an den senkrechten Linien gemessen und gilt nicht.
  if (lage.quer && !querText) lage = { ...lage, quer: false, schraeg: 0 };
  // Ein Bild ohne weissen Rand hat keine Zeilen, die seine Lage verraten.
  if (o.farbigesBlatt) lage = { ...lage, quer: false, schraeg: 0 };
  // Auf einer leeren Seite misst `textLage` nur den Schatten am Rand.
  if (lage.tinte < LEER_TINTE && (lage.zeilen < TEXTSEITE_ZEILEN || lage.zeilen > KEINE_ZEILEN)) lage = { ...lage, schraeg: 0 };
  let fertig = probe;
  if (gedreht && querText && !o.farbigesBlatt) {
    bild = vierteldrehen(bild);
    fertig = gedreht;
    lage = { ...textLage(fertig), quer: true };
    // Die Rechtecke der Abbildungen gehören zur ungedrehten Seite.
    abbildungen = [];
  }
  // Bildseite: dunkel (Einband), kaum Zeilen bei viel Tinte (Karte), oder
  // zu einem guten Teil Abbildung (Tafel, Foto). Für sie gelten die
  // Warnungen zur Texterkennung nicht.
  //
  // `zeilen` misst über die ganze Seite und versagt bei Wölbung und
  // ungleichen Spalten; im Zweifel entscheiden die Zeilen der einzelnen Felder.
  const unklar = !dunkel && (lage.zeilen < 2 || lage.tinte < LEER_TINTE || bildAnteil > 0.15);
  const inhalt = unklar ? textOderBild(fertig) : null;
  const bildseite = dunkel || !!o.farbigesBlatt || buntAnteil > 0.15 || bildAnteil > 0.3
    || (bildAnteil > 0.15 && inhalt === "bild")
    || (lage.zeilen < 2 && lage.tinte > 0.02 && inhalt !== "text");
  // Farbig gespeichert wird mehr: auch eine Textseite mit etwas Farbe
  // (rote Überschrift, kleine farbige Abbildung). Ihr Papier wird trotzdem
  // geweisst (siehe `aufbereiten`).
  const farbig = o.farbig || bildseite || farbe > FARB_GRENZE || matteFarbe;
  if (o.farbigesBlatt && !dunkel) {
    bild = schwarzenRandAbschneiden(bild);
    anPapierAngleichen(bild, o.farbigesBlatt);
  } else if (farbig) {
    if (Math.abs(lage.schraeg) >= 0.3) bild = geradeDrehen(bild, -lage.schraeg);
    if (bildseite) bild = schwarzenRandAbschneiden(bild);
    const zweite = aufbereiten(bild, { farbig: true }).maske;
    abbildungen = zweite.abbildungen.map((r) => inPunkten(r, zweite.feld));
  } else {
    // Graue Textseite: Die Probe, an der die Lage gemessen wurde, ist schon
    // die aufbereitete Seite; ein zweites Aufbereiten kostete die halbe
    // Rechenzeit. Beim Drehen werden die Ecken weiss wie das Papier.
    if (!lage.quer && !dunkel) abbildungen = abbildungenEinsetzen(fertig, eingang, abbildungen);
    bild = Math.abs(lage.schraeg) >= 0.3 ? geradeDrehen(fertig, -lage.schraeg) : fertig;
  }
  // Nicht auf einer Seite, die fast ganz Bild ist (Einband): Dort gibt es
  // kein Papier, mit dessen Farbe sich ein Rand übermalen liesse; es gäbe
  // helle Flecken in den Ecken.
  if (!dunkel && !o.farbigesBlatt && bildAnteil <= 0.6) {
    abbildungen = abbildungenBisKante(bild, abbildungen);
    randSaeubern(bild, 0.06, abbildungen);
    randSchattenWeissen(bild, abbildungen, bildseite);
  }
  const sm = schaerfeMessen(bild);
  const aufrecht = bildseite ? null : textAufrecht(bild);
  return {
    bild,
    befund: {
      dunkel, leer: !dunkel && lage.tinte < LEER_TINTE && inhalt !== "text", tinte: lage.tinte, schaerfe: sm.text, schaerfeBild: sm.bild, schaerfeFelder: sm.felder,
      schraeg: lage.schraeg, quer: lage.quer, zeilen: lage.zeilen, textzeilen: lage.zeilen >= TEXTSEITE_ZEILEN || inhalt === "text", bildseite, farbig,
      ...(aufrecht && aufrecht.zeilen >= AUFRECHT_MIN_ZEILEN ? { aufrecht: Math.round(aufrecht.wert * 100) / 100 } : {}),
    },
  };
}
