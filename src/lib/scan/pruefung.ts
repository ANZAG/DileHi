import { SCHAERFE_GRENZE, SCHAERFE_GRENZE_BILD, type Befund } from "./aufbereitung";

/**
 * Qualitätsprüfung je Seite, vor dem PDF: gut, leer oder „prüfen“ – mit
 * Gründen, damit man weiss, ob man neu aufnehmen sollte.
 *
 * - unscharf: Auf Textseiten liest die Texterkennung kaum ein Wort sicher
 *   (`lesbarkeit`); solange sie nicht gelesen hat, und auf Bildseiten
 *   (Tafeln, Karten), entscheidet die Schärfe des Bildes, auf Bildseiten an
 *   den schärfsten Stellen (Bildunterschrift, Konturen) mit eigener Grenze.
 * - Text unsicher: Sicherheit der Erkennung unter 70 %.
 * - wenig Text erkannt: Die Seite zeigt deutlich Zeilen, gelesen wurde
 *   aber kaum etwas.
 */

export interface Pruefung {
  art: "gut" | "leer" | "pruefen";
  gruende: string[];
  /** Eine Seite mit Text (sonst Karte, Abbildung, Einband: Sicherheit zählt nicht). */
  textseite: boolean;
}

export interface Lesung {
  sicherheit: number;
  woerter: number;
}

/** Ab dieser Zeilenstärke ist es eine Textseite (Karten < 1, Text > 4). */
const TEXTSEITE = 2;

/**
 * Wörter je Anteil Tinte, unter denen eine Seite als schlecht gelesen gilt.
 * Eine volle Textseite liefert etwa 1700–2400 Wörter je Anteil Tinte,
 * Titelei in grosser Schrift oder mit Signet etwa 700–1200. Erst deutlich
 * darunter fehlt Text, der da ist.
 */
const WOERTER_JE_TINTE = 400;

export function seitePruefen(befund: Befund | undefined, lesung: Lesung | undefined): Pruefung {
  if (befund?.leer && (!lesung || lesung.woerter < 10)) return { art: "leer", gruende: [], textseite: false };
  const gruende: string[] = [];
  // Eine Bildseite (Einband, Tafel, Foto) ist keine Textseite, auch wenn ihr
  // Titel in Zeilen steht – sonst hiesse es am Einband „wenig Text erkannt“.
  const textseite = befund ? !befund.dunkel && !befund.bildseite && befund.zeilen >= TEXTSEITE : (lesung?.woerter ?? 0) >= 30;
  if (befund && !befund.dunkel && !befund.leer && (befund.schaerfeFelder ?? 99) >= 20) {
    const bildseite = befund.bildseite === true;
    // Aufnahmen ohne `schaerfeBild` haben für Bildseiten keinen brauchbaren
    // Wert – dort keine Warnung.
    const unscharf = bildseite
      ? befund.schaerfeBild !== undefined && befund.schaerfeBild < SCHAERFE_GRENZE_BILD
      : textseite && (befund.lesbarkeit === undefined ? befund.schaerfe < SCHAERFE_GRENZE : befund.lesbarkeit !== null && befund.lesbarkeit < LESBAR_GRENZE);
    if (unscharf) gruende.push("unscharf");
  }
  if (lesung && textseite) {
    // Titelseite, Widmung, Verlagsseite: wenige Zeilen, also wenige Wörter.
    // Gemessen an der Tinte auf der Seite ist das kein Fehler.
    const erwartet = befund ? befund.tinte * WOERTER_JE_TINTE : Infinity;
    if (lesung.woerter < 40 && lesung.woerter < erwartet) gruende.push("wenig Text erkannt");
    else if (lesung.sicherheit < 70) gruende.push(`Text unsicher (${Math.round(lesung.sicherheit)} %)`);
  }
  return { art: gruende.length ? "pruefen" : "gut", gruende, textseite };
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

/**
 * Lesbarkeit, wenn die Erkennung auf der ganzen Seite kaum Wörter fand
 * (`lesbarkeit` ist dann `null`): Steht viel Tinte auf der Seite, ist sie
 * so verwackelt, dass nichts mehr zu lesen ist – sonst ist es eine kurze
 * Seite (Widmung, Kapitelende), über die sich nichts sagen lässt.
 *
 * @param woerter Gefundene Wörter (`zaehltFuerLesbarkeit`) auf der ganzen Seite.
 * @param tinte   Anteil der Tinte (Befund).
 */
export function lesbarkeitOhneText(woerter: number, tinte: number): number | null {
  return woerter < tinte * WOERTER_JE_TINTE ? 0 : null;
}

/** Zusammenfassung: wie viele gut, leer, zu prüfen. */
export function pruefungZaehlen(liste: Pruefung[]): { gut: number; leer: number; pruefen: number } {
  const z = { gut: 0, leer: 0, pruefen: 0 };
  for (const p of liste) z[p.art]++;
  return z;
}

/**
 * Prüfung aus Befund und Stand der Texterkennung: null, solange die Seite
 * weder ganz gelesen noch auf Schärfe gelesen ist.
 */
export function pruefungFuer(
  befund: Befund | undefined,
  stand: { zustand: string; sicherheit?: number; woerter?: number } | undefined
): Pruefung | null {
  if (stand?.zustand !== "fertig") return befund?.lesbarkeit !== undefined ? seitePruefen(befund, undefined) : null;
  return seitePruefen(befund, { sicherheit: stand.sicherheit ?? 0, woerter: stand.woerter ?? 0 });
}
