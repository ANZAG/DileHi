import { describe, expect, it, vi } from "vitest";
import jpeg from "jpeg-js";
import { PDFDocument, PDFName, PDFNumber, PDFRawStream } from "pdf-lib";
import { gueltigeLesefassung } from "@/daten/quellen";
import { lesefassungBauen, type Verkleinern } from "@/lib/scan/lesefassung";
import { LESEFASSUNG_AB, lesefassungFehlt, lesefassungGilt } from "../../supabase/functions/_shared/lesefassung";

function bild(breite: number, hoehe: number, qualitaet = 95): Uint8Array {
  const data = Buffer.alloc(breite * hoehe * 4);
  for (let i = 0; i < data.length; i += 4) {
    data[i] = (i * 7919) % 256; data[i + 1] = (i * 104729) % 256; data[i + 2] = (i * 31) % 256; data[i + 3] = 255;
  }
  return new Uint8Array(jpeg.encode({ data, width: breite, height: hoehe }, qualitaet).data);
}

async function buch(aendern?: (b: PDFRawStream) => void): Promise<Uint8Array> {
  const pdf = await PDFDocument.create();
  pdf.setTitle("Königliches Buch");
  for (const [b, h] of [[500, 700], [40, 40]]) {
    const seite = pdf.addPage([300, 420]);
    seite.drawImage(await pdf.embedJpg(bild(b, h)), { x: 0, y: 0, width: 300, height: 420 });
    seite.drawText("Regiment Nassau", { x: 20, y: 200 });
  }
  await pdf.flush();
  if (aendern) for (const b of bilder(pdf)) aendern(b);
  return pdf.save();
}

const bilder = (pdf: PDFDocument) => pdf.context.enumerateIndirectObjects().map(([, o]) => o)
  .filter((o): o is PDFRawStream => o instanceof PDFRawStream && o.dict.get(PDFName.of("Subtype")) === PDFName.of("Image"));
const breiten = async (bytes: Uint8Array) =>
  bilder(await PDFDocument.load(bytes)).map((b) => (b.dict.get(PDFName.of("Width")) as PDFNumber).asNumber()).sort((a, b) => a - b);

const halb: Verkleinern = async (b) => ({ jpeg: bild(b.breite / 2, b.hoehe / 2, 40), breite: b.breite / 2, hoehe: b.hoehe / 2, farben: 3 });

describe("lesefassungBauen", () => {
  it("rechnet grosse Bilder klein und lässt Seiten, Text und Angaben stehen", async () => {
    const alt = await buch();
    const { bytes, lohnt, bilder: gezaehlt } = await lesefassungBauen(alt, halb);
    expect(await breiten(bytes)).toEqual([40, 250]);
    expect(lohnt).toBe(true);
    expect(gezaehlt).toEqual({ DCTDecode: { klein: 1, alle: 2 } });
    const inhalt = async (b: Uint8Array) => {
      const pdf = await PDFDocument.load(b, { updateMetadata: false });
      return [pdf.getTitle(), pdf.getPages().map((s) => [s.getSize(), String(s.node.Contents())])];
    };
    expect(await inhalt(bytes)).toEqual(await inhalt(alt));
  });

  it("lässt ein Bild stehen, das nicht kleiner wird, andere Farben bekäme oder sich nicht lesen lässt", async () => {
    const alt = await buch();
    const faelle: Verkleinern[] = [
      async (b) => ({ jpeg: b.daten, breite: b.breite, hoehe: b.hoehe, farben: 3 }),
      async () => ({ jpeg: bild(20, 20), breite: 20, hoehe: 20, farben: 1 }),
      async () => null,
    ];
    for (const f of faelle) {
      const { bytes, lohnt } = await lesefassungBauen(alt, f);
      expect(await breiten(bytes)).toEqual([40, 500]);
      expect(lohnt).toBe(false);
    }
  });

  it("rührt Bilder mit umgedrehten Farbwerten oder vier Farben nicht an", async () => {
    const nie = vi.fn(halb);
    await lesefassungBauen(await buch((b) => b.dict.set(PDFName.of("Decode"), b.dict.context.obj([1, 0, 1, 0, 1, 0]))), nie);
    await lesefassungBauen(await buch((b) => b.dict.set(PDFName.of("ColorSpace"), PDFName.of("DeviceCMYK"))), nie);
    expect(nie).not.toHaveBeenCalled();
  });
});

describe("Welche Quelle eine Lesefassung braucht", () => {
  const gross = { file_name: "a.pdf", mime_type: null, file_size: LESEFASSUNG_AB + 5 };
  const zeile = { item_id: "x", of_size: gross.file_size, error: null, tried_at: "2026-12-29T10:00:00Z", parts_of_size: gross.file_size };
  const jetzt = Date.parse("2026-12-30T10:00:00Z");

  it("grosse PDFs ohne Fassung und solche, deren Datei sich geändert hat", () => {
    expect(lesefassungFehlt(gross, undefined, jetzt)).toBe(true);
    expect(lesefassungFehlt(gross, zeile, jetzt)).toBe(false);
    expect(lesefassungFehlt(gross, { ...zeile, of_size: 0 }, jetzt)).toBe(true);
    expect(lesefassungFehlt({ ...gross, file_size: LESEFASSUNG_AB - 1 }, undefined, jetzt)).toBe(false);
    expect(lesefassungFehlt({ ...gross, file_name: "a.zip" }, undefined, jetzt)).toBe(false);
  });

  it("„lohnt sich nicht“ ist erledigt, ein Fehler ruht eine Woche", () => {
    expect(lesefassungFehlt(gross, { ...zeile, item_id: null }, jetzt)).toBe(false);
    const fehler = { ...zeile, item_id: null, of_size: 0, error: "Netz" };
    expect(lesefassungFehlt(gross, fehler, jetzt)).toBe(false);
    expect(lesefassungFehlt(gross, fehler, jetzt + 8 * 86_400_000)).toBe(true);
  });

  it("auch, wenn nur die Teile fehlen; nach einem Fehler ruht das eine Woche", () => {
    const ohneTeile = { ...zeile, parts_of_size: null };
    expect(lesefassungFehlt(gross, ohneTeile, jetzt)).toBe(true);
    const gescheitert = { ...ohneTeile, parts_tried_at: "2026-12-30T09:00:00Z" };
    expect(lesefassungFehlt(gross, gescheitert, jetzt)).toBe(false);
    expect(lesefassungFehlt(gross, gescheitert, jetzt + 8 * 86_400_000)).toBe(true);
  });

  it("eine veraltete Fassung wird nicht mehr gezeigt", () => {
    expect(lesefassungGilt(zeile, gross.file_size)).toBe("x");
    expect(lesefassungGilt(zeile, gross.file_size + 1)).toBeNull();
    expect(lesefassungGilt({ item_id: "x", of_size: 0 }, null)).toBeNull();
    const alle = new Map([["q", { groesse: 9e6, vonGroesse: 5e7 }]]);
    expect(gueltigeLesefassung({ id: "q", file_size: 5e7 }, alle)?.groesse).toBe(9e6);
    expect(gueltigeLesefassung({ id: "q", file_size: 6e7 }, alle)).toBeNull();
    expect(gueltigeLesefassung({ id: "p", file_size: 5e7 }, alle)).toBeNull();
  });
});
