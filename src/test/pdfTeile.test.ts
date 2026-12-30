import { describe, expect, it } from "vitest";
import { PDFDocument, PDFName } from "pdf-lib";
import { inTeile } from "@/lib/scan/pdfTeile";

/** Ein PDF, dessen Seiten so viele Bytes mitbringen wie angegeben. Die Seitenhöhe verrät die Seitenzahl. */
async function buch(groessen: number[]): Promise<Uint8Array> {
  const pdf = await PDFDocument.create();
  pdf.setTitle("Baubetrieb");
  groessen.forEach((groesse, i) => {
    const seite = pdf.addPage([300, 401 + i]);
    seite.node.set(PDFName.of("Bild"), pdf.context.register(pdf.context.stream(new Uint8Array(groesse).fill(65))));
  });
  return pdf.save();
}

const seitenIn = async (bytes: Uint8Array) => (await PDFDocument.load(bytes)).getPages().map((s) => s.getHeight() - 400);
const bereich = (von: number, bis: number) => Array.from({ length: bis - von + 1 }, (_, i) => von + i);

describe("inTeile", () => {
  it("teilt an vollen Zehnern und verliert keine Seite", async () => {
    const teile = await inTeile(await buch(new Array(45).fill(1000)), 28_000);
    expect(teile.map((t) => [t.von, t.bis])).toEqual([[1, 20], [21, 40], [41, 45]]);
    for (const t of teile) {
      expect(t.bytes.length).toBeLessThan(28_000);
      expect(await seitenIn(t.bytes)).toEqual(bereich(t.von, t.bis));
    }
  });

  it("teilt weiter, wo viele grosse Bilder zusammenkommen", async () => {
    const teile = await inTeile(await buch([...new Array(20).fill(500), ...new Array(10).fill(9000)]), 40_000);
    expect(teile.every((t) => t.bytes.length < 40_000)).toBe(true);
    expect(teile.flatMap((t) => bereich(t.von, t.bis))).toEqual(bereich(1, 30));
  });

  it("lässt eine einzelne zu grosse Seite ganz", async () => {
    const teile = await inTeile(await buch([100, 50_000, 100]), 20_000);
    expect(teile.map((t) => [t.von, t.bis])).toEqual([[1, 1], [2, 2], [3, 3]]);
  });

  it("nennt die Seiten im Titel", async () => {
    const [teil] = await inTeile(await buch([100, 100]), 20_000);
    expect((await PDFDocument.load(teil.bytes, { updateMetadata: false })).getTitle()).toBe("Baubetrieb, PDF-Seiten 1–2");
  });
});
