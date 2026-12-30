import { farbAnteil, farbstich, type Papier } from "./aufbereitung";
import type { Pixel } from "./geometrie";

/**
 * Finger am Seitenrand entfernen.
 *
 * Wer ein Buch offen hält, hat Daumen auf dem Rand. Die erkennt man an der
 * Farbe: Haut hat deutlich mehr Rot als Papier, auch vergilbtes. Gemessen an
 * Probefotos (YCbCr): Papier und Tisch Cr 127–133, ein Daumen im Schatten
 * 146–149. Die Grenze liegt bei 140.
 *
 * Damit eine rötliche Abbildung nicht verschwindet, gilt nur als Finger, was
 * vom Bildrand her zusammenhängend hereinragt und nicht über einen grossen
 * Teil der Seite reicht.
 *
 * Gefüllt wird nicht mit einer Farbe, sondern mit dem, was das Papier rings
 * um den Finger zeigt – samt Verlauf von Licht und Schatten (Push-Pull: Die
 * Umgebung wird stufenweise verkleinert, bis sie die Lücke überdeckt, und
 * beim Vergrössern in die Lücke gezogen). Der Rand der Füllung geht weich in
 * das Bild über; eine flache Farbe in Kästchen sähe man.
 *
 * Gearbeitet wird auf einem Raster von etwa 800 Feldern Breite – fein genug
 * für eine glatte Kante, schnell genug für 4K.
 */

export interface FingerErgebnis {
  /** Anteil der Fläche, die gefüllt wurde (0…1). */
  anteil: number;
}

/** Ohne diesen Rand (Anteil) wird die Farbe der Seite gemessen: Dort liegen Finger. */
const RAND_SEITE = 0.14;
const RAND_OBEN_UNTEN = 0.1;
/** Kleinere Flecken sind kein Finger, sondern Rauschen oder ein roter Buchstabe. */
const MINDEST_ANTEIL = 0.0015;
const RASTER = 800;
/** Ab diesem Rotanteil (Cr) ist es Haut – auf weissem Papier. */
const HAUT_CR = 140;
/** Ab diesem Anteil farbiger Punkte (aufbereitung.ts, `farbAnteil`) bleibt die Seite unangetastet. */
const BILD_ANTEIL = 0.15;

export function istHaut(r: number, g: number, b: number): boolean {
  const y = 0.299 * r + 0.587 * g + 0.114 * b;
  const cr = 128 + 0.5 * r - 0.4187 * g - 0.0813 * b;
  const cb = 128 - 0.1687 * r - 0.3313 * g + 0.5 * b;
  return cr >= HAUT_CR && cr <= 185 && cb >= 80 && cb <= 135 && y >= 30 && r > g;
}

/** Eine Maske um r Felder wachsen lassen (quadratisch). */
function wachsen(m: Uint8Array, w: number, h: number, r: number): Uint8Array {
  // Erst waagerecht, dann senkrecht – so kostet es 2r statt r² je Feld.
  const zeile = new Uint8Array(m.length);
  for (let y = 0; y < h; y++) {
    let letzte = -Infinity;
    for (let x = 0; x < w; x++) { if (m[y * w + x]) letzte = x; if (x - letzte <= r) zeile[y * w + x] = 1; }
    letzte = Infinity;
    for (let x = w - 1; x >= 0; x--) { if (m[y * w + x]) letzte = x; if (letzte - x <= r) zeile[y * w + x] = 1; }
  }
  const aus = new Uint8Array(m.length);
  for (let x = 0; x < w; x++) {
    let letzte = -Infinity;
    for (let y = 0; y < h; y++) { if (zeile[y * w + x]) letzte = y; if (y - letzte <= r) aus[y * w + x] = 1; }
    letzte = Infinity;
    for (let y = h - 1; y >= 0; y--) { if (zeile[y * w + x]) letzte = y; if (letzte - y <= r) aus[y * w + x] = 1; }
  }
  return aus;
}

