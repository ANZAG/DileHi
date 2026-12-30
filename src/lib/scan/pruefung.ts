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

/** In so viele Spalten nebeneinander wird eine Seite geteilt, um einseitige Unschärfe zu finden. */
const SPALTEN = 4;
/** Eine Spalte unter dieser Lesbarkeit ist verwackelt … */
const SPALTE_UNLESBAR = 50;
/** … ab so vielen Wörtern … */
const SPALTE_WOERTER = 25;
/** … und auf einer vollen Textseite schon unter diesem Wert: So viele Wörter schwanken kaum noch zufällig. */
const SPALTE_SCHLECHT = 62;
const SPALTE_VOLL = 50;
/** So gut muss die beste Spalte sein. Sonst ist die Seite als ganze schwierig (Handschrift, Tabelle), nicht einseitig verwackelt. */
const SPALTE_GUT = 60;

/** Ein gelesenes Wort und seine Mitte in der Breite, in beliebiger Einheit. */
export interface WortMitMitte { text: string; sicherheit: number; mitte: number }

/**
 * Findet eine Seite, die nur links oder rechts verwackelt ist: Dreht sich
 * das Handy beim Auslösen, bleibt eine Seite des Blattes scharf und die
 * andere verwischt. Über die ganze Zeile gemittelt fällt das nicht auf.
 *
 * Gemessen an 528 Seiten eines Bandes: verwackelte Spalten 37–59, die
 * schlechteste Spalte scharfer Textseiten 70 und mehr.
 *
 * @returns Eine Lesbarkeit unter `LESBAR_GRENZE`, oder `null`, wenn die Seite gleichmässig scharf ist.
 */
export function einseitigUnscharf(woerter: WortMitMitte[]): number | null {
  const gezaehlt = woerter.filter(zaehltFuerLesbarkeit).sort((a, b) => a.mitte - b.mitte);
  if (gezaehlt.length < SPALTE_WOERTER) return null;
  // Einzelne Randzahlen und Schmutz sollen die Spalten nicht verschieben.
  const links = gezaehlt[Math.floor(gezaehlt.length * 0.02)].mitte, rechts = gezaehlt[Math.floor(gezaehlt.length * 0.98)].mitte;
  const spalten: number[][] = Array.from({ length: SPALTEN }, () => []);
  for (const w of gezaehlt) {
    const i = Math.floor(((w.mitte - links) / (rechts - links || 1)) * SPALTEN);
    spalten[Math.max(0, Math.min(SPALTEN - 1, i))].push(w.sicherheit);
  }
  const werte = spalten.filter((s) => s.length >= SPALTE_WOERTER)
    .map((s) => ({ zahl: s.length, wert: s.reduce((a, b) => a + b, 0) / s.length }));
  if (!werte.length || Math.max(...werte.map((s) => s.wert)) < SPALTE_GUT) return null;
  const verwackelt = werte.filter((s) => s.wert < (s.zahl >= SPALTE_VOLL ? SPALTE_SCHLECHT : SPALTE_UNLESBAR)).map((s) => s.wert);
  return verwackelt.length ? Math.min(LESBAR_GRENZE - 1, ...verwackelt) : null;
}

/** Ab dieser Sicherheit ist ein Wort richtig gelesen, nicht geraten. */
const WORT_KLAR = 80;
/** Ab dieser Sicherheit stimmt ein Wort meist, einzelne Buchstaben können falsch sein. */
export const WORT_RECHT_SICHER = 60;
/** So viele klare Wörter beweisen, dass eine Seite mit wenig Text scharf ist … */
const KLAR_MIN = 5;
/** … wenn sie mindestens diesen Anteil der gefundenen Wörter ausmachen … */
const KLAR_ANTEIL = 0.3;
/** … und die Seite höchstens so viele hat: Auf einer verwackelten Textseite bleiben immer ein paar Wörter klar. */
const WENIG_TEXT = 60;

/** Schärfe, die keine verwackelte Seite erreicht. Gemessen: völlig unlesbar bis 3900, Strichzeichnungen ab 4600. */
const KANTEN_SCHARF = 4300;

/** Die richtig gelesenen Wörter: aus mindestens drei Buchstaben oder zwei Ziffern. */
const klareWoerter = <T extends { text: string; sicherheit: number }>(woerter: T[]) =>
  woerter.filter((w) => w.sicherheit >= WORT_KLAR && /^\P{L}*\p{L}{3,}\P{L}*$|^\d{2,}$/u.test(w.text.trim()));

/**
 * Ist eine Seite mit wenig Text sicher scharf? Neben Zeichnungen, in
 * Tabellen und Zahlenlisten hält die Erkennung Linien und Ziffern für
 * unsichere Wörter; das drückt die Lesbarkeit, obwohl die Unterschrift
 * gestochen scharf ist. Auf einer verwackelten Seite ist kein Wort klar.
 *
 * @param woerter  Gefundene Wörter auf der ganzen Seite.
 * @param schaerfe Schärfe der Textfelder (Befund). Sind die Kanten gestochen
 *                 scharf, darf es auch viel Text sein, etwa eine volle Tabelle.
 */
export function klarLesbar(woerter: { text: string; sicherheit: number }[], schaerfe = 0): boolean {
  const alle = woerter.filter(zaehltFuerLesbarkeit).length, klar = klareWoerter(woerter).length;
  return (alle < WENIG_TEXT || schaerfe >= KANTEN_SCHARF) && klar >= KLAR_MIN && klar >= alle * KLAR_ANTEIL;
}

/** Ein gelesenes Wort und ob es waagrecht steht (breiter als hoch). */
export interface WortMitLage { text: string; sicherheit: number; waagrecht: boolean }

