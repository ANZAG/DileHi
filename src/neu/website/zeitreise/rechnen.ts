import { NAH, PLATZ, STATIONEN, WEIT, type Blick } from "./fahrplan";

/* Rechenwege der Zeitreise ohne Bildschirm: wann die Karte wo steht. */

export const klemme = (x: number, von = 0, bis = 1) => Math.min(bis, Math.max(von, x));
/** Der Anteil von `t` auf dem Weg von `von` nach `bis`, zwischen 0 und 1. */
export const anteil = (t: number, von: number, bis: number) => klemme((t - von) / (bis - von));
export const mische = (a: number, b: number, x: number) => a + (b - a) * x;
export const sanft = (x: number) => x * x * (3 - 2 * x);

/** Kartenpunkt in der Bildmitte und der Logarithmus der Vergrößerung. */
type Ausschnitt = [number, number, number];

/** Der Weg der Kamera als Stützpunkte mit Steigung. */
export interface Kamera {
  zeiten: number[];
  punkte: Ausschnitt[];
  steigungen: Ausschnitt[];
}

/** Legt den Weg der Kamera für eine Bildfläche fest. */
export function baueKamera(breite: number, hoehe: number, hochkant: boolean): Kamera {
  const alsAusschnitt = ({ mitte, hoehe: h }: Blick): Ausschnitt => [
    ...mitte,
    Math.log(hochkant ? Math.min((hoehe * 0.42) / h, (breite * 0.86) / (h * 1.02)) : hoehe / h),
  ];
  const waehle = (paar: { quer: Blick; hoch: Blick }) => alsAusschnitt(hochkant ? paar.hoch : paar.quer);

  const weg: [number, Ausschnitt][] = [[0, waehle(WEIT[0])]];
  STATIONEN.forEach((s, i) => {
    const nah = waehle(NAH[i]);
    if (!s.mitUebersicht) { weg.push([(s.ankunft + s.abfahrt) / 2, nah]); return; }
    const weit = waehle(WEIT[i]);
    weg.push([s.ankunft + (i ? 0.05 : 0.1), weit], [s.nah - 0.15, weit], [(s.nah + s.abfahrt) / 2, nah]);
  });

  const zeiten = weg.map(([t]) => t), punkte = weg.map(([, p]) => p);
  const schritt = zeiten.slice(1).map((t, i) => t - zeiten[i]);
  // Monotone kubische Kurve: Die Karte gleitet durch, statt an jeder Station anzuhalten oder überzuschwingen.
  const steigungen = punkte.map((p, i) => p.map((_, k) => {
    if (!i || i === punkte.length - 1) return 0;
    const a = (p[k] - punkte[i - 1][k]) / schritt[i - 1], b = (punkte[i + 1][k] - p[k]) / schritt[i];
    if (a * b <= 0) return 0;
    const u = 2 * schritt[i] + schritt[i - 1], v = schritt[i] + 2 * schritt[i - 1];
    return (u + v) / (u / a + v / b);
  }) as Ausschnitt);
  return { zeiten, punkte, steigungen };
}

/** Wohin die Kamera zum Zeitpunkt `t` blickt. */
export function blickZu({ zeiten, punkte, steigungen }: Kamera, t: number): Ausschnitt {
  let i = 1;
  while (i < zeiten.length - 1 && t > zeiten[i]) i++;
  const h = zeiten[i] - zeiten[i - 1], x = anteil(t, zeiten[i - 1], zeiten[i]), x2 = x * x, x3 = x2 * x;
  return [0, 1, 2].map((k) =>
    (2 * x3 - 3 * x2 + 1) * punkte[i - 1][k] + (x3 - 2 * x2 + x) * h * steigungen[i - 1][k]
    + (3 * x2 - 2 * x3) * punkte[i][k] + (x3 - x2) * h * steigungen[i][k]) as Ausschnitt;
}

/** Ohne Bewegung springt die Karte von Stützpunkt zu Stützpunkt. */
export const naechsterHalt = ({ zeiten }: Kamera, t: number) =>
  zeiten.reduce((a, b) => (Math.abs(b - t) < Math.abs(a - t) ? b : a));

/** Die Jahreszahl zum Zeitpunkt `t`; zwischen zwei Stationen läuft sie durch. */
export function jahrZu(t: number): number {
  for (let i = 0; i < STATIONEN.length; i++) {
    const s = STATIONEN[i], davor = STATIONEN[i - 1];
    if (davor && t <= s.ankunft) return mische(davor.jahr, s.jahr, sanft(anteil(t, davor.abfahrt, s.ankunft)));
    if (t <= s.abfahrt) return s.jahr;
  }
  return STATIONEN.at(-1)!.jahr;
}

/** Wo ein Jahr auf dem Zeitstrahl liegt, als Anteil seiner Breite. */
export function platzZu(jahr: number): number {
  let i = 1;
  while (i < STATIONEN.length - 1 && jahr > STATIONEN[i].jahr) i++;
  return mische(PLATZ[i - 1], PLATZ[i], anteil(jahr, STATIONEN[i - 1].jahr, STATIONEN[i].jahr));
}

/** Nummer der Station, der `t` am nächsten liegt. */
export function stationZu(t: number): number {
  return STATIONEN.reduce((k, s, i) => (i && t > (STATIONEN[i - 1].abfahrt + s.ankunft) / 2 ? i : k), 0);
}

/** Wie deutlich jede Station zu sehen ist; dazwischen wird überblendet. */
export function deckkraft(t: number): number[] {
  return STATIONEN.map((s, i) => {
    const davor = STATIONEN[i - 1], danach = STATIONEN[i + 1];
    return (davor ? anteil(t, davor.abfahrt + 0.02, s.ankunft + 0.05) : 1)
      * (danach ? 1 - anteil(t, s.abfahrt + 0.02, danach.ankunft + 0.05) : 1);
  });
}

/** Der Zeitpunkt, zu dem eine Station ruhig im Bild steht. */
export function ruhepunkt({ ankunft, nah, abfahrt, mitUebersicht }: (typeof STATIONEN)[number]): number {
  return ((mitUebersicht ? nah : ankunft) + abfahrt) / 2;
}