/** Weiche Maske: Mittelwert über ein Quadrat von 2r+1 Feldern (Summentabelle). */
function weich(m: Uint8Array, w: number, h: number, r: number): Float32Array {
  const summe = new Float64Array((w + 1) * (h + 1));
  for (let y = 0; y < h; y++) {
    let z = 0;
    for (let x = 0; x < w; x++) {
      z += m[y * w + x];
      summe[(y + 1) * (w + 1) + x + 1] = summe[y * (w + 1) + x + 1] + z;
    }
  }
  const aus = new Float32Array(w * h);
  for (let y = 0; y < h; y++) {
    const y0 = Math.max(0, y - r), y1 = Math.min(h, y + r + 1);
    for (let x = 0; x < w; x++) {
      const x0 = Math.max(0, x - r), x1 = Math.min(w, x + r + 1);
      const s = summe[y1 * (w + 1) + x1] - summe[y0 * (w + 1) + x1] - summe[y1 * (w + 1) + x0] + summe[y0 * (w + 1) + x0];
      aus[y * w + x] = s / ((y1 - y0) * (x1 - x0));
    }
  }
  return aus;
}

/**
 * Lücken füllen (Push-Pull): Gewichtete Mittel auf immer gröberen Stufen,
 * bis nichts mehr fehlt; dann zurück, und wo auf einer Stufe etwas fehlte,
 * kommt es von der gröberen. Ergebnis ist glatt und folgt dem Verlauf der
 * Umgebung. `farbe` hat 3 Werte je Feld, `gewicht` ist 1 (bekannt) oder 0.
 */
export function luekenFuellen(farbe: Float32Array, gewicht: Float32Array, w: number, h: number): void {
  if (w <= 1 && h <= 1) return;
  const w2 = Math.ceil(w / 2), h2 = Math.ceil(h / 2);
  const f2 = new Float32Array(w2 * h2 * 3);
  const g2 = new Float32Array(w2 * h2);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const k = y * w + x, g = gewicht[k];
    if (!g) continue;
    const k2 = (y >> 1) * w2 + (x >> 1);
    g2[k2] += g;
    f2[k2 * 3] += farbe[k * 3] * g;
    f2[k2 * 3 + 1] += farbe[k * 3 + 1] * g;
    f2[k2 * 3 + 2] += farbe[k * 3 + 2] * g;
  }
  let fehlt = false;
  for (let k2 = 0; k2 < g2.length; k2++) {
    if (g2[k2] > 0) {
      f2[k2 * 3] /= g2[k2]; f2[k2 * 3 + 1] /= g2[k2]; f2[k2 * 3 + 2] /= g2[k2];
      g2[k2] = Math.min(1, g2[k2]);
    } else fehlt = true;
  }
  if (fehlt) luekenFuellen(f2, g2, w2, h2);
  // Zurück: fehlende Felder aus der gröberen Stufe, weich (bilinear).
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const k = y * w + x, g = gewicht[k];
    if (g >= 1) continue;
    const fx = Math.min(w2 - 1, Math.max(0, (x - 0.5) / 2)), fy = Math.min(h2 - 1, Math.max(0, (y - 0.5) / 2));
    const x0 = fx | 0, y0 = fy | 0, x1 = Math.min(w2 - 1, x0 + 1), y1 = Math.min(h2 - 1, y0 + 1);
    const ax = fx - x0, ay = fy - y0;
    for (let c = 0; c < 3; c++) {
      const v = (f2[(y0 * w2 + x0) * 3 + c] * (1 - ax) + f2[(y0 * w2 + x1) * 3 + c] * ax) * (1 - ay)
        + (f2[(y1 * w2 + x0) * 3 + c] * (1 - ax) + f2[(y1 * w2 + x1) * 3 + c] * ax) * ay;
      farbe[k * 3 + c] = farbe[k * 3 + c] * g + v * (1 - g);
    }
    gewicht[k] = 1;
  }
}

