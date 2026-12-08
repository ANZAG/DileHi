import type { Wort } from "./pdf";

/** Angaben zum Buch, wie sie sich aus Titelseite, Impressum oder Katalog ergeben. */
export interface Buchangaben {
  titel?: string;
  autor?: string;
  jahr?: string;
}

/** Eine gelesene Seite, so weit die Titelsuche sie braucht. */
export interface GeleseneSeite {
  text: string;
  woerter?: Wort[];
}

/** Trennt in einer Zeile, was weit auseinander steht. */
const ABSATZ = "\u0001";
const ohneAbsatz = (t: string) => t.split(ABSATZ).join(" ");

interface Zeile {
  woerter: Wort[];
  oben: number;
  unten: number;
  hoehe: number;
  text: string;
}

/** So viele Seiten vorne gehören höchstens zur Titelei (Einband, Schmutztitel, Frontispiz, Titel, Impressum). */
export const TITELEI_SEITEN = 8;
/** Auf so vielen Seiten wird die Brotschrift gemessen – die Titelei allein hat oft kaum Text. */
export const MASS_SEITEN = 16;
/** Die Titelzeile ist mindestens so viel grösser als die Brotschrift des Buches. */
const TITEL_GROESSER = 1.6;
/** Eine Titelseite trägt wenig Text; eine Textseite mit Kapitelüberschrift nicht. */
const TITELSEITE_HOECHSTENS_WOERTER = 90;
/** Unsicher gelesene Wörter (Verzierungen, Vignetten) bleiben aus dem Titel. */
const TITEL_MINDEST_SICHER = 45;

const median = (werte: number[]) => {
  if (werte.length === 0) return 0;
  const s = [...werte].sort((a, b) => a - b);
  return s[Math.floor(s.length / 2)];
};

const hatBuchstaben = (s: string) => /\p{L}/u.test(s);

/**
 * Die Schriftgrösse eines Wortes, unabhängig von seinen Buchstaben: Der
 * Rahmen eines Wortes mit Ober- und Unterlänge („nassauische“) ist höher
 * als der eines gleich grossen Wortes ohne Unterlänge („Das“), der eines
 * Wortes nur aus Mittellängen („in“) niedriger. Gemessen wird auf die Höhe
 * von Grossbuchstaben umgerechnet.
 */
function schriftgroesse(w: Wort): number {
  const hoehe = w.y1 - w.y0;
  const oben = /[\p{Lu}bdfhklt\dßſ]/u.test(w.text);
  const unten = /[gjpqyſ]/.test(w.text);
  if (oben && unten) return hoehe / 1.3;
  if (!oben && !unten) return hoehe * 1.4;
  return hoehe;
}

/** Verlag und Druckerei stehen auf der Titelseite oft gross, gehören aber nicht zum Titel. */
const VERLAG = /verlag|buchhandlung|druckerei|buchdruck|press\b|éditions?|publish/i;

