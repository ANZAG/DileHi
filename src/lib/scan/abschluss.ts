import { attachFile, registerSource, uploadToSharePoint, type DriveItem } from "@/lib/sharePointFiles";
import { pdfBauen, type PdfSeite } from "./pdf";
import { seitenTauschBestellen, textNachtsBestellen } from "@/daten/quellen";
import { dateiLaden, type Sitzung } from "./speicher";
import { alsIso } from "@/lib/datum";

/** Wie weit der Abschluss gekommen ist; ein neuer Versuch überspringt Erledigtes. */
export interface AbschlussStand {
  driveItemId?: string;
  dateiName?: string;
  quelleId?: string;
  zugeordnet?: boolean;
  /** Das Lesen und Prüfen der Seiten ist beim Server bestellt. */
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
async function fuersPdf(bild: Blob, breite: number, hoehe: number): Promise<PdfSeite> {
  const f = PDF_MAX / Math.max(breite, hoehe);
  if (f >= 1 || typeof createImageBitmap === "undefined") return { jpeg: new Uint8Array(await bild.arrayBuffer()), breite, hoehe };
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
  return { jpeg: new Uint8Array(await klein.arrayBuffer()), breite: b, hoehe: h };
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

/**
 * Macht aus den Aufnahmen eine Quelle: PDF bauen, nach SharePoint laden, der
 * Weiche folgen (an eine Quelle hängen, neue Quelle, Posteingang, Seiten einer
 * Quelle ersetzen) und beim Server bestellen, dass er den Text liest.
 *
 * Das PDF trägt keinen Text vom Gerät: Den Text aller Seiten liest der
 * Server, damit ein Buch gleich behandelt wird, ob am Handy oder am Rechner
 * fotografiert. Dabei prüft er jede Seite und legt neben das PDF den Text
 * als Markdown.
 *
 * Die Schritte vermerken sich in `stand`: Scheitert etwa das Anlegen der
 * Quelle, wird beim nächsten Versuch nicht ein zweites Mal hochgeladen.
 */
export async function abschliessen(
  sitzung: Sitzung,
  stand: AbschlussStand,
  melden: (schritt: Schritt, anteil: number, stand: AbschlussStand) => void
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
  if (!st.driveItemId) {
    const pdfSeiten: PdfSeite[] = [];
    for (const [i, s] of seiten.entries()) {
      const bild = await dateiLaden(s.bildId);
      if (!bild) throw new Error(`Das Bild von Seite ${i + 1} fehlt im Zwischenspeicher.`);
      pdfSeiten.push(await fuersPdf(bild, s.breite, s.hoehe));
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

  if (weiche.art !== "ersetzen" && !st.nachtsBestellt) {
    melden("text", 0, st);
    await textNachtsBestellen(st.driveItemId!);
    st.nachtsBestellt = true;
  }
  melden("fertig", 1, st);
  return st;
}
