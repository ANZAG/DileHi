#!/usr/bin/env node
// IndexNow: meldet Bing (und Yandex, Naver, Seznam …) nach dem Hochladen,
// welche Seiten sich geändert haben. Ohne Meldung wartet Bing, bis sein
// Crawler von selbst wieder vorbeikommt – bei einer kleinen Seite oft Wochen.
// Copilot und andere Assistenten auf Bing-Basis lesen dann so lange den alten
// Stand.
//
// Zwei Teile:
//   - Beim Bauen (scripts/vorabzug.mjs) entstehen die Schlüsseldatei, der
//     Stand der Seiten (_vorab/stand.json) und die Liste der geänderten
//     Adressen. Verglichen wird mit dem Stand, der gerade online liegt.
//   - Nach dem Hochladen (deploy.yml) schickt dieses Skript die Liste ab.
//
// Der Schlüssel ist kein Geheimnis: Er liegt ohnehin als Datei auf der Seite,
// damit die Suchmaschine prüfen kann, dass die Meldung von hier kommt.

import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

/** Wo die Liste der geänderten Adressen zwischen Bauen und Melden liegt – ausserhalb von dist/. */
export const LISTE_DATEI = ".indexnow.json";
/** Der Stand der Seiten im Build, für den Vergleich beim nächsten Bauen. */
export const STAND_DATEI = "_vorab/stand.json";

const ENDPUNKT = "https://api.indexnow.org/indexnow";
/** Mehr nimmt IndexNow in einer Meldung nicht an. */
const HOECHSTENS = 10000;

/**
 * Der Schlüssel dieser Installation, aus ihrer Website-Adresse abgeleitet.
 * So bleibt er von Bau zu Bau derselbe, ohne dass ihn jemand einträgt.
 *
 * @returns 32 Hexadezimalzeichen, oder leer ohne Adresse.
 */
export function schluesselVon(adresse) {
  const basis = String(adresse ?? "").trim().replace(/\/+$/, "").toLowerCase();
  if (!basis) return "";
  return createHash("sha256").update(`indexnow ${basis}`).digest("hex").slice(0, 32);
}

/**
 * Prüfsumme über das, was eine Suchmaschine von der Seite liest.
 *
 * Ohne die Programmteile: Deren Dateinamen ändern sich mit jedem Bau, und
 * ohne den Vorabstand für die Anwendung, der etwa alle Bilder der Website
 * aufzählt. Sonst gälte nach jedem Bau jede Seite als geändert.
 */
export function pruefsumme(dokument) {
  const lesbar = String(dokument ?? "")
    .replace(/<script type="application\/json" id="vorab">[\s\S]*?<\/script>/g, "")
    .replace(/<link rel="modulepreload"[^>]*>/g, "")
    .replace(/\/assets\/[^"'\s)]+/g, "/assets/");
  return createHash("sha256").update(lesbar).digest("hex").slice(0, 16);
}

/**
 * Die Adressen, die neu sind oder sich geändert haben.
 *
 * @param alt Der Stand, der online liegt; `null`, wenn es noch keinen gibt –
 *            dann gilt alles als neu.
 */
export function geaenderteAdressen(neu, alt) {
  const vorher = alt && typeof alt === "object" ? alt : {};
  return Object.keys(neu).filter((adresse) => vorher[adresse] !== neu[adresse]).sort();
}

/**
 * Holt den Stand, der gerade online liegt.
 *
 * @returns Den Stand, `null`, wenn es noch keinen gibt (404), oder
 *          `undefined`, wenn die Seite nicht antwortet. Dann wird nichts
 *          gemeldet – lieber eine Runde aussetzen als jedes Mal alles.
 */
export async function onlineStand(basis, holen = fetch) {
  try {
    const antwort = await holen(`${basis}/${STAND_DATEI}`, { cache: "no-store", signal: AbortSignal.timeout(15000) });
    if (antwort.status === 404) return null;
    if (!antwort.ok) return undefined;
    const stand = await antwort.json();
    return stand && typeof stand === "object" && !Array.isArray(stand) ? stand : undefined;
  } catch {
    return undefined;
  }
}

/** Der Inhalt der Meldung an IndexNow. */
export function meldung({ basis, schluessel, adressen }) {
  const { host } = new URL(basis);
  return {
    host,
    key: schluessel,
    keyLocation: `${basis}/${schluessel}.txt`,
    urlList: adressen.filter((a) => a.startsWith(`${basis}/`) || a === basis).slice(0, HOECHSTENS),
  };
}

async function melden() {
  if (!existsSync(LISTE_DATEI)) {
    console.log("indexnow: keine Liste – nichts zu melden.");
    return;
  }
  const { basis, schluessel, adressen } = JSON.parse(readFileSync(LISTE_DATEI, "utf8"));
  if (!basis || !schluessel || !Array.isArray(adressen) || adressen.length === 0) {
    console.log("indexnow: keine geänderten Seiten.");
    return;
  }
  const inhalt = meldung({ basis, schluessel, adressen });
  const antwort = await fetch(ENDPUNKT, {
    method: "POST",
    headers: { "Content-Type": "application/json; charset=utf-8" },
    body: JSON.stringify(inhalt),
    signal: AbortSignal.timeout(30000),
  });
  // 200 und 202 heissen angenommen. 403: Die Schlüsseldatei ist (noch) nicht
  // abrufbar; 422: Adressen passen nicht zur Domain.
  const text = antwort.ok ? "" : ` ${(await antwort.text()).slice(0, 300)}`;
  console.log(`indexnow: ${inhalt.urlList.length} Adressen gemeldet, Antwort ${antwort.status}.${text}`);
  for (const a of inhalt.urlList) console.log(`  ${a}`);
  if (!antwort.ok && process.env.GITHUB_ACTIONS) {
    console.log(`::warning::IndexNow hat die Meldung nicht angenommen (${antwort.status}).`);
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  // Nie am Melden scheitern: Die Seite ist schon oben.
  melden().catch((e) => console.log(`indexnow: übersprungen (${e.message}).`));
}