/** „Guntram Müller-Schellenberg“: zwei bis vier Wörter mit grossem Anfangsbuchstaben. */
const IST_NAME = /^(?:(?:\p{Lu}[\p{L}'’-]*\.?|von|van|de|zu)\s+){1,3}\p{Lu}[\p{L}'’-]+$/u;
const hatZeichen = (s: string) => /[\p{L}\d]/u.test(s);

function zeilenBilden(woerter: Wort[]): Zeile[] {
  const brauchbar = woerter
    .filter((w) => w.y1 > w.y0 && hatZeichen(w.text) && (w.sicher ?? 100) >= TITEL_MINDEST_SICHER)
    .sort((a, b) => (a.y0 + a.y1) / 2 - (b.y0 + b.y1) / 2);
  const zeilen: Zeile[] = [];
  for (const w of brauchbar) {
    const mitte = (w.y0 + w.y1) / 2;
    const z = zeilen.find((x) => mitte > x.oben && mitte < x.unten);
    if (z) {
      z.woerter.push(w);
      z.oben = Math.min(z.oben, w.y0);
      z.unten = Math.max(z.unten, w.y1);
    } else {
      zeilen.push({ woerter: [w], oben: w.y0, unten: w.y1, hoehe: 0, text: "" });
    }
  }
  for (const z of zeilen) {
    z.woerter.sort((a, b) => a.x0 - b.x0);
    z.hoehe = median(z.woerter.map(schriftgroesse));
    // Weit auseinander stehende Wörter sind getrennte Angaben, etwa zwei
    // Verfasser nebeneinander.
    z.text = z.woerter
      .map((w, i) => (i === 0 ? "" : w.x0 - z.woerter[i - 1].x1 > z.hoehe * 2 ? ABSATZ : " ") + w.text)
      .join("");
  }
  return zeilen.sort((a, b) => a.oben - b.oben);
}

/** Zeilen zusammenfügen; ein Trennstrich am Zeilenende verbindet das Wort. */
function zusammenfuegen(teile: string[]): string {
  let aus = "";
  for (const t of teile) {
    if (/[-‐¬]$/.test(aus) && /^\p{Ll}/u.test(t)) aus = aus.slice(0, -1) + t;
    else aus = aus ? `${aus} ${t}` : t;
  }
  return aus
    .replace(/\s+([.,;:!?])/g, "$1")
    .replace(/^[^\p{L}\d„"«»]+|[^\p{L}\d.!?)"“»]+$/gu, "")
    .trim();
}

/** „von Karl Mustermann.“ → „Karl Mustermann“. */
const AUTOR_EINLEITUNG = /^(?:herausgegeben|hrsg\.?|bearbeitet|verfasst|geschrieben|übersetzt)?\s*(?:von|vom|by|par|de)\s+(.+)$/iu;

/**
 * Der Autor: Namen über dem Titel (so setzen viele Verlage mehrere
 * Verfasser), sonst „von …“ / „herausgegeben von …“ darunter.
 */
function autorAus(zeilen: Zeile[], titelVon: number, titelBis: number): string | undefined {
  const namen = zeilen.slice(0, titelVon)
    .flatMap((z) => z.text.split(ABSATZ))
    .map((t) => t.trim().replace(/[.,]$/, ""))
    .filter((t) => IST_NAME.test(t));
  if (namen.length > 0) return namen.join(", ");
  return autorNachVon(zeilen.slice(titelBis + 1));
}

function autorNachVon(zeilen: Zeile[]): string | undefined {
  for (let i = 0; i < zeilen.length; i++) {
    const t = ohneAbsatz(zeilen[i].text).trim();
    const treffer = AUTOR_EINLEITUNG.exec(t);
    const name = treffer ? treffer[1] : /^(?:von|by|par)\.?$/i.test(t) && zeilen[i + 1] ? ohneAbsatz(zeilen[i + 1].text) : undefined;
    if (!name) continue;
    const sauber = name
      .replace(/[.,;:]+$/, "")
      // Was nach dem Namen kommt, ist Stand oder Amt („Hauptmann im …“).
      .replace(/,\s.*$/, "")
      .trim();
    if (sauber.split(/\s+/).length <= 6 && hatBuchstaben(sauber)) return sauber;
  }
  return undefined;
}

/**
 * Titel, Autor und Jahr von der Titelseite lesen – ohne Katalog, nur aus
 * dem, was die Texterkennung auf den ersten Seiten fand. Die Titelseite
 * ist die Seite mit der grössten Schrift im Verhältnis zur Brotschrift
 * des Buches; der Titel sind die Zeilen in fast dieser Grösse.
 *
 * @param vorne Die gelesenen ersten Seiten in Buchreihenfolge. Titelseite
 *              kann nur eine der ersten `TITELEI_SEITEN` sein; die Seiten
 *              danach geben die Grösse der Brotschrift (bis `MASS_SEITEN`).
 * @returns Was sich sicher genug erkennen liess; leer, wenn keine Seite wie
 *          eine Titelseite aussieht.
 */
export function titelseiteLesen(vorne: GeleseneSeite[]): Buchangaben {
  const seiten = vorne.slice(0, MASS_SEITEN).map((s) => zeilenBilden(s.woerter ?? []));
  const brot = median(seiten.flat().map((z) => z.hoehe));
  if (!brot) return {};
  let beste: { zeilen: Zeile[]; groesste: number; nr: number } | null = null;
  for (const [nr, zeilen] of seiten.slice(0, TITELEI_SEITEN).entries()) {
    const woerter = zeilen.reduce((n, z) => n + z.woerter.length, 0);
    if (zeilen.length === 0 || woerter > TITELSEITE_HOECHSTENS_WOERTER) continue;
    const groesste = Math.max(...zeilen.filter(titelTauglich).map((z) => z.hoehe), 0);
    if (groesste >= brot * TITEL_GROESSER && (!beste || groesste > beste.groesste)) beste = { zeilen, groesste, nr };
  }
  if (!beste) return {};
  const { zeilen, groesste } = beste;
  const gross = (z: Zeile) => z.hoehe >= groesste * 0.7 && !VERLAG.test(z.text);
  const kern = zeilen.findIndex((z) => z.hoehe === groesste && titelTauglich(z));
  let von = kern, bis = kern;
  while (von > 0 && gross(zeilen[von - 1])) von--;
  while (bis < zeilen.length - 1 && gross(zeilen[bis + 1])) bis++;
  const titel = zusammenfuegen(zeilen.slice(von, bis + 1).map((z) => ohneAbsatz(z.text)));
  const autor = autorAus(zeilen, von, bis);
  // Das Erscheinungsjahr steht unten auf der Titelseite beim Verlagsort,
  // bei neueren Büchern erst im Impressum auf der Rückseite.
  const jahre = zeilen.slice(bis + 1).flatMap((z) => [...z.text.matchAll(/\b(1[4-9]\d\d|20[0-4]\d)\b/g)].map((m) => m[1]));
  if (jahre.length === 0) {
    const impressum = vorne.slice(beste.nr + 1, beste.nr + 3).map((x) => x.text).join("\n");
    const copyright = /(?:©|\(c\)|copyright)\s*(?:by\s+)?(?:[^\n\d]{0,40})?(1[4-9]\d\d|20[0-4]\d)/i.exec(impressum);
    if (copyright) jahre.push(copyright[1]);
  }
  return {
    ...(titel.length >= 3 ? { titel } : {}),
    ...(autor ? { autor } : {}),
    ...(jahre.length ? { jahr: jahre[jahre.length - 1] } : {}),
  };
}

function titelTauglich(z: Zeile): boolean {
  return z.text.replace(/[^\p{L}]/gu, "").length >= 3 && !VERLAG.test(z.text);
}

function isbnGueltig(ziffern: string): boolean {
  if (ziffern.length === 10) {
    let s = 0;
    for (let i = 0; i < 10; i++) s += (ziffern[i] === "X" ? 10 : Number(ziffern[i])) * (10 - i);
    return s % 11 === 0;
  }
  if (ziffern.length === 13 && /^\d{13}$/.test(ziffern)) {
    let s = 0;
    for (let i = 0; i < 13; i++) s += Number(ziffern[i]) * (i % 2 ? 3 : 1);
    return s % 10 === 0;
  }
  return false;
}

/**
 * Die ISBN aus dem Text des Impressums. Nur Nummern mit stimmender
 * Prüfziffer – die Texterkennung verliest Ziffern gern, und eine falsche
 * Nummer fände im Katalog ein fremdes Buch.
 *
 * @returns Die ISBN ohne Striche (13 Stellen bevorzugt) oder `null`.
 */
export function isbnFinden(text: string): string | null {
  const gefunden: string[] = [];
  for (const m of text.matchAll(/ISBN(?:-1[03])?\s*:?\s*([0-9][0-9\s‐-]{8,20}[0-9Xx])/g)) {
    const ziffern = m[1].replace(/[\s‐-]/g, "").toUpperCase();
    for (const lang of [13, 10]) {
      const kandidat = ziffern.slice(0, lang);
      if (kandidat.length === lang && isbnGueltig(kandidat)) { gefunden.push(kandidat); break; }
    }
  }
  return gefunden.find((x) => x.length === 13) ?? gefunden[0] ?? null;
}

/**
 * Angaben zusammenführen: Der Katalog (über die ISBN) ist verlässlicher
 * als die eigene Lesung der Titelseite, die füllt nur Lücken.
 */
export function angabenVereinen(katalog: Buchangaben | null, titelseite: Buchangaben): Buchangaben {
  return {
    titel: katalog?.titel || titelseite.titel,
    autor: katalog?.autor || titelseite.autor,
    jahr: katalog?.jahr || titelseite.jahr,
  };
}
