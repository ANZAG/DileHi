import { attachFile, registerSource, uploadToSharePoint, type DriveItem } from "@/lib/sharePointFiles";
import { pdfBauen, type PdfSeite, type Wort } from "./pdf";
import { seitePruefen } from "./pruefung";
import { legeTextAb, seitenTauschBestellen, textNachtsBestellen } from "@/daten/quellen";
import { dateiLaden, textLaden, type Sitzung } from "./speicher";
import { lesetext, markdownBauen } from "./text";
import { alsIso, heuteIso } from "@/lib/datum";

/** Wie weit der Abschluss gekommen ist; ein neuer Versuch überspringt Erledigtes. */
export interface AbschlussStand {
  driveItemId?: string;
  dateiName?: string;
  quelleId?: string;
  zugeordnet?: boolean;
  textAbgelegt?: boolean;
  /** Der Text als Markdown liegt neben dem PDF (oder ging nicht – dann nicht noch einmal). */
  markdownErledigt?: boolean;
  /** Das Lesen der übrigen Seiten ist beim Server bestellt. */
  nachtsBestellt?: boolean;
}

/** Längste Seite eines Bildes im PDF: gut 300 ppi bei einer A5-Seite. */
const PDF_MAX = 2400;
const PDF_QUALITAET = 0.75;

/** Die Schrift der Textebene (Noto Sans) – ohne sie gilt Helvetica. */
async function schriftLaden(): Promise<Uint8Array | undefined> {
  try {
    const r = await fetch(`${window.location.origin}/ocr/NotoSans-Regular.ttf`);
    if (!r.ok) return undefined;
    return new Uint8Array(await r.arrayBuffer());
  } catch {
    return undefined;
  }
}

/** Sehr grosse Seiten (Fotos aus der Kamera-App) fürs PDF verkleinern. */
async function fuersPdf(bild: Blob, breite: number, hoehe: number, woerter: Wort[] | undefined) {
  const f = PDF_MAX / Math.max(breite, hoehe);
  if (f >= 1 || typeof createImageBitmap === "undefined") return { jpeg: new Uint8Array(await bild.arrayBuffer()), breite, hoehe, woerter };
  const b = Math.round(breite * f), h = Math.round(hoehe * f);
  const bmp = await createImageBitmap(bild);
  const c = document.createElement("canvas");
  c.width = b;
  c.height = h;
  const ctx = c.getContext("2d")!;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(bmp, 0, 0, b, h);
  bmp.close();
  const klein = await new Promise<Blob>((ok, fehler) => c.toBlob((x) => (x ? ok(x) : fehler(new Error("Seite nicht verkleinert."))), "image/jpeg", PDF_QUALITAET));
  return {
    jpeg: new Uint8Array(await klein.arrayBuffer()),
    breite: b,
    hoehe: h,
    woerter: woerter?.map((w) => ({ ...w, x0: w.x0 * f, y0: w.y0 * f, x1: w.x1 * f, y1: w.y1 * f })),
  };
}

export type Schritt = "pdf" | "hochladen" | "zuordnen" | "text" | "fertig";

/** Dateiname aus Titel und Datum; Zeichen, die SharePoint nicht mag, ersetzt der Server. */
export function dateiname(titel: string, heute = new Date()): string {
  const datum = alsIso(heute);
  const sauber = titel.replace(/\s+/g, " ").trim().slice(0, 120) || "Scan";
  return `${sauber} (Scan ${datum}).pdf`;
}

export function seitenInReihenfolge(s: Sitzung) {
  return s.aufnahmen.flatMap((a) => a.seiten);
}

/** Die Texte der Seiten und das Buch als Markdown (auch zum Herunterladen). */
export async function textExport(sitzung: Sitzung): Promise<{ texte: string[]; markdown: string }> {
  const a = sitzung.angaben ?? {};
  const texte: string[] = [];
  const unsicher: boolean[] = [];
  for (const s of seitenInReihenfolge(sitzung)) {
    const ocr = await textLaden(s.id);
    texte.push(ocr?.text ?? "");
    unsicher.push(!!ocr && seitePruefen(s.befund, { sicherheit: ocr.sicherheit, woerter: ocr.woerter.length }).art === "pruefen");
  }
  const markdown = markdownBauen({
    titel: a.titel || sitzung.weiche?.titel || "Scan", autor: a.autor, jahr: a.jahr, zaehlung: a.zaehlung,
    datum: heuteIso(),
    seiten: texte.map((text, i) => ({ text, unsicher: unsicher[i] })),
  });
  return { texte, markdown };
}

/**
 * Macht aus den Aufnahmen eine Quelle: PDF bauen, nach SharePoint laden, der
 * Weiche folgen (an eine Quelle hängen, neue Quelle, Posteingang, Seiten einer
 * Quelle ersetzen) und den erkannten Text für die Suche ablegen.
 *
 * Die Schritte vermerken sich in `stand`: Scheitert etwa das Anlegen der
 * Quelle, wird beim nächsten Versuch nicht ein zweites Mal hochgeladen.
 *
 * @param nachts Seiten ohne Text liest der Server: Die Datei wird dafür
 *               vorgemerkt.
 */
