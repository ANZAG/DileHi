// Schreibt die öffentlichen Vereinsangaben in die gebaute index.html.
//
// Sonst zeigt die Anwendung bis zur ersten Antwort die Vorgaben („Verein",
// Orange, nur die Startseite im Menü) – auf einer langsamen Leitung
// sekundenlang. Der Bau holt einmal ab, was die Seite ohnehin öffentlich
// abfragt (public_branding und das Menü), und legt es als `window.__VORAB` vor
// das Programm. Siehe src/lib/vorabzug.ts.
//
// Titel und Beschreibung der index.html bekommen den Namen des Vereins – das
// sehen Suchmaschinen und geteilte Links, bevor die Anwendung läuft.
//
// Für jede veröffentlichte Seite entsteht fertiges HTML mit ihrem Text
// (scripts/vorabSeiten.mjs erklärt, warum), je Sprache unter _vorab/en/ bzw.
// _vorab/fr/, dazu die Serverregeln: welche Adresse es gibt, welche nicht
// (404), und welche Schreibweise der Domain die richtige ist.
//
// Fehlt die Adresse der Datenbank oder antwortet sie nicht, bleibt die
// index.html unverändert und der Bau scheitert nicht. Ohne Seitenliste gibt es
// kein 404 – sonst sagte der Server zu jeder Seite „gibt es nicht".

import { appendFileSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import {
  MANIFEST_DATEI, QUELLE_KONTAKT, QUELLE_SEITE,
  apacheHauptadresse, apacheSeiten, bildAdressen, dateiVon, fehlerDokument, hauptadressePruefen,
  kontaktDokument, mitModulVorladen, mitVorab, mitVorverbindung, redirectsSeiten, seiteInSprache, seitenDokument,
  seitenStand, shellDokument, sichererSlug, speicherAdresse, sprachstand,
} from "./vorabSeiten.mjs";
import { mitSymbol, symbolAus } from "./vorabSymbol.mjs";
import { LISTE_DATEI, STAND_DATEI, geaenderteAdressen, onlineStand, pruefsumme, schluesselVon } from "./indexnow.mjs";
import { basisVon, pfadVon } from "../src/lib/auffindbarkeit.mjs";
import { auftritteEinsetzen } from "../src/lib/auftritte.mjs";
import { sprachPfad } from "../src/lib/sprachen.mjs";
import { offenePlatzhalter, platzhalterEinsetzen, platzhalterWerte } from "../src/lib/vereinszahlen.mjs";

const DIST = "dist";
const DATEI = `${DIST}/index.html`;
const url = process.env.VITE_SUPABASE_URL;
const schluessel = process.env.VITE_SUPABASE_PUBLISHABLE_KEY;

/** Die Platzhalter in public/.htaccess und public/_redirects. */
const MARKE_HAUPTADRESSE = "# __VORAB_HAUPTADRESSE__";
const MARKE_SEITEN = "# __VORAB_SEITEN__";

const bericht = [];

function melden(text) {
  console.log(`vorabzug: ${text}`);
  bericht.push(text);
}

/** Warnungen auch in die Zusammenfassung des Laufs auf GitHub. */
function warnen(text) {
  console.log(`vorabzug: ACHTUNG ${text}`);
  if (process.env.GITHUB_ACTIONS) console.log(`::warning::${text.replace(/\n/g, " ")}`);
  bericht.push(`**Achtung:** ${text}`);
}

async function holen(pfad, init = {}) {
  const antwort = await fetch(`${url}/rest/v1/${pfad}`, {
    ...init,
    headers: { apikey: schluessel, Authorization: `Bearer ${schluessel}`, "Content-Type": "application/json", ...(init.headers ?? {}) },
    signal: AbortSignal.timeout(15000),
  });
  if (!antwort.ok) throw new Error(`${pfad}: ${antwort.status}`);
  return antwort.json();
}

function schreiben(datei, inhalt) {
  const ziel = path.join(DIST, datei);
  mkdirSync(path.dirname(ziel), { recursive: true });
  writeFileSync(ziel, inhalt);
}

/** Ersetzt einen Platzhalter in einer gebauten Datei, wenn es sie gibt. */
function einsetzen(datei, marke, text) {
  const ziel = path.join(DIST, datei);
  if (!existsSync(ziel)) return;
  const alt = readFileSync(ziel, "utf8");
  if (!alt.includes(marke)) {
    warnen(`${datei}: Platzhalter ${marke} fehlt – Regeln nicht eingesetzt.`);
    return;
  }
  // Samt Einrückung davor: Die eingesetzten Zeilen bringen ihre eigene mit.
  const zeile = new RegExp(`^[ \\t]*${marke.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}`, "m");
  writeFileSync(ziel, alt.replace(zeile, () => text));
}

/**
 * Vites Liste der Programmteile lesen und aus dem Build nehmen.
 *
 * Gebraucht wird sie nur hier, für die modulepreload-Zeilen der fertigen
 * Seiten. Auf dem Webspace hätte sie nichts verloren: Sie zählt jede
 * Quelldatei samt Programmteil auf. Deshalb weg damit, auch wenn danach
 * nichts abgeholt wird. Fehlt sie oder ist sie unlesbar, gibt es keine
 * Hinweise, und die Seiten laden ohne Vorladen.
 */
function manifestHolen() {
  const datei = path.join(DIST, MANIFEST_DATEI);
  let manifest = null;
  try {
    if (existsSync(datei)) manifest = JSON.parse(readFileSync(datei, "utf8"));
  } catch (e) {
    melden(`Liste der Programmteile unlesbar (${e.message}) – kein modulepreload.`);
  }
  try {
    rmSync(path.dirname(datei), { recursive: true, force: true });
  } catch { /* bleibt liegen; schadet nicht */ }
  return manifest;
}

/**
 * Legt das hochgeladene Symbol als feste Dateien in den Build.
 *
 * @returns Die Kopfzeilen dazu oder `null`, dann bleibt das vorgegebene Zeichen.
 */
async function symbolHolen(pfad) {
  const adresse = speicherAdresse(pfad, url);
  if (!adresse) return null;
  try {
    const antwort = await fetch(adresse, { signal: AbortSignal.timeout(15000) });
    if (!antwort.ok) throw new Error(String(antwort.status));
    const { dateien, links, kante } = symbolAus(Buffer.from(await antwort.arrayBuffer()), adresse);
    for (const [datei, inhalt] of Object.entries(dateien)) schreiben(datei, inhalt);
    melden(`Symbol: ${Object.keys(dateien).join(", ") || "Link auf das hochgeladene Bild"}.`);
    if (kante !== null && kante < 180) {
      warnen(`Das Symbol ist nur ${kante} Pixel gross (Verwaltung → Erscheinungsbild). Für Handy-Startbildschirme bleibt das vorgegebene Zeichen; ab 180 Pixeln, am besten 512, gilt das eigene überall.`);
    }
    return links;
  } catch (e) {
    warnen(`Symbol nicht übernommen (${e.message}) – im HTML steht das vorgegebene Zeichen.`);
    return null;
  }
}

async function main() {
  const manifest = manifestHolen();
  if (!url || !schluessel) {
    melden("keine Datenbankadresse im Bau – index.html bleibt, wie sie ist.");
    return;
  }
  let branding = null;
  let menue = null;
  let seiten = null;
  let bilder = null;
  try {
    const zeilen = await holen("rpc/public_branding", { method: "POST", body: "{}" });
    branding = Array.isArray(zeilen) ? zeilen[0] ?? null : null;
  } catch (e) {
    melden(`Vereinsangaben nicht erreichbar (${e.message}).`);
  }
  try {
    const zeilen = await holen("site_menu?select=*&is_visible=eq.true&order=sort_order");
    const ids = [...new Set(zeilen.map((z) => z.page_id).filter(Boolean))];
    const zuordnung = {};
    if (ids.length > 0) {
      for (const p of await holen(`site_pages?select=id,slug&id=in.(${ids.join(",")})`)) zuordnung[p.id] = `/${p.slug}`;
    }
    menue = { zeilen, seiten: zuordnung };
  } catch (e) {
    melden(`Menü nicht erreichbar (${e.message}).`);
  }
  try {
    seiten = await holen(
      "site_pages?select=id,slug,title,content,seo_title,seo_description,seo_type,noindex&is_published=eq.true&order=slug"
    );
    if (!Array.isArray(seiten)) seiten = null;
  } catch (e) {
    melden(`Seiten nicht erreichbar (${e.message}) – kein Vorab-HTML, kein 404.`);
  }
  // Die Termine, die der Baustein „Auftritte“ im Browser nachlädt – damit
  // das Vorab-HTML dieselbe Liste hat.
  let auftritte = [];
  if (seiten) {
    try {
      auftritte = await holen(
        "events?select=title,start_date,location,veranstalter,veranstalter_url"
        + `&is_public=eq.true&als_auftritt=eq.true&start_date=lte.${encodeURIComponent(new Date().toISOString())}`
        + "&order=start_date.desc&limit=200",
      );
    } catch (e) {
      melden(`Auftritte aus dem Kalender nicht erreichbar (${e.message}) – nur die von Hand eingetragenen.`);
    }
  }
  // Mitgliederzahl und Beitrag für die Platzhalter im Text – wie die
  // Anwendung sie einsetzt (src/daten/sprachen.ts).
  let zahlen = null;
  if (seiten) {
    try {
      const zeilen = await holen("rpc/public_site_figures", { method: "POST", body: "{}" });
      zahlen = Array.isArray(zeilen) ? zeilen[0] ?? null : null;
    } catch (e) {
      melden(`Vereinszahlen nicht erreichbar (${e.message}) – Platzhalter bleiben stehen.`);
    }
  }
  try {
    bilder = bildAdressen(await holen("site_images?select=*"), url);
  } catch (e) {
    melden(`Bildliste nicht erreichbar (${e.message}) – die Anwendung fragt sie wie bisher selbst ab.`);
  }
  // Die Übersetzungen. Scheitert die Abfrage – die Migration ist noch nicht
  // eingespielt, oder es gibt schlicht keine –, bleibt die Seite einsprachig.
  let sprachen = sprachstand([], [], []);
  if (seiten) {
    try {
      const uebersetzungen = await holen("site_page_translations?select=page_id,lang,title,content,seo_title,seo_description&content=not.is.null");
      let texte = [];
      try {
        texte = await holen("site_text_translations?select=kind,ref,lang,value");
      } catch (e) {
        melden(`Übersetzte Menüpunkte nicht erreichbar (${e.message}) – das Menü bleibt im Vorab-HTML deutsch.`);
      }
      sprachen = sprachstand(seiten, uebersetzungen, texte);
    } catch (e) {
      melden(`Übersetzungen nicht erreichbar (${e.message}) – nur Deutsch.`);
    }
  }
  if (!branding && !menue) {
    melden("nichts abgeholt – index.html bleibt, wie sie ist.");
    return;
  }

  // Die gebaute index.html ohne alles, was hier dazukommt. Jede Datei bekommt
  // ihren eigenen Vorabstand: die Seiten zusätzlich sich selbst.
  const symbol = await symbolHolen(branding?.favicon_path);
  const gebaut = mitVorverbindung(readFileSync(DATEI, "utf8"), url);
  const roh = symbol ? mitSymbol(gebaut, symbol) : gebaut;
  const gemeinsam = {
    branding, menue, ...(bilder ? { bilder } : {}), ...(symbol ? { symbol: branding.favicon_path } : {}),
    // Welche Sprachen es gibt und wie Menü und Rahmen in ihnen heissen – für
    // Sprachwahl und Menü, bevor die erste Abfrage beantwortet ist.
    ...(sprachen.aktiv.length ? { sprachen: sprachen.aktiv, texte: sprachen.texte } : {}),
  };
  const vorlage = mitVorab(roh, gemeinsam);

  // Die index.html bleibt die Hülle für die Adressen der Anwendung
  // (Anmeldung, Mitgliederbereich): Name und Vereinsbeschreibung, kein Text.
  writeFileSync(DATEI, shellDokument(vorlage, { marke: branding }));
  melden(`eingesetzt: ${branding?.org_name ? `„${branding.org_name}"` : "ohne Namen"}, ${menue ? `${menue.zeilen.length} Menüeinträge` : "ohne Menü"}.`);
  if (!branding?.seo_description?.trim()) {
    warnen("Keine SEO-Beschreibung des Vereins hinterlegt (Verwaltung → Erscheinungsbild). Bis dahin steht ein Satz aus Name, Ort und Untertitel da.");
  }

  // Ohne Vereinsangaben und Seitenliste ist alles Weitere geraten.
  if (!branding || !seiten) return;

  // Fertiges HTML je Seite.
  const vorlageSeite = shellDokument(vorlage, { marke: branding });
  const vereinsbild = speicherAdresse(branding.seo_image_path, url) || undefined;
  const basis = basisVon(branding);
  // Adresse → Prüfsumme der auffindbaren Seiten, für IndexNow.
  const stand = {};
  const festhalten = (slug, sprache, dokument, noindex = false) => {
    if (basis && !noindex) stand[`${basis}${sprachPfad(pfadVon(slug), sprache)}`] = pruefsumme(dokument);
    return dokument;
  };
  const fertig = [];
  // Je Sprache die Seiten mit eigener Datei – für die Serverregeln.
  const uebersetzt = Object.fromEntries(sprachen.aktiv.map((s) => [s, []]));
  const seitenDatei = (gespeichert, optionen) => {
    const seite = platzhalterEinsetzen(gespeichert, platzhalterWerte(zahlen, optionen.sprache));
    const offen = offenePlatzhalter(seite);
    if (offen.length) warnen(`Seite „${seite.slug}" (${optionen.sprache}): Platzhalter ohne Wert: ${offen.map((n) => `{{${n}}}`).join(", ")}.`);
    const eigene = shellDokument(mitVorab(roh, { ...gemeinsam, seite: seitenStand(seite, optionen) }), { marke: branding });
    // Nur ins HTML: Den Seitenstand bekommt die Anwendung so, wie sie ihn
    // selbst lädt – mit den Zahlen, ohne die Termine, die holt sie selbst.
    const mitKalender = { ...seite, content: auftritteEinsetzen(seite.content, auftritte) };
    const dokument = seitenDokument(mitModulVorladen(eigene, manifest, QUELLE_SEITE), {
      seite: mitKalender, marke: branding, menue, bilder, vereinsbild, ...optionen, texte: sprachen.texte[optionen.sprache],
    });
    return festhalten(seite.slug, optionen.sprache, dokument, seite.noindex);
  };
  for (const seite of seiten) {
    if (!sichererSlug(seite.slug)) {
      warnen(`Seite „${seite.slug}": Adresse mit Sonderzeichen – ohne Vorab-HTML. Ohne Umlaute und Leerzeichen benennen.`);
      continue;
    }
    if (seite.slug === "kontakt") continue; // die feste Kontaktseite hat Vorrang (src/App.tsx)
    const vorhanden = sprachen.aktiv.filter((s) => sprachen.seiten[s][seite.id]);
    schreiben(dateiVon(seite.slug), seitenDatei(seite, { sprache: "de", sprachen: vorhanden }));
    fertig.push(seite.slug);
    for (const s of vorhanden) {
      schreiben(dateiVon(seite.slug, s), seitenDatei(seiteInSprache(seite, sprachen.seiten[s][seite.id]), { sprache: s, sprachen: vorhanden }));
      uebersetzt[s].push(seite.slug);
    }
  }
  schreiben(dateiVon("kontakt"), festhalten("kontakt", "de", kontaktDokument(mitModulVorladen(vorlageSeite, manifest, QUELLE_KONTAKT), {
    marke: branding, menue, sprachen: sprachen.aktiv, vereinsbild,
  })));
  fertig.push("kontakt");
  for (const s of sprachen.aktiv) {
    schreiben(dateiVon("kontakt", s), festhalten("kontakt", s, kontaktDokument(mitModulVorladen(vorlageSeite, manifest, QUELLE_KONTAKT), {
      marke: branding, menue, sprache: s, sprachen: sprachen.aktiv, texte: sprachen.texte[s], vereinsbild,
    })));
    uebersetzt[s].push("kontakt");
  }
  // Auch die Fehlerseite zeigt SeiteAnzeigen (Sammelroute in src/App.tsx).
  schreiben("404.html", fehlerDokument(mitModulVorladen(vorlageSeite, manifest, QUELLE_SEITE), { marke: branding }));
  melden(`Vorab-HTML für ${fertig.length} Seiten: ${fertig.join(", ")}.`);
  for (const s of sprachen.aktiv) {
    const fehlt = fertig.filter((slug) => !uebersetzt[s].includes(slug));
    melden(`Sprache ${s}: ${uebersetzt[s].length} Seiten übersetzt${fehlt.length ? `, ${fehlt.length} nur deutsch (${fehlt.join(", ")})` : ""}.`);
  }

  // Seiten mit Sonderzeichen im Namen bekämen von den Regeln ein 404. Dann
  // lieber gar keins.
  const mit404 = seiten.every((s) => sichererSlug(s.slug));
  if (!mit404) warnen("Unbekannte Adressen bekommen weiter 200 statt 404, solange eine Seite Sonderzeichen in der Adresse hat.");
  einsetzen(".htaccess", MARKE_SEITEN, apacheSeiten(fertig, { mit404, sprachen: uebersetzt }));
  einsetzen("_redirects", MARKE_SEITEN, redirectsSeiten(fertig, { sprachen: uebersetzt }));

  await indexnowVorbereiten(basis, stand);

  // Eine Hauptadresse für die Seite.
  if (!branding.website_url?.trim()) {
    warnen("Keine Website-Adresse hinterlegt (Verwaltung → Erscheinungsbild). Ohne sie gibt es keine Canonical-Angaben und keine Umleitung von www bzw. ohne www.");
  } else {
    const pruefung = await hauptadressePruefen(branding.website_url);
    if (pruefung.ok) {
      einsetzen(".htaccess", MARKE_HAUPTADRESSE, apacheHauptadresse(pruefung.paar));
      melden(`Hauptadresse ${pruefung.paar.ursprung}: ${pruefung.paar.anderer} leitet dorthin um.`);
    } else {
      warnen(`Hauptadresse nicht gesetzt: ${pruefung.grund}. Canonical-Angaben und Sitemap zeigen trotzdem auf ${branding.website_url} – das muss die Adresse sein, unter der die Seite wirklich antwortet.`);
    }
  }
}

/**
 * Schlüsseldatei und Stand für IndexNow in den Build, die geänderten Adressen
 * in LISTE_DATEI für den Schritt nach dem Hochladen (scripts/indexnow.mjs).
 */
async function indexnowVorbereiten(basis, stand) {
  rmSync(LISTE_DATEI, { force: true });
  const schluessel = schluesselVon(basis);
  if (!schluessel || Object.keys(stand).length === 0) return;
  schreiben(`${schluessel}.txt`, schluessel);
  schreiben(STAND_DATEI, JSON.stringify(stand, null, 1));
  const alt = await onlineStand(basis);
  if (alt === undefined) {
    melden("IndexNow: bisheriger Stand nicht abrufbar – diesmal keine Meldung.");
    return;
  }
  const adressen = geaenderteAdressen(stand, alt);
  writeFileSync(LISTE_DATEI, JSON.stringify({ basis, schluessel, adressen }));
  melden(`IndexNow: ${adressen.length ? `${adressen.length} geänderte Seiten werden nach dem Hochladen gemeldet` : "keine geänderte Seite"}.`);
}

main()
  .catch((e) => {
    // Nie am Vorabzug scheitern: Ohne ihn läuft die Seite trotzdem.
    melden(`übersprungen (${e.message}).`);
  })
  .finally(() => {
    if (process.env.GITHUB_STEP_SUMMARY && bericht.length) {
      appendFileSync(process.env.GITHUB_STEP_SUMMARY, `### Vorab-HTML und Serverregeln\n\n${bericht.map((z) => `- ${z}`).join("\n")}\n`);
    }
  });
