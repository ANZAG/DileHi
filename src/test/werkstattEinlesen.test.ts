// @vitest-environment node
import { describe, expect, it } from "vitest";
import { parse } from "yaml";
import { gehoertDazu, zielVon } from "../../supabase/functions/_shared/bandablage";
import { auswahl, type Banddatei, bildzeilen, eintraegeLesen, maengel, neueQuellen, ordnerFuer } from "../../supabase/functions/mcp/einlesen";

/** Was die Bücherwerkstatt ablegen und einlesen darf: nur ihren Band, nie einen anderen. */

const datei = (path: string, text?: string): Banddatei => ({ id: path, path, size: 1, etag: "1", modified: null, width: null, height: null, text });
const md = (path: string, kopf: string, text = "") => datei(path, `---\n${kopf}\n---\n${text}`);

describe("Wohin abgelegt werden darf", () => {
  const darf = (pfad: string, kennung = "TISCH") => gehoertDazu(pfad, zielVon(kennung));

  it("lässt alles zu, woraus ein Band besteht", () => {
    for (const pfad of [
      "darstellungen/TISCH.md", "karten/TISCH/TISCH-0001.md", "themen/TISCH/TISCH-ausruestung-loeffel.md",
      "kapitel/TISCH/TISCH-kapitel-0.md", "kapitel/TISCH/TISCH-kapitel-10.md",
      "bilder/TISCH/TISCH-T12.md", "bilder/TISCH/T12_m1.glb", "bilder/TISCH/Loeffel_Mainz.jpg",
    ]) expect(darf(pfad), pfad).toEqual({});
  });

  it("weist fremde Bände, Umwege und andere Dateiarten ab", () => {
    for (const pfad of [
      "", "darstellungen/ZEB.md", "karten/ZEB/ZEB-0001.md", "karten/TISCH/ZEB-0001.md", "bilder/ZEB/T1.jpg",
      "karten/TISCH/../ZEB/ZEB-0001.md", "bilder/TISCH/../ZEB/T1.jpg", "/darstellungen/TISCH.md", "bilder/TISCH/unter/T1.jpg",
      "kapitel/TISCH/TISCH-kapitel-11.md", "bilder/TISCH/skript.html", "bilder/TISCH/T1.svg", "darstellungen/TISCH.md\n", "_arbeit/TISCH/a.md",
    ]) expect(darf(pfad), pfad).toBeNull();
  });

  it("nennt bei Dateien des Quellenregisters die Quelle", () => {
    expect(darf("quellen/krueger-2002.md")).toEqual({ quelle: "krueger-2002" });
    expect(darf("bilder/krueger-2002/s014.png")).toEqual({ quelle: "krueger-2002" });
  });

  it("gibt einem 3D-Objekt nur seine Tafel", () => {
    for (const pfad of ["bilder/ZEB/ZEB-T45.md", "bilder/ZEB/T45.jpg", "bilder/ZEB/T45_m1.glb"]) expect(darf(pfad, "ZEB-T45"), pfad).toEqual({});
    for (const pfad of ["bilder/ZEB/ZEB-T4.md", "bilder/ZEB/T451.jpg", "darstellungen/ZEB.md", "quellen/neu.md"]) expect(darf(pfad, "ZEB-T45"), pfad).toBeNull();
  });
});

describe("Einlesen", () => {
  it("nimmt nur neue Quellen mit", () => {
    const dateien = ["quellen/alt.md", "quellen/neu.md", "darstellungen/TISCH.md", "darstellungen/ZEB.md"].map((p) => datei(p));
    const eigene = auswahl(dateien, "TISCH", new Set(["alt"]));
    expect(eigene.map((d) => d.path)).toEqual(["quellen/neu.md", "darstellungen/TISCH.md"]);
    expect(neueQuellen(eigene)).toEqual(["neu"]);
    expect(ordnerFuer("ZEB-T45")).toEqual(["bilder/ZEB"]);
  });

  it("ordnet so, dass Verweise auf Vorhandenes zeigen", () => {
    const { eintraege, fehler } = eintraegeLesen([
      md("kapitel/TISCH/TISCH-kapitel-1.md", "id: TISCH-kapitel-1\ndarstellung: TISCH\nstatus: bereit"),
      md("karten/TISCH/TISCH-0001.md", "id: TISCH-0001\ndarstellung: TISCH", "Ein Löffel."),
      md("quellen/neu.md", "id: neu\ntitel: Neu"),
      md("darstellungen/TISCH.md", "id: TISCH\ntitel: Am Tisch"),
    ], "TISCH", parse);
    expect(fehler).toEqual([]);
    expect(eintraege.map((e) => e.art)).toEqual(["darstellung", "quelle", "karte", "kapitel"]);
    expect(eintraege[2]).toMatchObject({ text: "Ein Löffel.", daten: { id: "TISCH-0001" } });
  });

  it("weist eine Datei ab, die sich für eine andere ausgibt", () => {
    const { eintraege, fehler } = eintraegeLesen([
      md("karten/TISCH/TISCH-0001.md", "id: ZEB-0001\ndarstellung: ZEB"),
      md("karten/TISCH/TISCH-0002.md", "id: TISCH-0002\ndarstellung: ZEB"),
      datei("karten/TISCH/TISCH-0003.md", "ohne Kopf"),
      { ...datei("karten/TISCH/TISCH-0004.md"), fehler: "503" },
    ], "TISCH", parse);
    expect(eintraege).toEqual([]);
    expect(fehler.map((f) => f.meldung)).toEqual([
      expect.stringContaining("ZEB-0001"), expect.stringContaining("TISCH sein"), expect.stringContaining("Kopfdaten"), expect.stringContaining("503"),
    ]);
  });

  it("sagt, was noch fehlt", () => {
    const { eintraege } = eintraegeLesen([
      md("darstellungen/TISCH.md", "id: TISCH"),
      md("karten/TISCH/TISCH-0001.md", "id: TISCH-0001\ndarstellung: TISCH"),
      md("kapitel/TISCH/TISCH-kapitel-1.md", "id: TISCH-kapitel-1\ndarstellung: TISCH\nstatus: entwurf", "Löffel [[TISCH-0001]] [[TISCH-0009]] TISCH/T1.jpg TISCH/T2.jpg"),
    ], "TISCH", parse);
    const bilder = bildzeilen([datei("bilder/TISCH/T1.jpg"), datei("karten/TISCH/TISCH-0001.md")]);
    expect(bilder.map((b) => b.path)).toEqual(["TISCH/T1.jpg"]);
    expect(maengel(eintraege, bilder, "TISCH").map((m) => m.meldung)).toEqual([
      "TISCH-0009 gibt es nicht.", "TISCH/T2.jpg liegt nicht im Ordner bilder/.", expect.stringContaining("bereit"),
    ]);
  });
});