export async function abschliessen(
  sitzung: Sitzung,
  stand: AbschlussStand,
  melden: (schritt: Schritt, anteil: number, stand: AbschlussStand) => void,
  nachts = false
): Promise<AbschlussStand> {
  const weiche = sitzung.weiche;
  if (!weiche) throw new Error("Es ist nicht festgelegt, wohin der Scan gehört.");
  const seiten = seitenInReihenfolge(sitzung);
  if (seiten.length === 0) throw new Error("Es gibt noch keine Seiten.");
  const st: AbschlussStand = { ...stand };

  if (weiche.art === "ersetzen" && seiten.length !== weiche.seiten.length) {
    throw new Error(`Fotografiert sind ${seiten.length} Seiten, ersetzt werden sollen ${weiche.seiten.length}.`);
  }

  const a = sitzung.angaben ?? {};
  const titel = weiche.art === "ersetzen" ? `${weiche.titel} – neue Seiten ${weiche.seiten.join(", ")}` : a.titel || weiche.titel;
  if (!titel) throw new Error("Der Titel fehlt.");
  // Die neuen Seiten gehen über den Posteingang; den Text liest der Server beim Einsetzen.
  const imEingang = weiche.art === "eingang" || weiche.art === "ersetzen";
  const { texte, markdown } = await textExport(sitzung);
  if (!st.driveItemId) {
    const pdfSeiten: PdfSeite[] = [];
    for (const [i, s] of seiten.entries()) {
      const bild = await dateiLaden(s.bildId);
      if (!bild) throw new Error(`Das Bild von Seite ${i + 1} fehlt im Zwischenspeicher.`);
      const ocr = await textLaden(s.id);
      pdfSeiten.push(await fuersPdf(bild, s.breite, s.hoehe, ocr?.woerter));
      melden("pdf", (i + 1) / seiten.length / 2, st);
    }
    const bytes = await pdfBauen(pdfSeiten, {
      titel,
      autor: a.autor,
      thema: [a.autor, titel, a.jahr].filter(Boolean).join(", "),
      stichwoerter: ["DileHi", "Quellensammlung", ...("epoch" in weiche ? [weiche.epoch] : []), ...(a.jahr ? [a.jahr] : [])],
      schrift: await schriftLaden(),
      zaehlung: a.zaehlung,
    });
    melden("pdf", 1, st);

    const datei = new File([bytes as BlobPart], dateiname(titel), { type: "application/pdf" });
    const item: DriveItem = await uploadToSharePoint(
      datei,
      "epoch" in weiche ? weiche.epoch : "",
      (anteil) => melden("hochladen", anteil, st),
      fetch,
      imEingang
    );
    st.driveItemId = item.id;
    st.dateiName = item.name;
    melden("hochladen", 1, st);
  }

  // Das Markdown ist eine Zugabe und darf den Scan nicht scheitern lassen.
  // Im Posteingang erschiene es als weitere Datei ohne Quelle.
  if (!st.markdownErledigt && !imEingang) {
    try {
      const name = (st.dateiName ?? dateiname(titel)).replace(/\.pdf$/i, "") + ".md";
      await uploadToSharePoint(new File([markdown], name, { type: "text/markdown" }), weiche.epoch, () => undefined, fetch, false);
    } catch { /* ohne Markdown */ }
    st.markdownErledigt = true;
  }

  if (!st.zugeordnet) {
    melden("zuordnen", 0, st);
    if (weiche.art === "neu") {
      const { id } = await registerSource({
        driveItemId: st.driveItemId!, title: titel, epoch: weiche.epoch, folderId: weiche.folderId,
      });
      st.quelleId = id;
    } else if (weiche.art === "quelle") {
      await attachFile(weiche.sourceId, st.driveItemId!);
      st.quelleId = weiche.sourceId;
    } else if (weiche.art === "ersetzen") {
      await seitenTauschBestellen(weiche.sourceId, weiche.seiten, st.driveItemId!);
      st.quelleId = weiche.sourceId;
    }
    st.zugeordnet = true;
    melden("zuordnen", 1, st);
  }

  if (!st.textAbgelegt && weiche.art !== "ersetzen") {
    melden("text", 0, st);
    // Trennungen zusammengeführt, damit „wurde“ auch das gedruckte „wur-⏎de“ findet.
    if (texte.some((t) => t.trim())) await legeTextAb(st.driveItemId!, texte.map(lesetext));
    st.textAbgelegt = true;
  }
  if (nachts && weiche.art !== "ersetzen" && !st.nachtsBestellt && texte.some((t) => !t.trim())) {
    await textNachtsBestellen(st.driveItemId!);
    st.nachtsBestellt = true;
  }
  melden("fertig", 1, st);
  return st;
}
