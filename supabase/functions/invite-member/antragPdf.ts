import { PDFDocument, StandardFonts, rgb } from "https://esm.sh/pdf-lib@1.17.1";
import { beitragsangaben, type Beitragsangaben, type Beitragsmodell, beitragssatz } from "../_shared/beitrag.ts";
import type { SupabaseClient } from "../_shared/datenbank.ts";
import { marke, type Marke } from "../_shared/einstellungen.ts";
import { pdfText } from "../_shared/vorlagen.ts";
import { LOGO_B64 } from "./logo.ts";

/** Ein Antrag, wie er in membership_applications liegt. */
export interface Antrag {
  id: string;
  salutation: string | null;
  first_name: string;
  last_name: string;
  email: string;
  phone: string | null;
  birthdate: string | null;
  street: string | null;
  zip: string | null;
  city: string | null;
  membership_type: string;
  contribution_interval: string;
  statutes_accepted: boolean;
  data_processing_accepted: boolean;
  /** Antworten auf die frei zusammengestellten Zusatzfragen. */
  extra: Record<string, { label: string; wert: unknown }> | null;
  created_at: string;
}

/** Ein Datum als TT.MM.JJJJ. Zeitpunkte gelten in deutscher Zeit, sonst stünde nachts der Vortag da. */
function datum(wert: string | null): string {
  const tag = wert ? new Date(wert) : null;
  if (!tag || Number.isNaN(tag.getTime())) return "";
  return tag.toLocaleDateString("de-DE", { day: "2-digit", month: "2-digit", year: "numeric", timeZone: "Europe/Berlin" });
}

