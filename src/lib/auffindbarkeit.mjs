/**
 * Was Suchmaschinen und Sprachmodelle über eine Baukastenseite erfahren.
 *
 * Genutzt von der Anwendung und beim Bauen (scripts/vorabzug.mjs), damit eine
 * Suchmaschine vor und nach dem Laden dieselbe Seite sieht. Deshalb schlichtes
 * JavaScript ohne Abhängigkeiten; die Typen stehen in auffindbarkeit.d.mts.
 */

import { seitentexte, sprachPfad } from "./sprachen.mjs";
import { veranstalterAdresse } from "./auftritte.mjs";
import { maskiereHtml } from "./html.mjs";

/** Die Startseite liegt unter der blanken Adresse, nicht unter /startseite. */
export function pfadVon(slug) {
  return slug === "startseite" ? "/" : `/${slug}`;
}

/** Die Adresse der Seite ohne Schrägstrich am Ende. */
export function basisVon(marke) {
  return String(marke?.website_url ?? "").trim().replace(/\/+$/, "");
}

const leer = (t) => t == null || String(t).trim() === "";

/**
 * Die Beschreibung des Vereins; ist keine hinterlegt, ein Satz aus Name, Ort
 * und Leitspruch statt eines allgemeinen, der auf jeden Verein passt.
 */
export function vereinsBeschreibung(marke) {
  if (!leer(marke?.seo_description)) return String(marke.seo_description).trim();
  const name = String(marke?.org_name ?? "").trim();
  if (!name) return undefined;
  const ort = leer(marke?.org_city) ? "" : ` aus ${String(marke.org_city).trim()}`;
  const zeile = leer(marke?.org_tagline) ? "" : `: ${String(marke.org_tagline).trim()}`;
  return `${name}${ort}${zeile}.`.replace(/([.!?])\.$/, "$1");
}

const UEBERSCHRIFTEN = ["ueberschrift", "titel"];

/**
 * Felder der Bausteine (puckConfig.tsx), die Text tragen, in Lesereihenfolge.
 * Nur sie werden gelesen – Bildschlüssel, Farben oder Zieladressen haben in
 * einer Trefferliste nichts verloren.
 */
const TEXTFELDER = [
  "oberzeile", "ueberschrift", "titel", "untertitel", "unterzeile",
  "einleitung", "inhalt", "text", "hinweis", "code",
  "name", "rolle", "wert", "jahre", "hervorgehoben",
  "bildunterschrift", "description", "source", "quelle", "license", "abschluss",
];

/** Tags, die aus Fliesstext übernommen werden – ohne jedes Attribut ausser href. */
const ERLAUBT = new Set([
  "p", "br", "h2", "h3", "h4", "ul", "ol", "li", "strong", "b", "em", "i", "u",
  "blockquote", "a", "sup", "sub", "table", "thead", "tbody", "tr", "th", "td",
]);
const OHNE_ENDE = new Set(["br"]);

/**
 * Kürzt HTML aus dem Editor auf das Nötigste.
 *
 * Das Ergebnis steht im Browser jedes Besuchers, und beim Bauen gibt es kein
 * DOM für DOMPurify. Deshalb wird jedes Tag neu geschrieben: nur Namen aus
 * ERLAUBT, als Attribut nur ein href auf eine Webadresse. Alles andere wird Text.
 */
export function saeubern(html) {
  const ohneBallast = String(html ?? "")
    .replace(/<!--[\s\S]*?-->/g, "")
    .replace(/<(script|style|iframe|object|embed|noscript|template|svg|math|form|textarea|select|button|head|title)\b[\s\S]*?<\/\1\s*>/gi, "")
    .replace(/<(script|style|iframe|object|embed|noscript|template|svg|math)\b[^>]*>/gi, "");

  const tag = /<(\/?)([a-zA-Z][\w-]*)((?:\s+[^\s"'>/=]+(?:\s*=\s*(?:"[^"]*"|'[^']*'|[^\s"'>]+))?)*)\s*\/?>/g;
  const offen = [];
  let aus = "";
  let rest = 0;
  for (let m = tag.exec(ohneBallast); m; m = tag.exec(ohneBallast)) {
    aus += escText(ohneBallast.slice(rest, m.index));
    rest = tag.lastIndex;
    const zu = m[1] === "/";
    // Die h1 hat die Seite schon.
    const name = m[2].toLowerCase() === "h1" ? "h2" : m[2].toLowerCase();
    if (!ERLAUBT.has(name)) {
      // Blockgrenzen nicht verschlucken: aus <div>a</div><div>b</div> wird nicht „ab“.
      if (/^(div|section|article|header|footer|figure|figcaption|dd|dt|dl|hr)$/.test(name)) aus += " ";
      continue;
    }
    if (zu) {
      const i = offen.lastIndexOf(name);
      if (i === -1) continue;
      while (offen.length > i) aus += `</${offen.pop()}>`;
      continue;
    }
    if (name === "a") {
      const href = /\shref\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+))/i.exec(m[3]);
      const ziel = href ? (href[1] ?? href[2] ?? href[3] ?? "").trim() : "";
      aus += /^(https?:|mailto:|tel:|\/(?!\/)|#)/i.test(ziel) ? `<a href="${maskiereHtml(ziel)}">` : "<a>";
    } else {
      aus += `<${name}>`;
    }
    if (!OHNE_ENDE.has(name)) offen.push(name);
  }
  aus += escText(ohneBallast.slice(rest));
  while (offen.length) aus += `</${offen.pop()}>`;
  return aus.trim();
}

