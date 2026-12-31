import { describe, expect, it, vi } from "vitest";
import { kartenVerlinken } from "@/lib/bibliothek";
import { artVon, bilderVerzeichnen, bildpfadVon, dateiLesen, nichtMehrImOrdner, ordnerLesen, warnungen, type BildZeile, type OrdnerDatei } from "@/lib/bibliothekDateien";

/**
 * Den Ordner der Wissensbibliothek lesen, so wie er im OneDrive liegt.
 *
 * Was nicht passieren darf: dass eine Datei aus dem Arbeitsordner als Karte
 * eingespielt wird, oder dass „21“ in den Schlagworten als Zahl ankommt und
 * die Suche es nicht mehr findet.
 */

describe("Kopfdaten", () => {
  it("liest Kopfdaten und Text", () => {
    const { daten, text } = dateiLesen(
      "---\nid: TST-0001\nbereich: 3\nschlagworte: [Falle, \"21\"]\nfundstellen:\n  - quelle: muster\n    seite: \"118\"\n    wortlaut: null\n---\n**Einschränkung:** Text.\n"
    );
    expect(daten).toEqual({
      id: "TST-0001", bereich: 3, schlagworte: ["Falle", "21"],
      fundstellen: [{ quelle: "muster", seite: "118", wortlaut: null }],
    });
    expect(text).toBe("**Einschränkung:** Text.");
  });

  it("lässt ein Datum als Text stehen", () => {
    expect(dateiLesen("---\nstand: 2026-11-09\n---\n").daten.stand).toBe("2026-11-09");
  });

  it("verträgt Windows-Zeilenenden, BOM und leeren Text", () => {
    const { daten, text } = dateiLesen("﻿---\r\nid: X\r\n---\r\n");
    expect(daten).toEqual({ id: "X" });
    expect(text).toBeNull();
  });

  it("meldet fehlende Kopfdaten", () => {
    expect(() => dateiLesen("# Nur Text")).toThrow(/Kopfdaten/);
    expect(() => dateiLesen("---\n- a\n- b\n---\n")).toThrow(/Liste von Feldern/);
  });
});

describe("Ordner", () => {
  it("erkennt die Art am Ordner, auch mit dem Bibliotheksordner davor", () => {
    expect(artVon("Bibliothek/karten/PI21/PI21-0001.md")).toBe("karte");
    expect(artVon("karten/PI21/PI21-0001.md")).toBe("karte");
    expect(artVon("Bibliothek/quellen/becher-2018.md")).toBe("quelle");
    expect(artVon("Bibliothek/darstellungen/PI21.md")).toBe("darstellung");
    expect(artVon("Bibliothek/bilder/PI21/PI21-T27.md")).toBe("bild");
    expect(artVon("Bibliothek\\seiten\\methode.md")).toBe("seite");
  });

  it("übergeht README, Arbeitsordner und Bilder", () => {
    expect(artVon("Bibliothek/README.md")).toBeNull();
    expect(artVon("Bibliothek/_arbeit/notiz.md")).toBeNull();
    expect(artVon("Bibliothek/karten/_alt/PI21-0001.md")).toBeNull();
    expect(artVon("Bibliothek/bilder/PI21/T27.jpg")).toBeNull();
  });

  it("macht aus dem Dateipfad den Bildpfad der Kopfdaten", () => {
    expect(bildpfadVon("Bibliothek/bilder/becher-2018/s29.jpg")).toBe("becher-2018/s29.jpg");
    expect(bildpfadVon("bilder/PI21/T27_a1.JPG")).toBe("PI21/T27_a1.JPG");
    expect(bildpfadVon("Bibliothek/bilder/PI21/T27_m1.glb")).toBe("PI21/T27_m1.glb");
    expect(bildpfadVon("Bibliothek/_arbeit/c1.jpg")).toBeNull();
    expect(bildpfadVon("Bibliothek/bilder/PI21/PI21-T27.md")).toBeNull();
    expect(bildpfadVon("Bibliothek/bilder/x/tief/s1.jpg")).toBeNull();
  });

});