/** Kantenlänge einer Kachel, in der die Helligkeit des Papiers gemessen wird. */
const KACHEL = 24;
/** So hell muss ein Feld gegenüber dem Papier ringsum sein, um selbst als Papier zu gelten. */
const PAPIER_AB = 0.5;

/**
 * Helligkeit des Papiers rings um ein Feld. Örtlich, weil der Rand oft im
 * Schatten der Hand liegt: Gemessen am hellsten Papier der Seite käme die
 * Füllung von weit her und stünde als heller Fleck im Schatten.
 *
 * @param maske Felder, die nicht zählen (der Finger selbst).
 */
function papierRingsum(hell: (k: number) => number, maske: Uint8Array, gw: number, gh: number): (k: number) => number {
  const kw = Math.ceil(gw / KACHEL), kh = Math.ceil(gh / KACHEL);
  const wert = new Float32Array(kw * kh);
  for (let ky = 0; ky < kh; ky++) for (let kx = 0; kx < kw; kx++) {
    const werte: number[] = [];
    for (let y = Math.max(0, (ky - 1) * KACHEL); y < Math.min(gh, (ky + 2) * KACHEL); y += 2) {
      for (let x = Math.max(0, (kx - 1) * KACHEL); x < Math.min(gw, (kx + 2) * KACHEL); x += 2) if (!maske[y * gw + x]) werte.push(hell(y * gw + x));
    }
    werte.sort((a, b) => a - b);
    wert[ky * kw + kx] = werte[Math.floor(werte.length * 0.8)] ?? 0;
  }
  return (k) => wert[Math.floor(Math.floor(k / gw) / KACHEL) * kw + Math.floor((k % gw) / KACHEL)];
}

/** Hellster (richtung 1) oder dunkelster (−1) Wert im Umkreis von r Feldern (quadratisch). */
function umkreis(v: Float32Array, w: number, h: number, r: number, richtung: 1 | -1): Float32Array {
  const lauf = (ein: Float32Array, anzahl: number, laenge: number, sprung: number, zeilenSprung: number) => {
    const aus = new Float32Array(ein.length);
    for (let z = 0; z < anzahl; z++) for (let i = 0; i < laenge; i++) {
      let beste = -Infinity;
      for (let j = Math.max(0, i - r); j <= Math.min(laenge - 1, i + r); j++) beste = Math.max(beste, ein[z * zeilenSprung + j * sprung] * richtung);
      aus[z * zeilenSprung + i * sprung] = beste * richtung;
    }
    return aus;
  };
  return lauf(lauf(v, h, w, 1, w), w, h, w, 1);
}

/** Dickster Strich, der als Schrift gilt, in Feldern (halbe Breite). */
const STRICH = 5;
/** So viel dunkler als seine Umgebung ist ein Strich mindestens. */
const STRICH_AB = 0.1;
/** So weit reicht der Schatten eines Fingers auf das Papier (Anteil der Seitenbreite). */
const SCHATTEN_WEITE = 0.08;

/** Grösste Kerbe zwischen Finger und Schatten (Anteil der Fläche). */
const KERBE_MAX = 0.003;

/**
 * Wo der Finger aufliegt, ist der Schatten schmal und dunkel wie ein Strich
 * und bliebe als Fleck stehen. Anders als Schrift berührt er den Finger und
 * ist ringsum von ihm und leerem Papier eingeschlossen.
 *
 * @param papier Felder rings um den Finger; wird ergänzt.
 */