const betragText = (n: number) => n.toLocaleString("de-DE", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** Ein Amt, das im Aufnahmeantrag ausgewiesen wird; Auswahl und Reihenfolge kommen aus role_catalog. */
export interface Amt { label: string; name: string }

export async function vorstand(client: SupabaseClient): Promise<Amt[]> {
  const { data, error } = await client.rpc("get_board_members");
  if (error) throw error;
  return (data as { role_label: string; display_name: string | null }[])
    .map((r) => ({ label: r.role_label, name: r.display_name ?? "" }));
}

function b64ToUint8(b64: string): Uint8Array {
  const bin = atob(b64);
  const arr = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
  return arr;
}

/**
 * Lädt das hinterlegte Logo, falls pdf-lib es lesen kann (nur PNG und JPEG).
 *
 * Sonst `null` und der Antrag ohne Logo: Eine fehlende Grafik darf keine
 * Aufnahme verhindern.
 */
async function ladeLogo(pdf: PDFDocument, pfad: string) {
  if (!pfad) return null;
  try {
    const basis = Deno.env.get("SUPABASE_URL");
    if (!basis) return null;
    const antwort = await fetch(
      `${basis}/storage/v1/object/public/gallery/${pfad.split("/").map(encodeURIComponent).join("/")}`
    );
    if (!antwort.ok) return null;
    const bytes = new Uint8Array(await antwort.arrayBuffer());

    // Nach den ersten Bytes, nicht nach der Dateiendung.
    const istPng = bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47;
    const istJpeg = bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
    if (istPng) return await pdf.embedPng(bytes);
    if (istJpeg) return await pdf.embedJpg(bytes);
    return null;
  } catch (err) {
    console.error("Logo fuer den Antrag nicht ladbar:", err);
    return null;
  }
}

/** Hex aus den Vereinsangaben in die Farbdarstellung von pdf-lib. */
function hexFarbe(hex: string, ersatz: [number, number, number]) {
  const m = /^#?([0-9a-f]{6})$/i.exec((hex ?? "").trim());
  if (!m) return rgb(...ersatz);
  const z = parseInt(m[1], 16);
  return rgb(((z >> 16) & 255) / 255, ((z >> 8) & 255) / 255, (z & 255) / 255);
}

interface AntragsTexte {
  titel: string;
  erklaerung: { titel: string; zeilen: string[] };
  datenschutz: { titel: string; text: string };
  zustimmungen: string[];
  fussnote: string[];
}

/**
 * Liest die Textbausteine des Antrags und setzt den Beitragssatz als
 * `{{beitrag}}` ein, damit niemand ihn in der Vorlage jaehrlich nachziehen muss.
 */
async function antragsTexte(betrag: number, modell: Beitragsmodell): Promise<AntragsTexte> {
  const werte = { beitrag: betragText(betrag) };
  // Der Satz zum Beitrag haengt am Modell: Bei Umlage oder ohne Beitrag gibt
  // es keinen jaehrlichen Beitragssatz.
  const beitragsSchluessel = modell === "umlage" ? "beitrag_umlage"
    : modell === "keiner" ? "beitrag_keiner"
    : "beitrag_fest";

  const [titel, erklaerung, beitragsSatz, datenschutz, zustimmungen, fussnote] = await Promise.all([
    pdfText("titel", werte),
    pdfText("erklaerung", werte),
    pdfText(beitragsSchluessel, werte),
    pdfText("datenschutz", werte),
    pdfText("zustimmungen", werte),
    pdfText("fussnote", werte),
  ]);
  const zeilen = (t: string) => t.split("\n").map((z) => z.trim()).filter(Boolean);
  return {
    titel: titel.body,
    erklaerung: {
      titel: erklaerung.title,
      zeilen: [...zeilen(erklaerung.body), ...zeilen(beitragsSatz.body)],
    },
    datenschutz: { titel: datenschutz.title, text: datenschutz.body },
    zustimmungen: zeilen(zustimmungen.body),
    fussnote: zeilen(fussnote.body),
  };
}

async function buildApplicationPdf(
  app: Antrag,
  rate: number,
  officials: Amt[],
  m: Marke,
  texte: AntragsTexte,
  beitrag: Beitragsangaben
): Promise<Uint8Array> {
  const pdf = await PDFDocument.create();
  const page = pdf.addPage([595.28, 841.89]); // A4
  const font   = await pdf.embedFont(StandardFonts.Helvetica);
  const bold   = await pdf.embedFont(StandardFonts.HelveticaBold);
  const italic = await pdf.embedFont(StandardFonts.HelveticaOblique);

  // Das mitgelieferte Logo nur, wenn keins hinterlegt ist und die
  // Installation den Namen traegt, zu dem es gehoert – lieber keins als ein
  // fremdes.
  const eigenes = await ladeLogo(pdf, m.logoPfad);
  const logoImg = eigenes
    ?? (m.name === "Diu lebendec Histôrje e. V." ? await pdf.embedPng(b64ToUint8(LOGO_B64)) : null);
  // Das mitgelieferte Logo ist auf 0.14 abgestimmt; ein hochgeladenes kommt in
  // beliebiger Groesse und wird auf eine feste Hoehe gebracht.
  const logoDims = !logoImg ? null
    : eigenes ? logoImg.scale(46 / logoImg.height)
    : logoImg.scale(0.14);

  const AMBER = hexFarbe(m.farbe, [0.851, 0.467, 0.024]);
  const DARK  = hexFarbe(m.dunkel, [0.11, 0.11, 0.13]);
  const GRAY  = rgb(0.45,  0.45,  0.48);
  const LGRAY = rgb(0.93,  0.93,  0.94);
  const WHITE = rgb(1,     1,     1);

  const L = 44;
  const R = 551;
  const W = R - L;

  // Helvetica nutzt WinAnsi und kann ä ö ü ß abbilden – nur normalisieren.
  const safe = (s: string | null | undefined) => (s ?? "").normalize("NFC");

  const at = (s: string, x: number, yy: number, sz = 10, f = font, col = DARK) => {
    page.drawText(safe(s), { x, y: yy, size: sz, font: f, color: col });
  };

  const textBlock = (
    s: string, x: number, startY: number, sz: number,
    f = font, col = DARK, maxW = W - (x - L)
  ): number => {
    const words = safe(s).split(/\s+/);
    let line = "";
    let cy = startY;
    for (const w of words) {
      const t = line ? line + " " + w : w;
      if (f.widthOfTextAtSize(t, sz) > maxW) {
        if (line) { page.drawText(line, { x, y: cy, size: sz, font: f, color: col }); cy -= sz + 3; }
        line = w;
      } else line = t;
    }
    if (line) { page.drawText(line, { x, y: cy, size: sz, font: f, color: col }); cy -= sz + 3; }
    return cy;
  };

  const field = (label: string, value: string, x: number, yy: number, valueX = x + 148) => {
    page.drawText(safe(label), { x, y: yy, size: 9, font: bold, color: GRAY });
    page.drawText(safe(value), { x: valueX, y: yy, size: 10, font, color: DARK });
  };

  const checkbox = (x: number, yy: number, checked: boolean) => {
    page.drawRectangle({ x, y: yy - 1, width: 9, height: 9,
      borderColor: AMBER, borderWidth: checked ? 0 : 0.8,
      color: checked ? AMBER : WHITE });
    if (checked) at("x", x + 1.5, yy + 0.5, 8, bold, WHITE);
  };

  const hline = (yy: number, col = LGRAY, thick = 0.6) =>
    page.drawLine({ start: { x: L, y: yy }, end: { x: R, y: yy }, thickness: thick, color: col });

  page.drawRectangle({ x: 0, y: 807, width: 595.28, height: 5, color: AMBER });
  page.drawRectangle({ x: 0, y: 735, width: 595.28, height: 72, color: rgb(0.13, 0.13, 0.15) });
  if (logoImg && logoDims) {
    page.drawImage(logoImg, { x: R - logoDims.width, y: 740, width: logoDims.width, height: logoDims.height });
  }
  at(m.name, L, 781, 20, bold, WHITE);
  if (m.tagline) at(m.tagline, L, 760, 8.5, font, rgb(0.75, 0.75, 0.78));
  const anschriftZeile = [m.strasse, m.ort].filter(Boolean).join(" - ");
  if (anschriftZeile) at(anschriftZeile, L, 742, 8, italic, rgb(0.65, 0.65, 0.68));

  page.drawRectangle({ x: L, y: 705, width: W, height: 22, color: rgb(0.97, 0.97, 0.97) });
  // Eine Spalte je ausgewiesenem Amt.
  const colW = W / Math.max(officials.length, 1);
  for (let i = 0; i < officials.length; i++) {
    const { label: title, name } = officials[i];
    const ox = L + i * colW + 8;
    at(title + ":", ox, 718, 7.5, bold, GRAY);
    at(name, ox + bold.widthOfTextAtSize(title + ": ", 7.5), 718, 7.5, font, DARK);
  }
  page.drawRectangle({ x: L, y: 703, width: W, height: 1.5, color: AMBER });

  let y = 681;
  page.drawRectangle({ x: L, y: y - 2, width: 3.5, height: 16, color: AMBER });
  at(texte.titel, L + 10, y, 14, bold, DARK);
  y -= 28;

  at("PERSÖNLICHE ANGABEN", L, y, 7.5, bold, AMBER);
  y -= 4; hline(y); y -= 14;

  field("Anrede", safe(app.salutation ?? ""), L, y);
  field("Geburtsdatum", datum(app.birthdate), L + W / 2, y, L + W / 2 + 90);
  y -= 16;
  field("Name, Vorname", safe(app.last_name) + ", " + safe(app.first_name), L, y);
  y -= 16;
  field("Straße und Hausnr.", safe(app.street ?? ""), L, y);
  y -= 16;
  field("PLZ und Wohnort", (safe(app.zip ?? "") + " " + safe(app.city ?? "")).trim(), L, y);
  y -= 16;
  field("E-Mail", safe(app.email), L, y);
  y -= 16;
  field("Telefon / Handy", safe(app.phone ?? ""), L, y);
  y -= 24;

  at("MITGLIEDSCHAFT & BEITRAG", L, y, 7.5, bold, AMBER);
  y -= 4; hline(y); y -= 14;

  // Die Mitgliedsarten kommen aus der Verwaltung und koennen viele sein –
  // deshalb Umbruch statt einer Zeile.
  at("Art der Mitgliedschaft:", L, y, 9, bold, GRAY);
  let cx = L + 148;
  for (const art of beitrag.arten) {
    const beschriftung = beitrag.modell === "fest" && art.amount !== null
      ? `${art.label} (${betragText(art.amount)} €)`
      : art.label;
    const breite = 14 + font.widthOfTextAtSize(beschriftung, 10) + 20;
    if (cx + breite > R) { cx = L + 148; y -= 15; }
    checkbox(cx, y, app.membership_type === art.key);
    at(beschriftung, cx + 14, y, 10, font, DARK);
    cx += breite;
  }
  y -= 18;

  const rateStr  = betragText(rate);
  const halfRate = betragText(rate / 2);

  // Ein Zahlungsrhythmus ergibt nur beim festen Beitrag Sinn: Bei einer Umlage
  // gibt es eine Abrechnung im Jahr, ohne Beitrag gar keine.
  if (beitrag.modell === "fest") {
    at("Beitragseinzug:", L, y, 9, bold, GRAY);
    cx = L + 148;
    for (const [val, label, sub] of [
      ["jaehrlich",     "Jährlich",    rateStr + " € / Jahr"],
      ["halbjaehrlich", "Halbjährlich", halfRate + " € / Halbjahr"],
    ] as const) {
      checkbox(cx, y, app.contribution_interval === val);
      at(label, cx + 14, y, 10, font, DARK);
      at("(" + sub + ")", cx + 14 + font.widthOfTextAtSize(label, 10) + 5, y, 8, italic, GRAY);
      cx += 175;
    }
    y -= 26;
  } else {
    y -= 8;
  }

  // Die Beschriftung kommt aus der Antwort selbst: Wird eine Frage spaeter
  // umformuliert, bleibt lesbar, worauf jemand geantwortet hat.
  const zusatz = Object.values(app.extra ?? {}).filter((e) => e && e.wert !== null && e.wert !== "");
  if (zusatz.length > 0) {
    at("WEITERE ANGABEN", L, y, 7.5, bold, AMBER);
    y -= 4; hline(y); y -= 14;

    for (const eintrag of zusatz) {
      const wert = Array.isArray(eintrag.wert)
        ? eintrag.wert.join(", ")
        : typeof eintrag.wert === "boolean"
        ? (eintrag.wert ? "ja" : "nein")
        : String(eintrag.wert);
      at(safe(eintrag.label), L, y, 9, bold, GRAY);
      y = textBlock(safe(wert), L + 148, y, 10, font, DARK, W - 148);
      y -= 6;
    }
    y -= 8;
  }

  at(texte.erklaerung.titel, L, y, 7.5, bold, AMBER);
  y -= 4; hline(y); y -= 4;

  page.drawRectangle({ x: L, y: y - 72, width: W, height: 76, color: rgb(0.98, 0.98, 0.98) });
  y -= 10;
  // Die erste Zeile steht fett – sie ist die eigentliche Erklaerung, der Rest
  // sind die Bedingungen dazu.
  texte.erklaerung.zeilen.forEach((zeile, i) => {
    y = textBlock(zeile, L + 8, y, i === 0 ? 9.5 : 9, i === 0 ? bold : font, DARK, W - 16) - 2;
  });
  y -= 16;

  at(texte.datenschutz.titel, L, y, 7.5, bold, AMBER);
  y -= 4; hline(y); y -= 14;

  y = textBlock(texte.datenschutz.text, L, y, 8.5, font, rgb(0.35, 0.35, 0.38), W);
  y -= 14;

  // Dieselben Saetze wie im Webformular, umbrochen; das Kaestchen bleibt in
  // der ersten Zeile. {{satzung}} ist dort ein Verweis, auf Papier ein Wort.
  for (const [zeile, gesetzt] of [
    [texte.zustimmungen[0] ?? "", app.statutes_accepted],
    [texte.zustimmungen[1] ?? "", app.data_processing_accepted],
  ] as [string, boolean][]) {
    checkbox(L, y, gesetzt);
    const danach = textBlock(zeile.replace(/\{\{\s*satzung\s*\}\}/g, "Satzung"),
      L + 14, y, 9.5, font, DARK, W - 14);
    y = danach - 4;
  }
  y -= 22;

  page.drawRectangle({ x: L, y: y + 2, width: W, height: 1, color: AMBER });
  y -= 14;

  const submitted = datum(app.created_at);
  at("Eingangsdatum:", L, y, 8.5, bold, GRAY);
  at(submitted, L + 92, y, 10, bold, DARK);

  page.drawRectangle({ x: L + W / 2, y: y - 12, width: W / 2, height: 28,
    borderColor: AMBER, borderWidth: 0.8, color: rgb(1, 0.98, 0.96) });
  at(texte.fussnote[0] ?? "", L + W / 2 + 8, y + 8, 7.5, italic, GRAY);
  at(texte.fussnote[1] ?? "", L + W / 2 + 8, y - 3, 7.5, italic, GRAY);

  page.drawRectangle({ x: 0, y: 0, width: 595.28, height: 5, color: AMBER });

  return await pdf.save();
}

/**
 * Baut den Aufnahmeantrag als PDF, mit den Texten, Ämtern und Beiträgen, die
 * gerade gelten. Gedruckt wird der Betrag der gewählten Mitgliedsart.
 */
export async function antragPdf(client: SupabaseClient, antrag: Antrag): Promise<Uint8Array> {
  const [satzAllgemein, aemter, beitrag, m] = await Promise.all([
    beitragssatz(client), vorstand(client), beitragsangaben(client), marke(),
  ]);
  const satz = beitrag.arten.find((a) => a.key === antrag.membership_type)?.amount ?? satzAllgemein;
  return buildApplicationPdf(antrag, satz, aemter, m, await antragsTexte(satz, beitrag.modell), beitrag);
}
