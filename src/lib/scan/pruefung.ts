import { LEER_TINTE, SCHAERFE_GRENZE_BILD, TEXTSEITE_ZEILEN, type Befund } from "./aufbereitung";

/**
 * Prüfung je Seite gleich nach der Aufnahme: gut, leer oder „prüfen“, weil
 * sie unscharf ist. Auf Textseiten entscheidet die Lesbarkeit der zwei
 * gelesenen Streifen (`schaerfeLesen`), auf allen anderen (Tafeln, Karten) die
 * Schärfe des Bildes an den schärfsten Stellen (Bildunterschrift, Konturen).
 *
 * Gründe aus dem gelesenen Text der ganzen Seite gibt es hier nicht: Den
 * Text liest nach dem Hochladen der Server, auf welchem Gerät auch immer
 * fotografiert wurde, und prüft dabei jede Seite noch einmal ganz
 * (source_page_checks). So zeigen Handy und Rechner dasselbe.
 */

export interface Pruefung {
  art: "gut" | "leer" | "pruefen";
  gruende: string[];
  /** Eine Seite mit Text (sonst Karte, Abbildung, Einband: Sicherheit zählt nicht). */
  textseite: boolean;
}

/**
 * Wörter je Anteil Tinte, unter denen eine Seite als schlecht gelesen gilt.
 * Eine volle Textseite liefert etwa 1700–2400 Wörter je Anteil Tinte,
 * Titelei in grosser Schrift oder mit Signet etwa 700–1200. Erst deutlich
 * darunter fehlt Text, der da ist.
 */
const WOERTER_JE_TINTE = 400;

export function seitePruefen(befund: Befund): Pruefung {
  if (befund.leer) return { art: "leer", gruende: [], textseite: false };
  // Eine Bildseite (Einband, Tafel, Foto) ist keine Textseite, auch wenn ihr
  // Titel in Zeilen steht.
  const textseite = !befund.dunkel && !befund.bildseite && (befund.textzeilen ?? befund.zeilen >= TEXTSEITE_ZEILEN);
  let unscharf = false;
  if (!befund.dunkel && (befund.schaerfeFelder ?? 99) >= 20) {
    // Zeilen ohne Tinte: Die Schrift ist zu Grau verwischt, da findet auch
    // die Texterkennung nichts mehr, woran sie es merken könnte.
    const verwischt = textseite && befund.tinte < LEER_TINTE;
    // Aufnahmen ohne `schaerfeBild` haben für Bildseiten keinen brauchbaren
    // Wert. Textseiten ohne Lesbarkeit (sehr alte Aufnahmen) bekommen keine
    // Warnung: Die Bildschärfe allein übersah dort die meisten verwackelten
    // Seiten und schlug bei kleiner Schrift falsch an.
    unscharf = !textseite || verwischt
      ? befund.schaerfeBild !== undefined && befund.schaerfeBild < SCHAERFE_GRENZE_BILD
      : befund.lesbarkeit != null && befund.lesbarkeit < LESBAR_GRENZE;
  }
  return unscharf ? { art: "pruefen", gruende: ["unscharf"], textseite } : { art: "gut", gruende: [], textseite };
}

/** Ein Wort aus mindestens drei Zeichen mit Buchstaben (siehe `lesbarkeit`). */
export const zaehltFuerLesbarkeit = (w: { text: string }) => w.text.trim().length >= 3 && /\p{L}/u.test(w.text);

/**
 * Lesbarkeit einer Seite aus der Texterkennung: das Mittel der Sicherheit
 * über die Wörter aus mindestens drei Zeichen mit Buchstaben. Kurze Wörter,
 * Ziffern und Satzzeichen liest Tesseract auch auf scharfen Seiten unsicher.
 *
 * Die Bildmessung der App (`schaerfeMessen`) hängt an Schriftgrösse und
 * Rauschen und übersah an einem ganzen Band zwei Drittel der verwackelten
 * Seiten; die Erkennung merkt jede verschmierte Zeile.
 *
 * @returns 0–100, oder `null` bei weniger als 15 solchen Wörtern
 *          (Bildseite, Leerseite, Kapitelanfang): Dort sagt sie nichts.
 */
