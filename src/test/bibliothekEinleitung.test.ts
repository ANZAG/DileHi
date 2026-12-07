import { describe, expect, it } from "vitest";
import { darstellungsText, einleitungsAbsaetze, sichtbareEinleitung, type EinleitungsAbsatz } from "@/lib/bibliothek";
import { ordnerLesen, warnungen, type OrdnerDatei } from "@/lib/bibliothekDateien";

/**
 * Einleitungen je Kapitel in der Darstellungsdatei: wie die Datei zerlegt
 * wird, wer welche Einleitung sieht und was das Einlesen meldet.
 */

const TEXT = `Wir stellen Pioniere dar (TST-0001).

Zweiter Absatz der Beschreibung.

## Kapitel 1

Die Region lag am Rhein (TST-0002).

Im Winter fehlte Kohle (TST-0003, TST-T4).

**Offen:** Wo lag das Ersatz-Bataillon?

**Arbeitsliste:** Ranglisten 1916 beschaffen.

## Kapitel 8: Ausrüstung

Von Kopf bis Fuß (TST-0004).`;

describe("Darstellungsdatei zerlegen", () => {
  it("trennt Beschreibung und Einleitungen", () => {
    const t = darstellungsText(TEXT);
    expect(t.beschreibung).toBe("Wir stellen Pioniere dar (TST-0001).\n\nZweiter Absatz der Beschreibung.");
    expect([...t.einleitungen.keys()]).toEqual([1, 8]);
    expect(t.ausserhalb).toEqual([]);
    expect(t.fremde).toEqual([]);
  });

  it("ignoriert den Titel nach der Nummer", () => {
    expect(darstellungsText(TEXT).einleitungen.get(8)).toEqual([{ art: "text", text: "Von Kopf bis Fuß (TST-0004)." }]);
    expect(darstellungsText("## Kapitel 3. Weg in die Truppe\n\nMusterung (TST-0005).").einleitungen.has(3)).toBe(true);
  });

  it("hält Textabsätze zusammen und erkennt Offen und Arbeitsliste", () => {
    expect(darstellungsText(TEXT).einleitungen.get(1)).toEqual([
      { art: "text", text: "Die Region lag am Rhein (TST-0002).\n\nIm Winter fehlte Kohle (TST-0003, TST-T4)." },
      { art: "offen", text: "Wo lag das Ersatz-Bataillon?" },
      { art: "arbeitsliste", text: "Ranglisten 1916 beschaffen." },
    ]);
  });

  it("erkennt das Etikett auch ohne Doppelpunkt", () => {
    expect(einleitungsAbsaetze("**Offen** Wann kam der Stahlhelm?")).toEqual([{ art: "offen", text: "Wann kam der Stahlhelm?" }]);
  });

  it("bleibt bei einer Datei ohne Kapitel wie bisher", () => {
    const t = darstellungsText("Nur Beschreibung.\n\nMit zwei Absätzen.");
    expect(t.beschreibung).toBe("Nur Beschreibung.\n\nMit zwei Absätzen.");
    expect(t.einleitungen.size).toBe(0);
    expect(darstellungsText(null).beschreibung).toBeNull();
  });

  it("legt Kapitel ausserhalb 1–10 beiseite und behält fremde Überschriften im Text", () => {
    const t = darstellungsText("Beschreibung.\n\n## Kapitel 11\n\nWeg damit.\n\n## Kapitel 2\n\nZeitgeist (TST-0001).\n\n## Exkurs\n\nNoch Kapitel 2.");
    expect(t.ausserhalb).toEqual(["Kapitel 11"]);
    expect(t.fremde).toEqual(["Exkurs"]);
    expect(t.einleitungen.has(11)).toBe(false);
    expect(t.einleitungen.get(2)?.[0].text).toBe("Zeitgeist (TST-0001).\n\n## Exkurs\n\nNoch Kapitel 2.");
  });
});

describe("Sichtbarkeit der Einleitung", () => {
  const absaetze: EinleitungsAbsatz[] = [
    { art: "text", text: "Lesetext." },
    { art: "offen", text: "Frage?" },
    { art: "arbeitsliste", text: "Aufgabe." },
  ];
  const arten = (a: EinleitungsAbsatz[]) => a.map((x) => x.art);

  it("zeigt ein bereites Kapitel allen, die Arbeitsliste nur Pflegenden", () => {
    expect(arten(sichtbareEinleitung(absaetze, "bereit", { entwuerfe: false, pflegen: false }))).toEqual(["text", "offen"]);
    expect(arten(sichtbareEinleitung(absaetze, "bereit", { entwuerfe: false, pflegen: true }))).toEqual(["text", "offen", "arbeitsliste"]);
  });

  it("zeigt andere Kapitel nur mit eingeschalteten Entwürfen", () => {
    for (const status of ["entwurf", "recherche", "nicht-relevant", undefined]) {
      expect(sichtbareEinleitung(absaetze, status, { entwuerfe: false, pflegen: true })).toEqual([]);
      expect(arten(sichtbareEinleitung(absaetze, status, { entwuerfe: true, pflegen: true }))).toEqual(["text", "offen", "arbeitsliste"]);
    }
  });

  it("kommt ohne Einleitung aus", () => {
    expect(sichtbareEinleitung(undefined, "bereit", { entwuerfe: true, pflegen: true })).toEqual([]);
  });
});

describe("Einlesen der Darstellung", () => {
  const datei = (path: string, text: string): OrdnerDatei => ({
    id: path, path, size: 1, etag: null, modified: null, width: null, height: null, text,
  });
  const meldungen = (text: string) => {
    const { eintraege } = ordnerLesen([datei("darstellungen/TST.md", `---\nid: TST\n---\n${text}`)]);
    return warnungen(eintraege, { karten: ["TST-0001"], tafeln: ["TST-T4"], themen: [], darstellungen: [] }).map((m) => m.meldung);
  };

  it("meldet Sätze ohne Karte, nicht aber Offen, Arbeitsliste und Einordnung", () => {
    const m = meldungen(
      "Beschreibung ohne Beleg.\n\n## Kapitel 2\n\nBelegt (TST-0001). Mit Tafel TST-T4. Eingeordnet (Einordnung)\n\n" +
        "**Einordnung:** Ganzer Absatz ohne Karte.\n\n**Offen:** Ohne Beleg?\n\n**Arbeitsliste:** Ohne Beleg.\n\n" +
        "## Kapitel 3\n\nDas steht einfach so da. Und das auch."
    );
    expect(m).toEqual(["Einleitung Kapitel 3: 2 Sätze ohne Karte und ohne „(Einordnung)“, etwa „Das steht einfach so da.“."]);
  });

  it("meldet unbekannte Karten, Kapitel ausserhalb 1–10 und fremde Überschriften", () => {
    const m = meldungen("## Kapitel 0\n\nX (TST-0001).\n\n## Kapitel 4: Ränge\n\nFalsch (TST-0099).\n\n## Anhang\n\nY (TST-0001).");
    expect(m).toContain("Text: Karte TST-0099 gibt es nicht.");
    expect(m).toContain("„## Kapitel 0“: Kapitel gibt es nur von 1 bis 10; der Text erscheint nicht.");
    expect(m).toContain("Überschriften ausser „## Kapitel <nr>“: Anhang.");
  });
});