/** So viele klare Wörter müssen gedreht waagrecht stehen … */
const QUER_MIN = 6;
/** … und so viel mal mehr als ungedreht. */
const QUER_FAKTOR = 3;

/** Zahl der klaren Wörter, die waagrecht stehen. */
export const klarWaagrecht = (woerter: WortMitLage[]) => klareWoerter(woerter).filter((w) => w.waagrecht && /\p{L}/u.test(w.text)).length;

/**
 * Steht aufrecht so wenig Text auf der Seite, dass sich quer mehr finden
 * könnte? Auf einer Tafel mit senkrechter Unterschrift liest die Erkennung
 * aufrecht nichts oder Bruchstücke aus dem Bild.
 */
export const kaumAufrechterText = (woerter: WortMitLage[]): boolean => klarWaagrecht(woerter) < QUER_MIN;

/** So viele klare Wörter machen eine Bildunterschrift aus. Falsch herum gelesen findet die Erkennung auf Tafeln höchstens eines. */
const UNTERSCHRIFT_MIN = 3;

/** So viel mal mehr klare Wörter als bisher muss die neue Lesung aufrecht finden: Eine kurze Textseite soll bleiben, wie sie gelesen ist. */
const UNTERSCHRIFT_FAKTOR = 1.5;

/**
 * Welche Lesung einer Tafel zeigt ihre Unterschrift? Es zählen die klaren
 * Wörter, die waagrecht stehen.
 *
 * @param bisher   Die Tafel, wie eine Textseite gelesen.
 * @param lesungen Dieselbe Tafel in mehreren Drehungen gelesen, zuerst aufrecht.
 * @returns Die Stelle in `lesungen`, oder -1, wenn es bei `bisher` bleibt.
 */
export function unterschriftIn(bisher: WortMitLage[], lesungen: WortMitLage[][]): number {
  const klar = lesungen.map(klarWaagrecht);
  const beste = klar.indexOf(Math.max(...klar));
  const mindestens = beste === 0
    ? UNTERSCHRIFT_FAKTOR * klarWaagrecht(bisher)
    : QUER_FAKTOR * Math.max(klarWaagrecht(bisher), klar[0]);
  return klar[beste] >= Math.max(UNTERSCHRIFT_MIN, mindestens) ? beste : -1;
}

/**
 * Die sicher gelesenen Zeilen einer Tafel: Das Bild macht aus dem Rest der
 * Lesung Zeichenmüll, die Unterschrift ist trotzdem richtig gelesen.
 *
 * @returns Die Zeilen, in denen mindestens jedes dritte Wort stimmt und eines
 *          klar ist oder zwei recht sicher sind, oder "", wenn auf der ganzen
 *          Seite zu wenige Wörter klar sind.
 */
export function klareZeilen(text: string, woerter: { text: string; sicherheit: number }[]): string {
  const klar = klareWoerter(woerter).filter((w) => /\p{L}/u.test(w.text)).map((w) => w.text.trim());
  if (klar.length < UNTERSCHRIFT_MIN) return "";
  const rechtSicher = woerter.filter((w) => w.sicherheit >= WORT_RECHT_SICHER).map((w) => w.text.trim());
  return text.split("\n").filter((zeile) => {
    const zaehlende = zeile.split(/\s+/).filter((t) => zaehltFuerLesbarkeit({ text: t }));
    const sicher = zaehlende.filter((t) => rechtSicher.includes(t)).length;
    return sicher >= zaehlende.length / 3 && (sicher >= 2 || zaehlende.some((t) => klar.includes(t)));
  }).join("\n");
}

/**
 * Ist eine Seite quer gedruckt? Tesseract findet auch senkrechte Zeilen;
 * deshalb zählen nur klare Wörter, die waagrecht stehen. Nötig für Tabellen
 * mit Gitter, deren Linien die Messung am Bild (`textLage`) stören.
 */
export function querGedruckt(aufrecht: WortMitLage[], gedreht: WortMitLage[]): boolean {
  const klar = klarWaagrecht(gedreht);
  return klar >= QUER_MIN && klar > QUER_FAKTOR * klarWaagrecht(aufrecht);
}

/** Stehen die klaren Wörter überwiegend waagrecht? Ohne klare Wörter: ja. */
export function stehtWaagrecht(woerter: WortMitLage[]): boolean {
  const klar = klareWoerter(woerter).filter((w) => /\p{L}/u.test(w.text));
  return klarWaagrecht(woerter) >= klar.length / 2;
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
 * aus verwackeltem Text kommen nur unsichere Bruchstücke. Sind die Kanten
 * gestochen scharf, ist es eine Zeichnung, in der die Erkennung nichts fand.
 *
 * @param woerter  Gefundene Wörter auf der ganzen Seite.
 * @param tinte    Anteil der Tinte (Befund).
 * @param schaerfe Schärfe der Textfelder (Befund).
 */
export function lesbarkeitOhneText(woerter: { text: string; sicherheit: number }[], tinte: number, schaerfe: number): number | null {
  if (schaerfe >= KANTEN_SCHARF) return null;
  if (woerter.filter(zaehltFuerLesbarkeit).length < tinte * WOERTER_JE_TINTE) return 0;
  const sicherheit = sicherheitKurz(woerter);
  return sicherheit !== null && sicherheit < LESBAR_GRENZE ? sicherheit : null;
}

/** Prüfung einer Seite; null bei Seiten ohne Befund (nur Bilder von aussen, sehr alte Aufnahmen). */
export const pruefungFuer = (befund: Befund | undefined): Pruefung | null => (befund ? seitePruefen(befund) : null);