describe("Abgleich mit dem Ordner in SharePoint", () => {
  const datei = (path: string, text?: string): OrdnerDatei => ({
    id: `id-${path}`, path, size: 10, etag: "e", modified: null, width: 100, height: 200, text,
  });
  const karte = (id: string) => `---\nid: ${id}\ndarstellung: TST\n---\n`;

  it("sortiert Einträge zum Einspielen und verzeichnet Bilder", () => {
    const r = ordnerLesen([
      datei("karten/TST/TST-0001.md", karte("TST-0001")),
      datei("quellen/muster.md", "---\nid: muster\n---\n"),
      datei("darstellungen/TST.md", "---\nid: TST\n---\n"),
      datei("bilder/muster/s1.jpg"),
      datei("README.md", "# Liesmich"),
      datei("bilder/muster/s1.txt"),
    ]);
    expect(r.eintraege.map((e) => e.art)).toEqual(["darstellung", "quelle", "karte"]);
    expect(r.bilder).toEqual([{
      path: "muster/s1.jpg", item_id: "id-bilder/muster/s1.jpg", etag: "e", size: 10, width: 100, height: 200, modified_at: null,
    }]);
    expect(r.uebergangen).toBe(2);
    expect(r.fehler).toEqual([]);
  });

  it("meldet doppelte Kennungen und unlesbare Dateien", () => {
    const r = ordnerLesen([
      datei("karten/TST/TST-0001.md", karte("TST-0001")),
      datei("karten/TST/Kopie von TST-0001.md", karte("TST-0001")),
      datei("karten/TST/kaputt.md", "kein Kopf"),
      datei("karten/TST/leer.md"),
    ]);
    expect(r.eintraege).toHaveLength(1);
    expect(r.fehler.map((f) => f.datei).sort()).toEqual([
      "karten/TST/Kopie von TST-0001.md", "karten/TST/kaputt.md", "karten/TST/leer.md",
    ]);
  });

  it("weist auf fehlende, vergessene und zu grosse 3D-Modelle hin", () => {
    const { eintraege, bilder } = ordnerLesen([
      datei("bilder/TST/TST-T1.md", "---\nid: TST-T1\ndarstellung: TST\nmodelle:\n  - {datei: T1_m1.glb, titel: Offen}\n  - {datei: T1_m2.glb, titel: Zu}\n---\n"),
      { ...datei("bilder/TST/T1_m1.glb"), size: 7_240_000 },
      datei("bilder/TST/T3_m1.glb"),
      datei("bilder/TST/T3_m2.glb"),
      datei("bilder/ZWO/T1_m1.glb"),
    ]);
    expect(bilder.map((b) => b.path)).toEqual(["TST/T1_m1.glb", "TST/T3_m1.glb", "TST/T3_m2.glb", "ZWO/T1_m1.glb"]);
    const hinweise = warnungen(eintraege, { karten: [], tafeln: [], themen: [], darstellungen: [], modelle: bilder });
    expect(hinweise).toEqual([
      { datei: "bilder/TST/TST-T1.md", meldung: expect.stringContaining("TST/T1_m2.glb liegt nicht") },
      { datei: "bilder/TST/", meldung: expect.stringMatching(/^2 3D-Modelle stehen auf keiner Bildtafel.*: T3_m1\.glb, T3_m2\.glb\.$/) },
      { datei: "bilder/ZWO/", meldung: expect.stringMatching(/^Ein 3D-Modell steht auf keiner Bildtafel.*: T1_m1\.glb\.$/) },
      { datei: "bilder/TST/T1_m1.glb", meldung: expect.stringContaining("7,2 MB") },
    ]);
  });

  it("findet, was in der Bibliothek steht, aber nicht mehr im Ordner", () => {
    const { eintraege } = ordnerLesen([datei("karten/TST/TST-0001.md", karte("TST-0001"))]);
    expect(nichtMehrImOrdner(eintraege, { karte: ["TST-0001", "TST-0002"], quelle: ["alt"] })).toEqual([
      { art: "quelle", id: "alt" }, { art: "karte", id: "TST-0002" },
    ]);
  });
});

describe("Verweise im Text", () => {
  it("macht Kartenkennungen zu Links", () => {
    expect(kartenVerlinken("siehe PI21-0042.")).toBe("siehe [PI21-0042](/intern/bibliothek/karte/PI21-0042).");
  });

  it("macht Bildtafeln zu Links", () => {
    expect(kartenVerlinken("Foto PI21-T27")).toBe("Foto [PI21-T27](/intern/bibliothek/tafel/PI21-T27)");
  });

  it("lässt bestehende Links und Code in Ruhe", () => {
    expect(kartenVerlinken("[Karte](/x) `PI21-0042`")).toBe("[Karte](/x) `PI21-0042`");
    expect(kartenVerlinken("[PI21-0042](/intern/bibliothek/karte/PI21-0042)"))
      .toBe("[PI21-0042](/intern/bibliothek/karte/PI21-0042)");
  });
});

describe("bilderVerzeichnen", () => {
  const zeile = (path: string): BildZeile =>
    ({ path, item_id: path, etag: null, size: 1, width: null, height: null, modified_at: null });
  const zeilen = ["A/1.jpg", "A/2.jpg", "ohne/1.jpg", "ohne/2.jpg", "TST/T1_m1.glb"].map(zeile);

  it("schreibt alles in einer Anfrage, wenn nichts dagegen spricht", async () => {
    const verzeichne = vi.fn(async () => {});
    expect(await bilderVerzeichnen(zeilen, verzeichne)).toEqual({ verzeichnet: 5, fehler: [] });
    expect(verzeichne).toHaveBeenCalledTimes(1);
  });

  it("ein Ordner ohne Quelle hält die anderen nicht auf und wird Bild für Bild gemeldet", async () => {
    const verzeichne = vi.fn(async (teil: BildZeile[]) => {
      if (teil.some((z) => z.path.startsWith("ohne/"))) throw new Error("Erst die Quelle anlegen.");
    });
    expect(await bilderVerzeichnen(zeilen, verzeichne)).toEqual({
      verzeichnet: 3,
      fehler: ["ohne/1.jpg", "ohne/2.jpg"].map((p) => ({ datei: `bilder/${p}`, meldung: "Erst die Quelle anlegen." })),
    });
    expect(verzeichne).toHaveBeenCalledTimes(1 + 3 + 2);
  });
});
