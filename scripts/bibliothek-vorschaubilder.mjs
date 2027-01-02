// Legt die Vorschaubilder der Wissensbibliothek an (800 px, WebP): Originale
// direkt aus SharePoint holen, umrechnen, in die eigene Ablage legen. Was fehlt
// oder veraltet ist, sagt die Edge Function vorschau-werkstatt.
//
// Aufruf: .github/workflows/vorschaubilder.yml (nach dem Einlesen und nach Zeitplan).

import { appendFileSync } from "node:fs";

const KANTE = 800;
const QUALITAET = 80;
const GLEICHZEITIG = 8;
/** Die Hochladeadressen gelten zwei Stunden, der Lauf soll vorher enden. */
const HOECHSTDAUER_MS = 50 * 60 * 1000;

/** @returns {Promise<Buffer>} Das Bild als WebP, aufrecht und nie vergrössert. */
export async function umrechnen(original) {
  const { default: sharp } = await import("sharp");
  return await sharp(original, { failOn: "none" })
    // Handyfotos stehen oft nur laut EXIF aufrecht, und die Angabe fällt weg.
    .rotate()
    .resize({ width: KANTE, height: KANTE, fit: "inside", withoutEnlargement: true })
    .webp({ quality: QUALITAET })
    .toBuffer();
}

async function abrufen(url, init, wofuer) {
  for (let versuch = 1; ; versuch++) {
    let antwort, grund;
    try {
      antwort = await fetch(url, { ...init, signal: AbortSignal.timeout(60_000) });
      if (antwort.ok) return antwort;
      grund = `HTTP ${antwort.status}`;
      await antwort.body?.cancel();
    } catch (e) {
      grund = e.message;
    }
    // Andere Absagen ändern sich durch Warten nicht.
    const lohnt = !antwort || antwort.status === 429 || antwort.status >= 500;
    if (!lohnt || versuch === 4) throw new Error(`${wofuer}: ${grund}`);
    const sekunden = Math.min(60, Number(antwort?.headers.get("retry-after")) || 2 ** versuch);
    await new Promise((f) => setTimeout(f, sekunden * 1000));
  }
}

/** Ein Bild holen, umrechnen und ablegen. Gibt zurück, was die Werkstatt vermerken soll. */
export async function verarbeiten({ holen, ablegen, ...bild }, rechnen = umrechnen) {
  try {
    const kopf = holen.anmeldung ? { Authorization: holen.anmeldung } : {};
    const original = Buffer.from(await (await abrufen(holen.url, { headers: kopf }, "Holen")).arrayBuffer());
    const klein = await rechnen(original);
    await abrufen(ablegen.url, { method: "PUT", headers: ablegen.kopf, body: klein }, "Ablegen");
    return { ...bild, size: klein.length };
  } catch (e) {
    return { ...bild, fehler: e.message };
  }
}

async function main() {
  const { FUNCTIONS_URL, QUELLEN_TOKEN, GITHUB_STEP_SUMMARY } = process.env;
  if (!FUNCTIONS_URL || !QUELLEN_TOKEN) throw new Error("FUNCTIONS_URL und QUELLEN_TOKEN fehlen.");
  const werkstatt = async (action, angaben = {}) =>
    await (await abrufen(`${FUNCTIONS_URL}/vorschau-werkstatt`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-quellen-token": QUELLEN_TOKEN },
      body: JSON.stringify({ action, ...angaben }),
    }, action)).json();

  const ende = Date.now() + HOECHSTDAUER_MS;
  let angelegt = 0, bytes = 0;
  const gescheitert = [];
  while (Date.now() < ende) {
    const { bilder } = await werkstatt("auftraege");
    if (!bilder.length) break;
    const offen = [...bilder], fertig = [];
    await Promise.all(Array.from({ length: GLEICHZEITIG }, async () => {
      while (offen.length) fertig.push(await verarbeiten(offen.shift()));
    }));
    await werkstatt("fertig", { bilder: fertig });
    for (const f of fertig) {
      if (f.fehler) gescheitert.push(f);
      else { angelegt += 1; bytes += f.size; }
    }
    console.log(`${angelegt} angelegt, ${gescheitert.length} gescheitert`);
  }
  const { geloescht } = await werkstatt("aufraeumen");

  const bericht = [
    "### Vorschaubilder der Bibliothek", "",
    `${angelegt} angelegt (${(bytes / 1024 / 1024).toFixed(1)} MB), ${geloescht} gelöscht, ${gescheitert.length} gescheitert.`, "",
    ...gescheitert.map((f) => `- ${f.path}: ${f.fehler}`), "",
  ].join("\n");
  console.log(bericht);
  if (GITHUB_STEP_SUMMARY) appendFileSync(GITHUB_STEP_SUMMARY, bericht);
  // Einzelne unlesbare Dateien sollen nicht jede Stunde eine Fehlermail auslösen.
  if (gescheitert.length && !angelegt) process.exitCode = 1;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  main().catch((e) => { console.error(e.message); process.exit(1); });
}