export function lesbarkeit(woerter: { text: string; sicherheit: number }[]): number | null {
  const werte = woerter.filter(zaehltFuerLesbarkeit).map((w) => w.sicherheit);
  if (werte.length < 15) return null;
  return werte.reduce((a, b) => a + b, 0) / werte.length;
}

/**
 * Unter dieser Lesbarkeit ist eine Seite unscharf. Gemessen an einem Band
 * mit 748 Handyfotos: scharfe Seiten 51–90, verwackelte 11–47. Dicht
 * gesetzte Register mit vielen Abkürzungen liegen knapp darüber.
 */
export const LESBAR_GRENZE = 45;

/**
 * Ab dieser Lesbarkeit gilt ein quer gelesener Streifen als echter Quertext
 * (gedruckte Tabelle). Darunter liest Tesseract auch aus verwackeltem,
 * aufrechtem Text quer gelegentlich Bruchstücke mit mittlerer Sicherheit.
 */
const QUER_SICHER = 70;

/**
 * Lesbarkeit einer Seite aus den gelesenen Streifen: der schlechtere
 * Streifen zählt, denn verwackelt ist oft nur die obere oder untere Hälfte.
 * Liest sich die Seite aufrecht schlecht, quer aber klar, ist es eine quer
 * gedruckte Tabelle – dann gilt quer.
 *
 * @param aufrecht Lesbarkeit je Streifen, `null` bei zu wenig Wörtern.
 * @param quer     Dieselben Streifen um 90° und um 270° gedreht, falls gelesen.
 */
export function streifenLesbarkeit(aufrecht: (number | null)[], quer: (number | null)[][] = []): number | null {
  const schlechteste = (werte: (number | null)[]) => {
    const da = werte.filter((w): w is number => w !== null);
    return da.length ? Math.min(...da) : null;
  };
  const wert = schlechteste(aufrecht);
  if (wert === null || wert >= LESBAR_GRENZE) return wert;
  for (const werte of quer) {
    const da = werte.filter((w): w is number => w !== null);
    if (da.length && Math.max(...da) >= QUER_SICHER && Math.min(...da) >= LESBAR_GRENZE) return Math.min(...da);
  }
  return wert;
}

/** So viele Wörter braucht es, damit ihre Sicherheit auch auf einer kurzen Seite etwas sagt. */
const KURZ_WOERTER = 4;

/** Wie `lesbarkeit`, aber schon ab wenigen Wörtern. */
export function sicherheitKurz(woerter: { text: string; sicherheit: number }[]): number | null {
  const werte = woerter.filter(zaehltFuerLesbarkeit).map((w) => w.sicherheit);
  return werte.length < KURZ_WOERTER ? null : werte.reduce((a, b) => a + b, 0) / werte.length;
}

/**
 * Lesbarkeit, wenn die Erkennung auf der ganzen Seite kaum Wörter fand
 * (`lesbarkeit` ist dann `null`): Steht viel Tinte auf der Seite, ist sie
 * so verwackelt, dass nichts mehr zu lesen ist. Auch die wenigen Wörter
 * verraten es: Eine kurze Seite (Widmung, Kapitelende) liest sich sicher,
 * aus verwackeltem Text kommen nur unsichere Bruchstücke.
 *
 * @param woerter Gefundene Wörter auf der ganzen Seite.
 * @param tinte   Anteil der Tinte (Befund).
 */
export function lesbarkeitOhneText(woerter: { text: string; sicherheit: number }[], tinte: number): number | null {
  if (woerter.filter(zaehltFuerLesbarkeit).length < tinte * WOERTER_JE_TINTE) return 0;
  const sicherheit = sicherheitKurz(woerter);
  return sicherheit !== null && sicherheit < LESBAR_GRENZE ? sicherheit : null;
}

/** Prüfung einer Seite; null bei Seiten ohne Befund (nur Bilder von aussen, sehr alte Aufnahmen). */
export const pruefungFuer = (befund: Befund | undefined): Pruefung | null => (befund ? seitePruefen(befund) : null);