function kerbenFuellen(papier: Uint8Array, maske: Uint8Array, gw: number, gh: number): void {
  const gesehen = new Uint8Array(gw * gh);
  const nachbarn = (k: number) => [k % gw > 0 ? k - 1 : -1, k % gw < gw - 1 ? k + 1 : -1, k - gw, k + gw].filter((n) => n >= 0 && n < gw * gh);
  const frei = (k: number) => !papier[k] && !maske[k] && !gesehen[k];
  for (let k = 0; k < maske.length; k++) {
    if (!maske[k]) continue;
    for (const start of nachbarn(k)) {
      if (!frei(start)) continue;
      const kerbe = [start];
      gesehen[start] = 1;
      for (let i = 0; i < kerbe.length; i++) for (const n of nachbarn(kerbe[i])) if (frei(n)) { gesehen[n] = 1; kerbe.push(n); }
      if (kerbe.length <= gw * gh * KERBE_MAX) for (const n of kerbe) papier[n] = 1;
    }
  }
}

/**
 * Leeres Papier rings um den Finger. Neben ihm liegt sein Schatten, oft
 * dunkler als der Finger selbst; er wird mit ihm überdeckt. Schrift hält
 * die Fläche auf: Sie ist dünn und hat auf beiden Seiten helles Papier, der
 * Schatten geht breit in den Finger über.
 *
 * @param abstand So viele Felder bleiben zur Schrift hin frei.
 * @returns `papier`: die Felder rings um den Finger; `schrift`: die Schrift der ganzen Seite samt Abstand.
 */
function papierAmFinger(hell: (k: number) => number, maske: Uint8Array, gw: number, gh: number, abstand: number): { papier: Uint8Array; schrift: Uint8Array } {
  const v = new Float32Array(gw * gh);
  for (let k = 0; k < v.length; k++) v[k] = maske[k] ? 0 : hell(k);
  const ohneStriche = umkreis(umkreis(v, gw, gh, STRICH, 1), gw, gh, STRICH, -1);
  const strich = new Uint8Array(gw * gh);
  for (let k = 0; k < v.length; k++) strich[k] = !maske[k] && v[k] < ohneStriche[k] * (1 - STRICH_AB) ? 1 : 0;
  const schrift = wachsen(strich, gw, gh, abstand);
  const aus = new Uint8Array(gw * gh);
  let front: number[] = [];
  for (let k = 0; k < maske.length; k++) if (maske[k]) front.push(k);
  for (let weit = Math.round(gw * SCHATTEN_WEITE); weit > 0 && front.length; weit--) {
    const naechste: number[] = [];
    for (const k of front) {
      const x = k % gw;
      for (const n of [x > 0 ? k - 1 : -1, x < gw - 1 ? k + 1 : -1, k - gw, k + gw]) {
        if (n >= 0 && n < aus.length && !maske[n] && !aus[n] && !schrift[n]) { aus[n] = 1; naechste.push(n); }
      }
    }
    front = naechste;
  }
  kerbenFuellen(aus, maske, gw, gh);
  return { papier: aus, schrift };
}

/** So farblos (höchster minus niedrigster Kanal) ist der weisse Rand einer farbigen Bildseite höchstens. */
const RAND_FARBLOS = 24;
/** Anteil der Felder rings um einen Fleck, die weisses Papier sein müssen, wenn die Seite ein farbiges Bild ist. */
const RAND_WEISS = 0.7;
/**
 * Dasselbe auf einer gewöhnlichen Seite: Neben dem Finger liegen dort Schrift
 * und Schatten. Gemessen: Finger ab 0,62, gemalte Haut in einem Bild am
 * Seitenrand bis 0,51.
 */
const RAND_WEISS_TEXT = 0.56;
/** Ein Finger ragt höchstens so viel weiter herein, als er breit ist. */
const FINGER_SCHLANK = 4;

/**
 * Liegt ein Fleck auf weissem Papier? In einem farbigen Bild sehen gemalte
 * Haut und ockerfarbener Boden aus wie Finger, aber ringsum ist dort Bild.
 *
 * @param glied   Felder des Flecks.
 * @param farbe   Farbe je Feld ohne den Stich des Lichts, je 3 Werte.
 * @param abstand So viele Felder neben dem Fleck wird geschaut.
 * @param hell    Helligkeit des Papiers.
 * @param anteil  So viel ringsum muss Papier sein.
 */
