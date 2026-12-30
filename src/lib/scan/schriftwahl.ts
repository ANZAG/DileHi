/** So viele Seiten in Folge muss die andere Schrift gewinnen, bis sie fürs ganze Buch gilt. */
const SEITEN_BIS_ZUM_WECHSEL = 3;

/** Unter so vielen Zeichen sagt eine Seite nichts über die Schrift des Buchs. */
const MINDESTENS_ZEICHEN = 200;

/** Ab dieser Sicherheit (in %) hat die Schrift des Buchs die Seite richtig gelesen. */
export const SICHER_GELESEN = 70;

/** Wie gut ein Modell eine Seite gelesen hat. */
export interface Leseprobe {
  /** Sicherheit der Erkennung in %. */
  sicherheit: number;
  /** Zahl der Wörter, die wirklich wie Wörter aussehen. */
  echteWoerter: number;
}

/**
 * Las die andere Schrift die Seite deutlich besser?
 *
 * Die Sicherheit allein täuscht bei Strichzeichnungen und Tabellen: Aus der
 * Zeichnung einer Fassade las das Fraktur-Modell Bruchstücke mit 54 %, das
 * richtige mit 42 %, aber doppelt so viele echte Wörter. Es muss beides
 * stimmen.
 */
export function andereLiestBesser(buch: Leseprobe, andere: Leseprobe): boolean {
  return andere.sicherheit > buch.sicherheit + 5
    && andere.sicherheit * andere.echteWoerter > buch.sicherheit * buch.echteWoerter * 1.1;
}

/** Was eine gelesene Seite über die Schrift des Buchs aussagt. */
export interface Schriftprobe {
  /** Sicherheit (in %) in der Schrift, die fürs Buch gilt. */
  sicherheit: number;
  /** Las die andere Schrift die Seite besser (`andereLiestBesser`)? */
  andereBesser: boolean;
  /** Zeichen, die auf der Seite gelesen wurden. */
  zeichen: number;
  /** Die Seite zeigt vor allem ein Bild. */
  bildseite: boolean;
}

/**
 * Zählt, wie viele Seiten in Folge für die andere Schrift sprechen.
 *
 * Bilder und fast leere Seiten zählen weder dafür noch dagegen: In einem Foto
 * lesen beide Modelle Zufallszeichen, und wer dabei „gewinnt“, ist Zufall. Drei
 * Bildtafeln hintereinander stellten sonst den Rest des Buchs auf die falsche
 * Schrift um.
 *
 * @param bisher Der Zählerstand vor dieser Seite.
 * @returns Der neue Zählerstand und ob die andere Schrift jetzt fürs Buch gilt.
 */
export function schriftwechselZaehlen(bisher: number, probe: Schriftprobe): { folge: number; wechseln: boolean } {
  if (probe.bildseite || probe.zeichen < MINDESTENS_ZEICHEN) return { folge: bisher, wechseln: false };
  const folge = probe.sicherheit < SICHER_GELESEN && probe.andereBesser ? bisher + 1 : 0;
  return folge >= SEITEN_BIS_ZUM_WECHSEL ? { folge: 0, wechseln: true } : { folge, wechseln: false };
}
