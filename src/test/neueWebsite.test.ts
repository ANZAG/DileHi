import { describe, expect, it } from "vitest";
import type { OeffentlicherTermin } from "@/daten/veranstaltungen";
import { titelbild } from "@/lib/auffindbarkeit.mjs";
import { gruppiere } from "@/neu/website/aufbau";
import { NEUE_BAUSTEINE } from "@/neu/website/bausteine";
import { alsZeitraum, teileTermine } from "@/neu/website/bausteine/termine";
import { bautMitNeuen, NEUE_NAMEN } from "@/neu/website/namen";
import { zaehleUngelesen } from "@/neu/website/ungelesen";
import { kuerze, zerlege } from "@/neu/website/weiterlesen";
import { STATIONEN } from "@/neu/website/zeitreise/fahrplan";
import { baueKamera, blickZu, jahrZu, platzZu } from "@/neu/website/zeitreise/rechnen";

describe("Bausteine der neuen Website", () => {
  it("sind unter genau den Namen zu finden, an denen die Seite sie erkennt", () => {
    expect(Object.keys(NEUE_BAUSTEINE).sort()).toEqual([...NEUE_NAMEN].sort());
  });

  it("fassen ein Kapitel mit seinen Abschnitten zusammen und enden vor der Galerie", () => {
    const seite = ["Kopfbild", "Kapitel", "Abschnitt", "Thema", "Bilderstreifen", "Kapitel"].map((type) => ({ type }));
    expect(gruppiere(seite).map((g) => g.length)).toEqual([1, 3, 1, 1]);
  });

  it("bietet der Editor je nach Seite an", () => {
    const alt = [{ type: "Textblock" }], neu = [{ type: "Kapitel" }];
    expect(bautMitNeuen({ slug: "neu/verein" }, [], false)).toBe(true);
    expect(bautMitNeuen({ slug: "bisher/verein", design: "bisher" }, alt, true)).toBe(false);
    expect(bautMitNeuen({ slug: "impressum" }, alt, true)).toBe(false);
    expect(bautMitNeuen({ slug: "nassau" }, neu, false)).toBe(true);
    expect(bautMitNeuen({ slug: "frisch" }, [], true)).toBe(true);
  });

  it("zählen ungelesene Texte auch in Listen", () => {
    expect(zaehleUngelesen({ content: [{ props: { durchsehen: true, fragen: [{ durchsehen: true }, { durchsehen: false }] } }] })).toBe(2);
    expect(zaehleUngelesen(null)).toBe(0);
  });
});

describe("Bild für geteilte Links", () => {
  it("ist ein Foto, kein Wappen", () => {
    const daten = { content: [{ props: { bildSchluessel: "wappen" } }, { props: { bildSchluessel: "foto" } }] };
    expect(titelbild(daten, { wappen: { src: "/wappen.svg" }, foto: { src: "/foto.webp" } })?.src).toBe("/foto.webp");
  });
});

describe("Weiterlesen", () => {
  const SATZ = "Am 18. Juni 1815 stehen die Nassauer bei Waterloo in der Linie und halten den Hof bis zum Abend gegen eine große Übermacht. ";

  it("lässt kurze Texte ganz", () => {
    expect(kuerze("<p>Kurz und gut.</p>").gekuerzt).toBe(false);
  });

  it("kürzt am Satzende und nicht am Datum, der Rest bleibt im Dokument", () => {
    const { stuecke, gekuerzt } = kuerze(`<p>${SATZ}${SATZ}${SATZ}</p><p>${SATZ}</p>`);
    expect(gekuerzt).toBe(true);
    expect(stuecke[0].html).toMatch(/Übermacht\.<span class="rest"> Am 18\. Juni/);
    expect(stuecke[1].verborgen).toBe(true);
  });

  it("entfernt Programme aus dem Text", () => {
    expect(zerlege('<p onclick="x()">Gut</p><script>x()</script>').map((s) => s.html)).toEqual(["Gut"]);
  });
});

describe("Termine auf der Startseite", () => {
  const termin = (start_date: string, end_date: string | null = null) => ({ id: start_date, title: start_date, start_date, end_date, all_day: true }) as unknown as OeffentlicherTermin;

  it("zeigen den nächsten kommenden und den jüngsten vergangenen zuerst", () => {
    const { kommende, vergangene } = teileTermine(
      ["2026-05-01T10:00:00", "2027-09-01T10:00:00", "2027-03-01T10:00:00", "2026-10-01T10:00:00"].map((t) => termin(t)), new Date("2027-01-01T12:00:00"));
    expect(kommende.map((t) => t.start_date.slice(0, 7))).toEqual(["2027-03", "2027-09"]);
    expect(vergangene.map((t) => t.start_date.slice(0, 7))).toEqual(["2026-10", "2026-05"]);
  });

  it("stehen als Zeitraum in der Sprache der Seite", () => {
    const t = termin("2026-09-24T12:00:00", "2026-09-27T12:00:00");
    expect(alsZeitraum(t, "de")).toMatch(/^24\.\s?–\s?27\. September 2026$/);
    expect(alsZeitraum(t, "en")).toMatch(/^24\s?–\s?27 September 2026$/);
    expect(alsZeitraum(termin("2026-09-24T12:00:00"), "fr")).toBe("24 septembre 2026");
  });
});

describe("Zeitreise", () => {
  it("zeigt an jeder Station ihr Jahr und dazwischen ein Jahr dazwischen", () => {
    STATIONEN.forEach((s, i) => {
      expect(jahrZu((s.ankunft + s.abfahrt) / 2)).toBe(s.jahr);
      const davor = STATIONEN[i - 1];
      if (!davor) return;
      const unterwegs = jahrZu((davor.abfahrt + s.ankunft) / 2);
      expect(unterwegs).toBeGreaterThan(davor.jahr);
      expect(unterwegs).toBeLessThan(s.jahr);
    });
  });

  it("setzt die Jahre der Reihe nach auf den Zeitstrahl", () => {
    const plaetze = STATIONEN.map((s) => platzZu(s.jahr));
    expect(plaetze).toEqual([...plaetze].sort((a, b) => a - b));
  });

  it.each([[1440, 900, false], [390, 844, true]])("führt die Kamera bei %i × %i ohne Sprung durch alle Stationen", (breite, hoehe, hochkant) => {
    const kamera = baueKamera(breite, hoehe, hochkant);
    kamera.zeiten.forEach((t, i) => blickZu(kamera, t).forEach((wert, k) => expect(wert).toBeCloseTo(kamera.punkte[i][k], 6)));
    const ende = kamera.zeiten.at(-1)!;
    for (let t = 0; t < ende; t += 0.01) {
      const [a, b] = [blickZu(kamera, t)[2], blickZu(kamera, t + 0.01)[2]];
      expect(Math.abs(a - b)).toBeLessThan(0.15);
    }
  });
});