/** Text zwischen Tags: Spitze Klammern werden Zeichen, Entitäten bleiben. */
function escText(t) {
  return t.replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

/** Reiner Text aus (gesäubertem) HTML, für Beschreibungen. */
export function nurText(html) {
  return String(html ?? "")
    .replace(/<[^>]*>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"').replace(/&#39;/g, "'")
    .replace(/\s+/g, " ")
    .trim();
}

const istHtml = (t) => /<[a-zA-Z/][^>]*>/.test(t);

/** Liest einen Gegenstand aus einer Liste (Karte, Person, Eintrag) als Absatz. */
function eintrag(obj, ebene, teile) {
  const kopf = UEBERSCHRIFTEN.map((k) => obj[k]).find((v) => typeof v === "string" && v.trim());
  const koerper = TEXTFELDER
    .filter((k) => !UEBERSCHRIFTEN.includes(k))
    .map((k) => obj[k])
    .filter((v) => typeof v === "string" && v.trim());
  const reich = koerper.some(istHtml);
  if (kopf && (reich || koerper.join(" ").length > 80)) {
    teile.push({ art: "kopf", ebene, text: kopf.trim() });
    for (const k of koerper) teile.push(absatz(k));
  } else {
    const zeile = [kopf, ...koerper].filter(Boolean).map((t) => nurText(istHtml(t) ? saeubern(t) : maskiereHtml(t)));
    if (zeile.length) teile.push({ art: "html", html: `<p>${maskiereHtml(zeile.join(" – "))}</p>` });
  }
  for (const wert of Object.values(obj)) {
    if (Array.isArray(wert)) liste(wert, ebene + 1, teile);
  }
}

function liste(werte, ebene, teile) {
  for (const w of werte) {
    if (w && typeof w === "object" && !Array.isArray(w)) eintrag(w, Math.min(ebene, 4), teile);
  }
}

function absatz(t) {
  return istHtml(t) ? { art: "html", html: saeubern(t) } : { art: "html", html: `<p>${maskiereHtml(t.trim())}</p>` };
}

/**
 * Das Bild eines Bausteins als <figure>, die Bildunterschrift darunter.
 *
 * `loading="lazy"`: Mit JavaScript ist der Vorab-Text unsichtbar, und ein
 * verborgenes Bild mit lazy lädt der Browser gar nicht erst. Gelesen wird es
 * nur von Abrufern ohne JavaScript – Suchmaschinen und Sprachmodellen.
 */
function abbildung(bild, unterschrift) {
  const masse = Number(bild.breite) > 0 && Number(bild.hoehe) > 0
    ? ` width="${Number(bild.breite)}" height="${Number(bild.hoehe)}"`
    : "";
  const alt = String(bild.alt ?? "").trim() || String(unterschrift ?? "").trim();
  const zeile = typeof unterschrift === "string" && unterschrift.trim()
    ? `<figcaption>${maskiereHtml(unterschrift.trim())}</figcaption>`
    : "";
  return `<figure><img src="${maskiereHtml(bild.src)}" alt="${maskiereHtml(alt)}"${masse} loading="lazy" decoding="async" />${zeile}</figure>`;
}

/**
 * Der Baustein „Auftritte“ als Liste: Jahr und Veranstaltung, Ort und
 * Veranstalter mit Link. Der allgemeine Weg über TEXTFELDER kennt keine
 * Links – gerade der Link zum Gastgeber ist hier aber der Beleg.
 */
function auftritteTeile(props) {
  const wert = (obj, k) => (typeof obj?.[k] === "string" ? obj[k].trim() : "");
  const eintraege = (Array.isArray(props.auftritte) ? props.auftritte : []).filter((a) => wert(a, "titel"));
  if (eintraege.length === 0) return [];

  const teile = [];
  if (wert(props, "ueberschrift")) teile.push({ art: "kopf", ebene: 2, text: wert(props, "ueberschrift") });
  if (wert(props, "einleitung")) teile.push(absatz(wert(props, "einleitung")));
  const zeilen = eintraege.map((a) => {
    const adresse = veranstalterAdresse(a.ziel);
    const name = maskiereHtml(wert(a, "name"));
    const gastgeber = name && adresse ? `<a href="${maskiereHtml(adresse)}">${name}</a>` : name;
    const kopf = [wert(a, "jahre"), wert(a, "titel")].filter(Boolean).map(maskiereHtml).join(" – ");
    const wo = [maskiereHtml(wert(a, "ort")), gastgeber].filter(Boolean).join(", ");
    const was = wert(a, "text") ? ` ${maskiereHtml(wert(a, "text"))}` : "";
    return `<li><strong>${kopf}</strong>${wo ? ` (${wo})` : ""}${was}</li>`;
  });
  teile.push({ art: "html", html: `<ul>\n${zeilen.join("\n")}\n</ul>` });
  return teile;
}

/**
 * Das Bild im Kopf der Seite, wenn sie mit einem beginnt. Gesucht wird nur in
 * den ersten beiden Bausteinen: Ein Bild weiter unten steht nicht für die
 * ganze Seite.
 *
 * @param daten  Der Inhalt der Seite (`seite.content`).
 * @param bilder Bildplatz → Bild, wie es useSiteImages liefert.
 */
export function titelbild(daten, bilder) {
  const bloecke = Array.isArray(daten?.content) ? daten.content.slice(0, 2) : [];
  for (const block of bloecke) {
    const schluessel = block?.props?.bildSchluessel;
    const bild = typeof schluessel === "string" ? bilder?.[schluessel] : undefined;
    // Ein Wappen als SVG zeigt kein Dienst als Vorschaubild.
    if (bild?.src && !bild.src.endsWith(".svg")) return bild;
  }
  return undefined;
}

/**
 * Der Text einer Seite, wie ihn ein Leser ohne JavaScript bekommt.
 *
 * @param bilder Bildplatz → Bild. Mit ihm stehen die Bilder der Bausteine samt
 *               Bildunterschrift im Text; ohne bleibt es beim Text.
 * @returns `html` für das Vorab-HTML, `auszug` als Rückfall für die
 *          Beschreibung, `ueberschrift` – die erste Überschrift, dort die h1.
 */
export function seitenInhalt(daten, bilder) {
  const bloecke = Array.isArray(daten?.content) ? daten.content : [];
  const teile = [];
  for (const block of bloecke) {
    const props = block?.props && typeof block.props === "object" ? block.props : {};
    if (block?.type === "Auftritte") {
      teile.push(...auftritteTeile(props));
      continue;
    }
    const schluessel = props.bildSchluessel;
    const bild = typeof schluessel === "string" ? bilder?.[schluessel] : undefined;
    if (bild?.src) teile.push({ art: "bild", html: abbildung(bild, props.bildunterschrift) });
    for (const k of TEXTFELDER) {
      const v = props[k];
      if (typeof v !== "string" || !v.trim()) continue;
      // Steht schon als <figcaption> am Bild.
      if (k === "bildunterschrift" && bild?.src) continue;
      if (UEBERSCHRIFTEN.includes(k)) teile.push({ art: "kopf", ebene: 2, text: v.trim() });
      else teile.push(absatz(v));
    }
    for (const wert of Object.values(props)) {
      if (Array.isArray(wert)) liste(wert, 3, teile);
    }
  }

  const erste = teile.find((t) => t.art === "kopf");
  let h1 = false;
  const html = teile
    .map((t) => {
      if (t.art !== "kopf") return t.html;
      if (t === erste) { h1 = true; return `<h1>${maskiereHtml(t.text)}</h1>`; }
      return `<h${t.ebene}>${maskiereHtml(t.text)}</h${t.ebene}>`;
    })
    .filter((h) => h && h !== "<p></p>")
    .join("\n");

  const absaetze = teile.filter((t) => t.art === "html").map((t) => nurText(t.html)).filter((t) => t.length >= 40);
  return { html, auszug: kuerzen(absaetze[0] ?? ""), ueberschrift: erste?.text, hatH1: h1 };
}

/** Kürzt auf Trefferlistenlänge, an einer Wortgrenze. */
export function kuerzen(text, hoechstens = 158) {
  const t = String(text ?? "").replace(/\s+/g, " ").trim();
  if (t.length <= hoechstens) return t || undefined;
  const schnitt = t.slice(0, hoechstens - 1);
  const wort = schnitt.lastIndexOf(" ");
  return `${(wort > hoechstens * 0.6 ? schnitt.slice(0, wort) : schnitt).replace(/[\s,;:–-]+$/, "")}…`;
}

/**
 * Der Titel in der Trefferliste: der eigene SEO-Titel, sonst Seite und Verein.
 * Die Startseite heisst wie der Verein – „Startseite – …“ sucht niemand.
 */
export function seitenTitel(seite, marke) {
  if (!leer(seite?.seo_title)) return String(seite.seo_title).trim();
  if (seite?.slug === "startseite") {
    return [marke?.org_name, marke?.org_tagline].filter((t) => !leer(t)).join(" – ") || seite.title;
  }
  return [seite?.title, marke?.org_short_name || marke?.org_name].filter((t) => !leer(t)).join(" – ");
}

/**
 * Die Beschreibung: die eigene der Seite, sonst der erste Absatz ihres Textes,
 * sonst die des Vereins – die stünde sonst unter jedem Treffer gleich.
 */
export function seitenBeschreibung(seite, marke) {
  if (!leer(seite?.seo_description)) return String(seite.seo_description).trim();
  return seitenInhalt(seite?.content).auszug ?? vereinsBeschreibung(marke);
}

/**
 * Der maschinenlesbare Block (JSON-LD) für Suchmaschinen.
 *
 * Bewusst kein Feld für rohes JSON-LD: Name, Anschrift und Web-Adresse kennt
 * die Anwendung aus den Vereinsangaben; gewählt wird nur die Art der Seite.
 *
 * @param sprache Nur für die Adresse; `seite` und `marke` kommen schon übersetzt.
 * @param bild    Adresse des Kopfbilds (titelbild), für Artikel.
 */
export function strukturierteDaten(seite, marke, sprache = "de", bild) {
  if (seite?.seo_type === "keine") return undefined;

  const web = basisVon(marke);
  const beschreibung = seitenBeschreibung(seite, marke);
  const verein = {
    "@type": "Organization",
    name: marke?.org_name,
    url: web || undefined,
  };
  const anschrift = marke?.org_city
    ? {
      "@type": "PostalAddress",
      streetAddress: marke.org_street ?? undefined,
      postalCode: marke.org_zip ?? undefined,
      addressLocality: marke.org_city,
      addressCountry: marke.org_country ?? "DE",
    }
    : undefined;
  const adresse = web ? `${web}${sprachPfad(pfadVon(seite?.slug), sprache)}` : undefined;
  const name = !leer(seite?.seo_title) ? seite.seo_title : seite?.title;

  switch (seite?.seo_type) {
    // Nur für genau eine Seite: Mehrere Organisationsangaben gäben
    // Suchmaschinen mehrere Kandidaten für dieselbe Frage.
    case "organisation":
      return {
        "@context": "https://schema.org",
        ...verein,
        alternateName: marke?.org_short_name ?? undefined,
        description: beschreibung,
        address: anschrift,
        email: marke?.org_email ?? undefined,
        telephone: marke?.org_phone ?? undefined,
      };

    // Eine Seite über den Verein – nicht der Verein selbst.
    case "ueber_uns":
      return {
        "@context": "https://schema.org",
        "@type": "AboutPage",
        name,
        url: adresse,
        description: beschreibung,
        about: verein,
      };

    case "angebot":
      return {
        "@context": "https://schema.org",
        "@type": "Service",
        name,
        url: adresse,
        description: beschreibung,
        provider: verein,
        areaServed: marke?.org_city ?? undefined,
      };

    default:
      return {
        "@context": "https://schema.org",
        "@type": "Article",
        headline: name,
        url: adresse,
        description: beschreibung,
        image: bild || undefined,
        author: verein,
        publisher: verein,
      };
  }
}

/**
 * Titel und Texte der Kontaktseite, die keine Baukastenseite ist – hier, damit
 * Vorab-HTML und Anwendung (src/pages/Kontakt.tsx) dasselbe sagen.
 */
export function kontaktSeite(marke, sprache = "de") {
  const kurz = String(marke?.org_short_name || marke?.org_name || "").trim();
  const t = seitentexte(sprache);
  return {
    titel: kurz ? `${t.kontaktTitel} – ${kurz}` : t.kontaktTitel,
    beschreibung: t.kontaktBeschreibung,
    ueberschrift: t.kontaktUeberschrift,
    text: t.kontaktText,
  };
}
