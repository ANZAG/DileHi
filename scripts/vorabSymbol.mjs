// Das eigene Symbol des Vereins als feste Dateien im Build.
//
// Die Anwendung setzt das hochgeladene Bild zwar zur Laufzeit ein
// (useBranding). Suchmaschinen lesen das Symbol aber aus dem ausgelieferten
// HTML der Startseite, und Browser fragen von sich aus nach /favicon.ico –
// dort läge sonst das vorgegebene Zeichen.

import { PNG } from "pngjs";
import { maskiereHtml as html } from "../src/lib/html.mjs";

/** Unter dieser Kantenlänge wäre ein grosses App-Symbol nur noch unscharf. */
const MINDESTENS_FUER_APP = 180;

const WEISS = [255, 255, 255];

/**
 * Ein ICO mit PNG-Inhalt – das können alle heutigen Browser, und der Kopf ist
 * schneller geschrieben als ein Paket zum Umwandeln eingebunden.
 *
 * @param {{ groesse: number, daten: Buffer }[]} bilder
 */
export function ico(bilder) {
  const kopf = Buffer.alloc(6);
  kopf.writeUInt16LE(0, 0);
  kopf.writeUInt16LE(1, 2); // 1 = Symbol
  kopf.writeUInt16LE(bilder.length, 4);

  let versatz = 6 + bilder.length * 16;
  const eintraege = bilder.map(({ groesse, daten }) => {
    const e = Buffer.alloc(16);
    e.writeUInt8(groesse >= 256 ? 0 : groesse, 0);
    e.writeUInt8(groesse >= 256 ? 0 : groesse, 1);
    e.writeUInt8(0, 2); // Farben in der Palette: keine
    e.writeUInt8(0, 3);
    e.writeUInt16LE(1, 4); // Ebenen
    e.writeUInt16LE(32, 6); // Bits je Punkt
    e.writeUInt32LE(daten.length, 8);
    e.writeUInt32LE(versatz, 12);
    versatz += daten.length;
    return e;
  });

  return Buffer.concat([kopf, ...eintraege, ...bilder.map((b) => b.daten)]);
}

/**
 * Zeichnet ein Bild mittig in ein Quadrat und mittelt dabei über die Fläche,
 * die jeder Zielpunkt im Original bedeckt.
 *
 * @param bild    Das gelesene PNG.
 * @param groesse Kantenlänge des Ergebnisses in Bildpunkten.
 * @param anteil  Wie viel der Kante das Bild einnimmt.
 * @param grund   Farbe dahinter; ohne Angabe bleibt sie durchsichtig.
 */
export function quadrat(bild, groesse, { anteil = 1, grund = null } = {}) {
  const ziel = new PNG({ width: groesse, height: groesse });
  const schritt = Math.max(bild.width, bild.height) / (groesse * anteil);
  const links = (groesse - bild.width / schritt) / 2;
  const oben = (groesse - bild.height / schritt) / 2;

  for (let py = 0; py < groesse; py++) {
    for (let px = 0; px < groesse; px++) {
      const x0 = Math.max(0, (px - links) * schritt), x1 = Math.min(bild.width, (px + 1 - links) * schritt);
      const y0 = Math.max(0, (py - oben) * schritt), y1 = Math.min(bild.height, (py + 1 - oben) * schritt);
      const summe = [0, 0, 0];
      let deckung = 0;
      for (let y = Math.floor(y0); y < y1; y++) {
        for (let x = Math.floor(x0); x < x1; x++) {
          const flaeche = (Math.min(x + 1, x1) - Math.max(x, x0)) * (Math.min(y + 1, y1) - Math.max(y, y0));
          const q = (y * bild.width + x) * 4;
          // Nach Deckung gewichtet, sonst färbten durchsichtige Punkte den Rand.
          const gewicht = flaeche * (bild.data[q + 3] / 255);
          for (let k = 0; k < 3; k++) summe[k] += bild.data[q + k] * gewicht;
          deckung += gewicht;
        }
      }
      const alpha = Math.min(1, deckung / (schritt * schritt));
      const i = (py * groesse + px) * 4;
      for (let k = 0; k < 3; k++) {
        const farbe = deckung > 0 ? summe[k] / deckung : 0;
        ziel.data[i + k] = Math.round(grund ? farbe * alpha + grund[k] * (1 - alpha) : farbe);
      }
      ziel.data[i + 3] = grund ? 255 : Math.round(alpha * 255);
    }
  }
  return PNG.sync.write(ziel);
}

/**
 * Macht aus dem hochgeladenen Bild die Dateien und Kopfzeilen des Builds.
 *
 * Verkleinern lässt sich hier nur PNG. Ein ICO wird übernommen, wie es ist;
 * für alles andere zeigt der Link auf das Bild im Speicher.
 *
 * @param {Buffer} daten   Das Bild, wie es im Speicher liegt.
 * @param {string} adresse Seine öffentliche Adresse.
 * @returns {{ dateien: Record<string, Buffer>, links: string[], kante: number | null }}
 *   `kante` ist die längere Seite in Bildpunkten, wenn sie bekannt ist.
 */
export function symbolAus(daten, adresse) {
  const icoLink = `<link rel="icon" href="/favicon.ico" sizes="48x48" />`;
  if (daten.subarray(0, 4).equals(Buffer.from([0, 0, 1, 0]))) {
    return { dateien: { "favicon.ico": daten }, links: [`<link rel="icon" href="/favicon.ico" />`], kante: null };
  }
  if (!daten.subarray(0, 4).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47]))) {
    return { dateien: {}, links: [`<link rel="icon" href="${html(adresse)}" />`], kante: null };
  }

  const bild = PNG.sync.read(daten);
  const kante = Math.max(bild.width, bild.height);
  const dateien = {
    "favicon.ico": ico([16, 32, 48].map((groesse) => ({ groesse, daten: quadrat(bild, groesse) }))),
  };
  const links = [icoLink];
  if (kante >= MINDESTENS_FUER_APP) {
    dateien["icon-192.png"] = quadrat(bild, 192);
    dateien["icon-512.png"] = quadrat(bild, 512);
    // Android schneidet maskierbare Symbole rund zu, iOS mag keine Durchsichtigkeit.
    dateien["icon-maskable-512.png"] = quadrat(bild, 512, { anteil: 0.66, grund: WEISS });
    dateien["apple-touch-icon.png"] = quadrat(bild, 180, { anteil: 0.8, grund: WEISS });
    links.push(`<link rel="icon" href="/icon-192.png" type="image/png" sizes="192x192" />`);
  }
  return { dateien, links, kante };
}

/** Ersetzt die mitgelieferten Icon-Links der Vorlage durch die eigenen. */
export function mitSymbol(vorlage, links) {
  return vorlage
    .replace(/[ \t]*<link rel="(?:alternate )?icon"[^>]*>\n?/g, "")
    .replace(/<\/head>/, () => `${links.map((l) => `    ${l}`).join("\n")}\n  </head>`);
}
