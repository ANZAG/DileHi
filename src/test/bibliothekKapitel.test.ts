import { describe, expect, it } from "vitest";
import {
  ankerVon, formenFuer, genannteBilder, kapitelMaengel, kapitelbloecke, kapitelstellen, schalterFuer, sichtbareKapitel, urteilFuer,
  type Ausfuehrung, type Figurdaten, type Figurzustand, type Kapiteltext,
} from "@/lib/bibliothekKapitel";
import { artVon, dateiLesen } from "@/lib/bibliothekDateien";
import { belegeIn, belegnummern, kurztitel } from "@/neu/hooks/useKapiteltext";

/** Ausgearbeitete Kapitel: Blöcke im Text, Figur, Auslage und Belege. */

const TEXT = `Anfang mit Beleg TST-0001.

### Größe & Maß

\`\`\`bilder rand
TST-T4 | Ein Helm TST-0002 | Museum | Helm von vorn
TST/mantel.webp | Ein Mantel
\`\`\`

\`\`\`zeitleiste
1916 | Aufstellung | mit Strich TST-0001
\`\`\`

\`\`\`unbekannt
bleibt stehen
\`\`\`

\`\`\`figur
\`\`\`
`;

const blick = { dreh: 0, ziel: [0, 90, 0] as [number, number, number], hoch: 200 };
const figur: Figurdaten = {
  modell: "TST/figur.glb", standbild: "TST/figur.webp", titel: "T", text: "x", koerper: "koerper", blicke: { ganz: blick, zerlegt: blick },
  stuecke: [
    { id: "kopf", name: "Kopf", titel: "Kopf", text: "", form: "helm", blick, foto: { bild: "TST/helm.jpg" } },
    { id: "rock", name: "Rock", titel: "Rock", text: "", blick },
    { id: "koppel", name: "Koppel", titel: "Koppel", text: "", blick },
  ],
  regeln: [
    { stueck: "rock", form: "offen", wenn: { ohne: "koppel" } },
    { stueck: "rock", form: "lager", wenn: { anlass: "lager", kopf: "muetze" } },
    { stueck: "koppel", form: "leer", wenn: { tasche: "nein" } },
  ],
};
const zustand = (mehr: Partial<Figurzustand> = {}): Figurzustand =>
  ({ getragen: ["kopf", "rock", "koppel"], wahl: {}, anlass: "graben", schalter: { tasche: true }, zerlegt: false, ...mehr });

describe("Blöcke", () => {
  it("liest Text, Überschriften und Blöcke in ihrer Reihenfolge und lässt Unbekanntes stehen", () => {
    const bloecke = kapitelbloecke(TEXT.replace(/\n/g, "\r\n"));
    expect(bloecke.map((b) => b.art)).toEqual(["text", "ueberschrift", "bilder", "zeitleiste", "text", "figur"]);
    expect(bloecke[2]).toEqual({ art: "bilder", weise: "rand", bilder: [
      { bild: "TST-T4", text: "Ein Helm TST-0002", quelle: "Museum", alt: "Helm von vorn" },
      { bild: "TST/mantel.webp", text: "Ein Mantel", quelle: "", alt: "" }] });
    expect(bloecke[3]).toMatchObject({ zeilen: [{ wann: "1916", text: "Aufstellung | mit Strich TST-0001" }] });
    expect(bloecke[4]).toMatchObject({ text: expect.stringContaining("bleibt stehen") });
    expect(kapitelstellen(bloecke)).toEqual([{ anker: "groesse-mass", titel: "Größe & Maß" }, { anker: "ankleiden", titel: "Ankleiden" }]);
    expect(kapitelbloecke(null)).toEqual([]);
  });

  it("verlangt zu jedem Spiel im Text eine Anleitung und umgekehrt", () => {
    const spiel = (id: string, name: string) => ({ id, name, text: "", schritte: [{ titel: "", text: "" }] });
    const bloecke = kapitelbloecke("```spiel\nmuehle\nschach\n```");
    expect(bloecke).toEqual([{ art: "spiel", spiele: ["muehle", "schach"] }]);
    expect(kapitelMaengel(bloecke, { spiele: [spiel("muehle", "Mühle"), spiel("schach", "Schach")] })).toEqual([]);
    expect(kapitelMaengel(bloecke, { spiele: [spiel("muehle", "Mühle"), spiel("ball", "Ball")] }))
      .toEqual([expect.stringContaining("schach"), expect.stringContaining("Ball steht in den Kopfdaten, aber nicht im Text")]);
  });

  it("macht aus Überschriften lesbare Adressen", () => {
    expect(ankerVon("„Stramme Hunde“ – über Größe")).toBe("stramme-hunde-ueber-groesse");
  });

  it("nennt Bilder und Tafeln getrennt und jedes nur einmal", () => {
    expect(genannteBilder(kapitelbloecke(TEXT), { figur })).toEqual({
      pfade: ["TST/mantel.webp", "TST/figur.glb", "TST/figur.webp", "TST/helm.jpg"], tafeln: ["TST-T4"] });
  });

  it("meldet, was nicht zusammenpasst", () => {
    expect(kapitelMaengel(kapitelbloecke(TEXT), { figur })).toEqual([]);
    expect(kapitelMaengel(kapitelbloecke(TEXT), {})).toEqual([expect.stringContaining("fehlt in den Kopfdaten")]);
    expect(kapitelMaengel(kapitelbloecke("```bilder\n../geheim.jpg | x\n```\n```vergleich\nA | TST/a.jpg\n```"), { figur, liste: [{ name: "Hut", figur: "hut" }] }))
      .toEqual([expect.stringContaining("../geheim.jpg"), expect.stringContaining("genau zwei"), expect.stringContaining("hut")]);
  });
});

