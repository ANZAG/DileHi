/**
 * Farben aus den Vereinsdaten in die CSS-Variablen der Oberfläche.
 *
 * Gespeichert wird Hex („#dd9933“), wie es jeder Farbwähler kennt. Tailwind
 * braucht HSL-Bestandteile ohne Funktionsnamen („36 72% 55%“), damit sich
 * Deckkraft über `hsl(var(--primary) / 0.1)` ergänzen lässt.
 */

export interface Hsl {
  h: number;
  s: number;
  l: number;
}

/** Rechnet „#dd9933“, „dd9933“ oder „#d93“ in HSL um; Ungültiges ergibt null. */
export function hexToHsl(hex: string): Hsl | null {
  const roh = hex.trim().replace(/^#/, "");
  const voll =
    roh.length === 3
      ? roh.split("").map((c) => c + c).join("")
      : roh;
  if (!/^[0-9a-fA-F]{6}$/.test(voll)) return null;

  const r = parseInt(voll.slice(0, 2), 16) / 255;
  const g = parseInt(voll.slice(2, 4), 16) / 255;
  const b = parseInt(voll.slice(4, 6), 16) / 255;

  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  const d = max - min;

  if (d === 0) return { h: 0, s: 0, l: Math.round(l * 100) };

  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h: number;
  if (max === r) h = ((g - b) / d + (g < b ? 6 : 0)) / 6;
  else if (max === g) h = ((b - r) / d + 2) / 6;
  else h = ((r - g) / d + 4) / 6;

  return { h: Math.round(h * 360), s: Math.round(s * 100), l: Math.round(l * 100) };
}

/** Die Schreibweise, die Tailwind in `hsl(var(--x))` erwartet. */
export function hslToTokens({ h, s, l }: Hsl): string {
  return `${h} ${s}% ${l}%`;
}

/** Rechnet HSL in „#rrggbb“ um – die Umkehrung von `hexToHsl`, bis auf dessen Rundung. */
export function hslToHex({ h, s, l }: Hsl): string {
  const sa = s / 100;
  const li = l / 100;
  const k = (n: number) => (n + h / 30) % 12;
  const a = sa * Math.min(li, 1 - li);
  const kanal = (n: number) => {
    const wert = li - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
    return Math.round(wert * 255).toString(16).padStart(2, "0");
  };
  return `#${kanal(0)}${kanal(8)}${kanal(4)}`;
}

/** Kanalwert 0–255 auf den linearen Anteil bringen (sRGB-Gammakorrektur). */
function linear(kanal: number): number {
  const c = kanal / 255;
  return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
}

/**
 * Relative Leuchtdichte nach WCAG.
 *
 * Nicht der Mittelwert der Kanäle: Das Auge sieht Grün viel heller als Blau,
 * und der Bildschirm gibt die Werte nicht linear aus.
 */
export function leuchtdichte(hex: string): number | null {
  const roh = hex.trim().replace(/^#/, "");
  const voll = roh.length === 3 ? roh.split("").map((c) => c + c).join("") : roh;
  if (!/^[0-9a-fA-F]{6}$/.test(voll)) return null;

  const r = linear(parseInt(voll.slice(0, 2), 16));
  const g = linear(parseInt(voll.slice(2, 4), 16));
  const b = linear(parseInt(voll.slice(4, 6), 16));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** Leuchtdichte, ab der dunkle Schrift besser lesbar ist als weisse (aus der WCAG-Kontrastformel). */
const SCHWELLE = 0.179;

/** Wählt die Schriftfarbe (als HSL-Bestandteile), die auf dieser Fläche lesbar ist. */
export function readableInk(hex: string): string {
  const y = leuchtdichte(hex);
  if (y === null) return "0 0% 100%";
  return y > SCHWELLE ? "220 25% 10%" : "0 0% 100%";
}

/** Ist die Farbe dunkel genug, um als Hintergrund im dunklen Modus zu taugen? */
export function isDark(hex: string): boolean {
  const y = leuchtdichte(hex);
  return y !== null && y <= SCHWELLE;
}

/**
 * Leitet alle Flächenfarben aus der Farbe der Kästen ab.
 *
 * Die Helligkeit wird gestaffelt: Seitengrund etwas heller als die Kästen (im
 * dunklen Modus dunkler), gedämpfte Fläche eine Stufe in die Gegenrichtung,
 * Rahmen deutlich weiter. Eine einzige Angabe statt mehrerer Farbwähler, damit
 * ein Kasten nie mit dem Grund verschwimmt. Der Rahmen bekommt etwas mehr
 * Sättigung, sonst wirkt er neben einer farbigen Fläche schmutzig.
 *
 * @param eigenerTon Fester Ton für die gedämpfte Fläche im hellen Modus.
 */
export function surfaceColors(hex: string, dunkel = false, eigenerTon?: string | null): Record<string, string> | null {
  const basis = hexToHsl(hex);
  if (!basis) return null;

  const stufe = (l: number) => Math.min(100, Math.max(0, l));
  const richtung = dunkel ? 1 : -1;

  const kasten = basis;
  const grund = { ...basis, l: stufe(basis.l - richtung * 2) };
  // Ein eigener Ton erlaubt, eine Vorlage genau nachzubauen. Im dunklen Modus
  // bleibt es bei der Ableitung: Ein heller Ton auf dunklem Grund wäre ein
  // Loch in der Seite.
  const eigener = !dunkel && eigenerTon ? hexToHsl(eigenerTon) : null;
  const gedaempft = eigener ?? { ...basis, l: stufe(basis.l + richtung * 4) };
  const rahmen = { ...basis, s: Math.min(100, basis.s + 4), l: stufe(basis.l + richtung * 8) };

  return {
    "--background": hslToTokens(grund),
    "--card": hslToTokens(kasten),
    "--popover": hslToTokens(kasten),
    "--muted": hslToTokens(gedaempft),
    "--secondary": hslToTokens(gedaempft),
    "--border": hslToTokens(rahmen),
    "--input": hslToTokens(rahmen),
  };
}

/** Kontrastverhältnis nach WCAG, 1 bis 21; Ungültiges ergibt null. */
export function kontrast(a: string, b: string): number | null {
  const ya = leuchtdichte(a);
  const yb = leuchtdichte(b);
  if (ya === null || yb === null) return null;
  return (Math.max(ya, yb) + 0.05) / (Math.min(ya, yb) + 0.05);
}

/**
 * Dunkelt die Vereinsfarbe so weit ab, bis sie als Schrift auf der Fläche
 * lesbar ist.
 *
 * Ein kräftiges Orange erreicht als Schrift auf hellem Grund rund 2 : 1;
 * gefordert sind 4,5 : 1. Gemessen wird gegen den Kasten, nicht gegen den
 * Seitengrund: Auf Kästen steht der größere Teil der Schrift, und sie sind
 * zwei Stufen dunkler.
 *
 * Erreicht die Farbe das Maß schon, bleibt sie unverändert.
 *
 * @param vereinsfarbe Die Farbe als Hex.
 * @param flaeche      Die Fläche, auf der die Schrift steht, als Hex.
 * @param ziel         Gefordertes Kontrastverhältnis.
 * @returns Hex des lesbaren Tons, oder `null` bei ungültiger Eingabe.
 */
export function lesbareSchriftfarbe(vereinsfarbe: string, flaeche: string, ziel = 4.5): string | null {
  const basis = hexToHsl(vereinsfarbe);
  const flaecheHsl = hexToHsl(flaeche);
  if (!basis || !flaecheHsl) return null;

  // Gegen die Fläche so, wie die Seite sie zeichnet: Die CSS-Variablen tragen
  // ganze HSL-Werte, die Fläche ist also eine Spur anders als ihr Hex-Wert.
  const gezeichnet = hslToHex(flaecheHsl);
  if ((kontrast(vereinsfarbe, gezeichnet) ?? 0) >= ziel) return vereinsfarbe;

  // In ganzen Stufen, aus demselben Grund: Ein Zwischenwert würde beim
  // Schreiben in die Variable gerundet und verfehlte das Maß wieder.
  for (let l = Math.round(basis.l); l >= 0; l--) {
    const ton = hslToHex({ ...basis, l });
    if ((kontrast(ton, gezeichnet) ?? 0) >= ziel) return ton;
  }
  return hslToHex({ ...basis, l: 0 });
}
