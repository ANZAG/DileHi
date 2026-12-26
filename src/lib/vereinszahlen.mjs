/**
 * Zahlen des Vereins, die im Seitentext als Platzhalter stehen:
 * `{{mitglieder}}` und `{{beitrag}}`.
 *
 * Wer eine Seite schreibt, setzt den Platzhalter; beim Anzeigen steht dort der
 * aktuelle Wert aus dem Mitgliederbereich. So veraltet die Zahl auf der
 * Website nicht, wenn jemand eintritt oder der Beitrag sich ändert.
 *
 * Genutzt in der Anwendung und beim Bauen des Vorab-HTML (scripts/vorabzug.mjs),
 * damit beide dieselben Zahlen zeigen. Deshalb schlichtes JavaScript ohne
 * Abhängigkeiten; die Typen stehen in vereinszahlen.d.mts.
 */

const GEBIET = { de: "de-DE", en: "en-GB", fr: "fr-FR" };

/**
 * Die Werte der Platzhalter, so geschrieben, wie man sie in der Sprache liest.
 *
 * @param zahlen  Antwort von `public_site_figures` (members, contribution).
 * @param sprache Sprache der Seite; ohne Angabe Deutsch.
 * @returns Nur die Platzhalter, für die es einen Wert gibt.
 */
export function platzhalterWerte(zahlen, sprache = "de") {
  const gebiet = GEBIET[sprache] ?? GEBIET.de;
  const werte = {};
  const mitglieder = Number(zahlen?.members);
  if (Number.isFinite(mitglieder) && mitglieder > 0) {
    werte.mitglieder = new Intl.NumberFormat(gebiet).format(mitglieder);
  }
  const beitrag = Number(zahlen?.contribution);
  // null heisst: kein fester Beitrag (Umlage oder gar keiner). Number(null)
  // wäre 0 – und „0 €“ auf der Website falsch.
  if (zahlen?.contribution != null && Number.isFinite(beitrag) && beitrag > 0) {
    werte.beitrag = new Intl.NumberFormat(gebiet, {
      style: "currency",
      currency: "EUR",
      minimumFractionDigits: Number.isInteger(beitrag) ? 0 : 2,
    }).format(beitrag);
  }
  return werte;
}

const MUSTER = /\{\{\s*(\w+)\s*\}\}/g;

function ersetzen(wert, werte) {
  if (typeof wert === "string") {
    return wert.replace(MUSTER, (ganz, name) => (Object.hasOwn(werte, name) ? werte[name] : ganz));
  }
  if (Array.isArray(wert)) return wert.map((w) => ersetzen(w, werte));
  if (wert && typeof wert === "object") {
    return Object.fromEntries(Object.entries(wert).map(([k, w]) => [k, ersetzen(w, werte)]));
  }
  return wert;
}

/**
 * Setzt die Werte in alle Texte einer Seite ein, in jedem Baustein.
 *
 * Ein Platzhalter ohne Wert bleibt stehen: Fehlt eine Zahl, fällt das so eher
 * auf als eine Lücke mitten im Satz.
 *
 * @param inhalt Seiteninhalt oder ein einzelner Text.
 * @param werte  Aus `platzhalterWerte`.
 */
export function platzhalterEinsetzen(inhalt, werte) {
  if (!werte || Object.keys(werte).length === 0) return inhalt;
  return ersetzen(inhalt, werte);
}

/** Welche Platzhalter in einem Inhalt noch offen sind – für die Warnung beim Bauen. */
export function offenePlatzhalter(inhalt) {
  const namen = new Set();
  for (const treffer of JSON.stringify(inhalt ?? "").matchAll(MUSTER)) namen.add(treffer[1]);
  return [...namen];
}