describe("Blöcke zum Ansehen und Umdrehen", () => {
  const erster = (text: string) => kapitelbloecke(text)[0];
  const zaun = (kopf: string, ...zeilen: string[]) => `\`\`\`${kopf}\n${zeilen.join("\n")}\n\`\`\`\n`;

  it("liest Stellen, Stufen, Anzahl, Spalten und Kette", () => {
    expect(erster(zaun("stellen", "TST-T1 | Lager", "12,5 40 | Küche | mit Strich | dahinter"))).toMatchObject({
      bild: { bild: "TST-T1" }, stellen: [{ x: 12.5, y: 40, name: "Küche", text: "mit Strich | dahinter" }] });
    expect(erster(zaun("stufen", "Abt", "**Cellerar**: Vorräte | Prior"))).toEqual({ art: "stufen", stufen: [
      [{ name: "Abt", text: "", hervor: false }],
      [{ name: "Cellerar", text: "Vorräte", hervor: true }, { name: "Prior", text: "", hervor: false }]] });
    expect(erster(zaun("hinweis", "Unsere Zeichnung. (TST-0001)"))).toEqual({ art: "hinweis", text: "Unsere Zeichnung. (TST-0001)" });
    expect(erster(zaun("anzahl", "Maurer | 12"))).toEqual({ art: "anzahl", zeilen: [{ name: "Maurer", zahl: 12 }] });
    expect(erster(zaun("spalten", "#### Eins", "- a", "#### Zwei", "- b"))).toEqual({ art: "spalten", spalten: ["#### Eins\n- a", "#### Zwei\n- b"] });
    expect(erster(zaun("kette", "Korps | oben | I / **II** 3"))).toEqual({ art: "kette", glieder: [
      { name: "Korps", text: "oben", teile: [{ name: "I", breite: 1, hervor: false }, { name: "II", breite: 3, hervor: true }] }] });
  });

  it("kennt Bilder zum Umdrehen, Figuren und Zeilen fürs Handy", () => {
    expect(erster(zaun("bilder figuren zeilen", "TST/a.webp | **Abt** Stab / Ring"))).toMatchObject({ weise: "figuren", zeilen: true });
    expect(erster(zaun("bilder wenden", "TST/a.jpg | x | | | TST/b.jpg"))).toMatchObject({ weise: "wenden", bilder: [{ rueckseite: "TST/b.jpg" }] });
    expect(erster(zaun("bilder klein zeilen", "TST/a.jpg | x"))).toMatchObject({ weise: "klein", zeilen: true });
  });

  it("nennt auch Titelbild, Linien, Handybilder, Modelle und Blätter, denn ohne sie fehlt beim Einlesen das Bild", () => {
    const data: Kapiteltext["data"] = {
      titelbild: { bild: "TST/titel.jpg" }, handybilder: { "TST/karte.webp": "TST/karte-handy.webp" },
      linien: [{ bild: "TST/karte.webp", ohne: "TST/ohne.webp", feld: [0, 0, 1, 1], wege: [{ d: "M0 0", breite: 1 }] }],
      modelle: { gruppen: [{ id: "g", name: "G", stuecke: [{ id: "s", name: "S", tafel: "TST-T9", ansichten: [{ name: "a", modell: "TST/s.glb" }] }] }] },
      blaetter: { gruppen: [{ id: "g", name: "G", blaetter: [{ nr: 1, titel: "B", schritte: [{ bild: "TST/b1.webp", text: "" }] }] }] },
    };
    const genannt = genannteBilder(kapitelbloecke(zaun("bilder karte", "TST/karte.webp | Karte")), data);
    expect(genannt.tafeln).toEqual(["TST-T9"]);
    expect(genannt.pfade.sort()).toEqual(["TST/b1.webp", "TST/karte-handy.webp", "TST/karte.webp", "TST/ohne.webp", "TST/s.glb", "TST/titel.jpg"]);
  });

  it("meldet, was an ihnen fehlt", () => {
    const bloecke = kapitelbloecke([
      zaun("bilder wenden", "TST/a.jpg | x"), zaun("stellen", "TST-T1", "120 4 | weit draußen"), zaun("kette", "Korps | | I / II"), zaun("anzahl", "Maurer | viele"), zaun("modelle"),
    ].join("\n"));
    const maengel = kapitelMaengel(bloecke, { linien: [{ bild: "TST/fehlt.webp", ohne: "TST/o.webp", feld: [0, 0, 1, 1], wege: [{ d: "M0 0", breite: 1 }] }] });
    expect(maengel.map((m) => m.split(":")[0])).toEqual(["bilder wenden", "stellen", "kette", "anzahl", "modelle", "linien"]);
  });
});