function aufWeissemPapier(
  glied: number[], farbe: Float32Array, gw: number, gh: number, abstand: number, hell: number, anteil: number,
): boolean {
  const fleck = new Uint8Array(gw * gh);
  for (const k of glied) fleck[k] = 1;
  const nah = wachsen(fleck, gw, gh, abstand), weit = wachsen(nah, gw, gh, abstand);
  let weiss = 0, alle = 0;
  for (let k = 0; k < weit.length; k++) {
    if (!weit[k] || nah[k]) continue;
    alle++;
    const r = farbe[k * 3], g = farbe[k * 3 + 1], b = farbe[k * 3 + 2];
    if (Math.max(r, g, b) - Math.min(r, g, b) <= RAND_FARBLOS && g >= hell * 0.5) weiss++;
  }
  return alle > 0 && weiss >= alle * anteil;
}

/**
 * Entfernt Finger am Seitenrand; ändert das Bild (RGBA) selbst.
 *
 * @param weiss Bei einem farbigen Blatt das weisse Papier der Nachbarseite
 *              (siehe `farbigesBlatt`): Dann gilt als Finger nur, was auf
 *              dem weissen Rand um das Bild liegt.
 */
export function fingerEntfernen(bild: Pixel, weiss?: Papier): FingerErgebnis {
  const { breite: w, hoehe: h, daten: d } = bild;
  const schritt = Math.max(1, Math.round(Math.max(w, h) / RASTER));
  const gw = Math.ceil(w / schritt);
  const gh = Math.ceil(h / schritt);
  const randX = Math.round(gw * RAND_SEITE);
  const randY = Math.round(gh * RAND_OBEN_UNTEN);

  // Mittlere Farbe je Feld – für die Erkennung und als Vorlage der Füllung.
  const farbe = new Float32Array(gw * gh * 3);
  const anzahl = new Float32Array(gw * gh);
  for (let y = 0; y < h; y++) {
    const gy = (y / schritt) | 0;
    for (let x = 0; x < w; x++) {
      const k = gy * gw + ((x / schritt) | 0);
      const i = (y * w + x) * 4;
      farbe[k * 3] += d[i]; farbe[k * 3 + 1] += d[i + 1]; farbe[k * 3 + 2] += d[i + 2];
      anzahl[k]++;
    }
  }
  for (let k = 0; k < anzahl.length; k++) {
    farbe[k * 3] /= anzahl[k]; farbe[k * 3 + 1] /= anzahl[k]; farbe[k * 3 + 2] /= anzahl[k];
  }

  // Im warmen Lampenlicht oder im Schatten hat Papier die Farbe von Haut
  // (Cr um 149), sonst würde der ganze Rand übermalt. Deshalb erst den
  // Farbstich des Lichts abziehen: Papier wird farblos, ein Finger bleibt rot.
  // Zudem muss ein Finger deutlich röter sein als die Seite; ist die Seite
  // innen selbst weithin hautfarben (Einband), bleibt alles, wie es ist.
  const stich: (x: number, y: number) => [number, number] = weiss ? () => [weiss.rot, weiss.blau] : farbstich(bild);
  // Viel Farbe auf der Seite (Einband, ganzseitige Tafel): Dort ist ein
  // Stück Haut am Rand von der Abbildung nicht zu unterscheiden.
  if (!weiss && farbAnteil(bild, stich) > BILD_ANTEIL) return { anteil: 0 };
  const ohneStich = new Float32Array(gw * gh * 3);
  for (let y = 0; y < gh; y++) for (let x = 0; x < gw; x++) {
    const k = y * gw + x;
    const [fr, fb] = stich((x + 0.5) * schritt, (y + 0.5) * schritt);
    ohneStich[k * 3] = Math.min(255, farbe[k * 3] * fr);
    ohneStich[k * 3 + 1] = farbe[k * 3 + 1];
    ohneStich[k * 3 + 2] = Math.min(255, farbe[k * 3 + 2] * fb);
  }
  const cr = (k: number) => 128 + 0.5 * ohneStich[k * 3] - 0.4187 * ohneStich[k * 3 + 1] - 0.0813 * ohneStich[k * 3 + 2];
  const innen: number[] = [];
  for (let y = randY; y < gh - randY; y += 2) for (let x = randX; x < gw - randX; x += 2) innen.push(cr(y * gw + x));
  innen.sort((p, q) => p - q);
  const helligkeiten: number[] = [];
  for (let k = 0; k < gw * gh; k += 7) helligkeiten.push(ohneStich[k * 3 + 1]);
  helligkeiten.sort((p, q) => p - q);
  const papierHell = weiss?.hell ?? helligkeiten[Math.floor(helligkeiten.length * 0.8)];
  const seitenCr = innen[innen.length >> 1] ?? 128;
  const grenze = weiss ? HAUT_CR : Math.max(HAUT_CR, seitenCr + 8);
  let innenHaut = 0;
  for (const v of innen) if (v >= grenze) innenHaut++;
  if (!weiss && innen.length && innenHaut > innen.length * 0.2) return { anteil: 0 };

  // Haut …
  const haut = new Uint8Array(gw * gh);
  for (let y = 0; y < gh; y++) for (let x = 0; x < gw; x++) {
    const k = y * gw + x;
    if (cr(k) >= grenze && istHaut(ohneStich[k * 3], ohneStich[k * 3 + 1], ohneStich[k * 3 + 2])) haut[k] = 1;
  }
  // … die vom Bildrand her zusammenhängend hereinragt – Stück für Stück:
  // Ein Finger ist ein Fleck. Was sich über mehr als 40 % einer Seitenlänge
  // zieht, ist keiner (Schatten am Bund, farbiger Rand einer Abbildung).
  const finger = new Uint8Array(gw * gh);
  const gesehen = new Uint8Array(gw * gh);
  const stueck = (start: number) => {
    if (!haut[start] || gesehen[start]) return;
    const offen = [start], glied: number[] = [];
    gesehen[start] = 1;
    let x0 = gw, x1 = -1, y0 = gh, y1 = -1;
    while (offen.length) {
      const k = offen.pop()!;
      glied.push(k);
      const x = k % gw, y = (k - x) / gw;
      if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
      for (const n of [x > 0 ? k - 1 : -1, x < gw - 1 ? k + 1 : -1, y > 0 ? k - gw : -1, y < gh - 1 ? k + gw : -1]) {
        if (n >= 0 && haut[n] && !gesehen[n]) { gesehen[n] = 1; offen.push(n); }
      }
    }
    if (x1 - x0 + 1 > gw * 0.4 || y1 - y0 + 1 > gh * 0.4) return;
    const amSeitenrand = x0 === 0 || x1 === gw - 1, breite = x1 - x0 + 1, hoehe = y1 - y0 + 1;
    if (amSeitenrand && breite > hoehe * FINGER_SCHLANK) return;
    // Winzige Stücke zählen ohnehin nur zusammen mit einem Finger.
    const winzig = !weiss && glied.length < (gw * gh * MINDEST_ANTEIL) / 2;
    if (!winzig && !aufWeissemPapier(glied, ohneStich, gw, gh, Math.max(3, Math.round(gw / 110)), papierHell, weiss ? RAND_WEISS : RAND_WEISS_TEXT)) return;
    for (const k of glied) finger[k] = 1;
  };
  for (let x = 0; x < gw; x++) { stueck(x); stueck((gh - 1) * gw + x); }
  for (let y = 0; y < gh; y++) { stueck(y * gw); stueck(y * gw + gw - 1); }
  let zahl = 0;
  for (let k = 0; k < finger.length; k++) zahl += finger[k];
  if (zahl < gw * gh * MINDEST_ANTEIL) return { anteil: 0 };

  // Grösser machen: Rand und Schatten des Fingers sind nicht mehr eindeutig Haut.
  const r = Math.max(3, Math.round(gw / 110));
  const maske = wachsen(finger, gw, gh, r);

  // Füllung aus der Umgebung – aber nur aus Papier: Schrift oder eine
  // dunkle Buchkante neben dem Finger gäbe sonst einen grauen Schmierfleck.
  const hell = (k: number) => 0.299 * farbe[k * 3] + 0.587 * farbe[k * 3 + 1] + 0.114 * farbe[k * 3 + 2];
  const auslauf = Math.max(2, r >> 1);
  const { papier: umgebung, schrift } = papierAmFinger(hell, maske, gw, gh, auslauf + 1);
  const weg = maske.map((m, k) => m | umgebung[k]);
  const papier = papierRingsum(hell, weg, gw, gh);
  const gewicht = new Float32Array(gw * gh);
  for (let k = 0; k < gewicht.length; k++) gewicht[k] = !weg[k] && !schrift[k] && hell(k) >= papier(k) * PAPIER_AB ? 1 : 0;
  const fuellung = farbe.slice();
  luekenFuellen(fuellung, gewicht, gw, gh);
  // … mit weichem Rand, der erst ausserhalb des Fingers beginnt: Der Finger
  // samt Nagel ist ganz bedeckt, danach läuft es aus.
  const deckung = weich(wachsen(maske, gw, gh, auslauf), gw, gh, auslauf);
  const deckungUmgebung = weich(weg, gw, gh, auslauf);
  for (let k = 0; k < deckung.length; k++) deckung[k] = Math.max(deckung[k], deckungUmgebung[k]);

  // Nur dort rechnen, wo die Füllung hinreicht: Ein Daumen bedeckt nur ein
  // paar Prozent der Seite.
  let gx0 = gw, gx1 = -1, gy0 = gh, gy1 = -1;
  for (let gy = 0; gy < gh; gy++) for (let gx = 0; gx < gw; gx++) {
    if (deckung[gy * gw + gx] <= 0.001) continue;
    if (gx < gx0) gx0 = gx; if (gx > gx1) gx1 = gx; if (gy < gy0) gy0 = gy; if (gy > gy1) gy1 = gy;
  }
  const px0 = Math.max(0, (gx0 - 1) * schritt), px1 = Math.min(w, (gx1 + 2) * schritt);
  const py0 = Math.max(0, (gy0 - 1) * schritt), py1 = Math.min(h, (gy1 + 2) * schritt);

  let gefuellt = 0;
  for (let y = py0; y < py1; y++) {
    // Feldmitte als Stützstelle, dazwischen bilinear – keine Kästchen.
    const fy = Math.min(gh - 1, Math.max(0, (y + 0.5) / schritt - 0.5));
    const y0 = fy | 0, y1 = Math.min(gh - 1, y0 + 1), ay = fy - y0;
    for (let x = px0; x < px1; x++) {
      const fx = Math.min(gw - 1, Math.max(0, (x + 0.5) / schritt - 0.5));
      const x0 = fx | 0, x1 = Math.min(gw - 1, x0 + 1), ax = fx - x0;
      const k00 = y0 * gw + x0, k01 = y0 * gw + x1, k10 = y1 * gw + x0, k11 = y1 * gw + x1;
      const a = (deckung[k00] * (1 - ax) + deckung[k01] * ax) * (1 - ay) + (deckung[k10] * (1 - ax) + deckung[k11] * ax) * ay;
      if (a <= 0.001) continue;
      gefuellt++;
      const i = (y * w + x) * 4;
      for (let c = 0; c < 3; c++) {
        const v = (fuellung[k00 * 3 + c] * (1 - ax) + fuellung[k01 * 3 + c] * ax) * (1 - ay)
          + (fuellung[k10 * 3 + c] * (1 - ax) + fuellung[k11 * 3 + c] * ax) * ay;
        d[i + c] = d[i + c] * (1 - a) + v * a;
      }
    }
  }
  return { anteil: gefuellt / (w * h) };
}