describe("Figur", () => {
  it("trägt die Anfangsformen, bis Wahl, Anlass oder ein fehlendes Stück etwas ändert", () => {
    expect(formenFuer(figur, zustand())).toEqual({ kopf: "helm", rock: "standard", koppel: "standard" });
    expect(formenFuer(figur, zustand({ getragen: ["kopf", "rock"] })).rock).toBe("offen");
    expect(formenFuer(figur, zustand({ anlass: "lager" })).rock).toBe("standard");
    expect(formenFuer(figur, zustand({ anlass: "lager", wahl: { kopf: "muetze" } }))).toMatchObject({ kopf: "muetze", rock: "lager" });
    expect(formenFuer(figur, zustand({ schalter: { tasche: false } })).koppel).toBe("leer");
  });

  it("gibt je Anlass ein Urteil und sonst das allgemeine", () => {
    const art: Ausfuehrung = { form: "m", name: "M", urteil: { lager: { urteil: "passt", text: "ja" }, "*": { urteil: "passt nicht", text: "nein" } } };
    expect(urteilFuer(art, "lager").urteil).toBe("passt");
    expect(urteilFuer(art, "graben").urteil).toBe("passt nicht");
  });

  it("bietet einen Schalter nur bei den Anlässen an, für die er gilt", () => {
    const band = { id: "band", name: "Band", an: "Mit", aus: "Ohne", bei: ["lager"] };
    const art: Ausfuehrung = { form: "m", name: "M", urteil: {}, schalter: [band] };
    expect(schalterFuer(art, "lager")).toEqual([band]);
    expect(schalterFuer(art, "heimat")).toEqual([]);
    expect(schalterFuer({ ...art, schalter: undefined }, "lager")).toEqual([]);
  });
});

describe("Belege", () => {
  it("zählt im Kapitel durch, derselbe Beleg behält seine Zahl", () => {
    expect(belegeIn("A TST-0003, B TST-T4, C TST-0003")).toEqual(["TST-0003", "TST-T4"]);
    expect([...belegnummern(kapitelbloecke(TEXT), {})]).toEqual([["TST-0001", 1], ["TST-0002", 2]]);
  });

  it("zählt auch Belege in kleinen Hinweisen", () => {
    expect([...belegnummern(kapitelbloecke("```hinweis\nSiehe TST-0009.\n```"), {})]).toEqual([["TST-0009", 1]]);
  });

  it("kürzt Quellen auf Name und Jahr", () => {
    expect(kurztitel({ title: "Kraus, Jürgen: Die deutsche Armee im Ersten Weltkrieg", year: "2004" })).toBe("Kraus 2004");
    expect(kurztitel({ title: "Muster, A. / Beispiel, B.: Ein Buch", year: "1997" })).toBe("Muster u. a. 1997");
    expect(kurztitel({ title: "Feldpionierdienst 1911 (Entwurf)", year: "1911" })).toBe("Feldpionierdienst 1911");
  });
});

describe("wer was sieht", () => {
  const k = (id: string, chapter: number, status: Kapiteltext["status"]) => ({ id, presentation_id: id.split("-")[0], chapter, status }) as Kapiteltext;
  it("Entwürfe nur, wenn sie eingeblendet sind, und nur aus dem eigenen Band", () => {
    const alle = [k("TST-kapitel-1", 1, "ready"), k("TST-kapitel-2", 2, "draft"), k("XYZ-kapitel-3", 3, "ready")];
    expect([...sichtbareKapitel(alle, "TST", false).keys()]).toEqual([1]);
    expect([...sichtbareKapitel(alle, "TST", true).keys()]).toEqual([1, 2]);
  });
});

describe("Datei", () => {
  it("liegt im Ordner kapitel", () => {
    expect(artVon("Bibliothek/kapitel/TST/TST-kapitel-8.md")).toBe("kapitel");
    expect(artVon("Bibliothek/kapitel/_alt/TST-kapitel-8.md")).toBeNull();
    expect(dateiLesen("---\nid: TST-kapitel-0\nkapitel: 0\n---\nEinstieg.").daten).toMatchObject({ id: "TST-kapitel-0" });
  });
});
