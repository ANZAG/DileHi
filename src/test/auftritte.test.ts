import { describe, expect, it } from "vitest";
import {
  auftritteAlsDaten, auftritteAusTerminen, auftritteDerSeite, auftritteEinsetzen, auftritteZusammenfuehren,
  jahreIn, veranstalterAdresse,
} from "@/lib/auftritte.mjs";
import { auftrittSpalten, KEIN_AUFTRITT } from "@/components/events/types";
import { seitenInhalt } from "@/lib/auffindbarkeit.mjs";

const verein = { org_name: "Beispielverein", website_url: "https://www.example.org" };

const BURGFEST = {
  jahre: "2018, 2019",
  titel: "Burgfest",
  ort: "Musterburg",
  name: "Burgverein Musterburg",
  ziel: "https://burgverein.example",
  text: "Lager unterhalb der Burg.",
};

describe("jahreIn", () => {
  it("findet jede Jahreszahl einmal, aufsteigend", () => {
    expect(jahreIn("2019, 2018 und wieder 2019")).toEqual(["2018", "2019"]);
    expect(jahreIn("seit 2025 jährlich")).toEqual(["2025"]);
  });

  it("nimmt keine Hausnummern oder Postleitzahlen", () => {
    expect(jahreIn("Burgstraße 12, 65201")).toEqual([]);
    expect(jahreIn(undefined)).toEqual([]);
  });
});

describe("veranstalterAdresse", () => {
  it("lässt nur Webadressen durch", () => {
    expect(veranstalterAdresse(" https://burg.example ")).toBe("https://burg.example");
    expect(veranstalterAdresse("javascript:alert(1)")).toBeUndefined();
    expect(veranstalterAdresse("java\tscript:alert(1)")).toBeUndefined();
    expect(veranstalterAdresse("/kontakt")).toBeUndefined();
    expect(veranstalterAdresse("")).toBeUndefined();
  });
});

describe("auftritteAlsDaten", () => {
  it("macht ein Event je Jahr, mit Verein als Mitwirkendem und Gastgeber als Veranstalter", () => {
    const daten = auftritteAlsDaten([BURGFEST], verein, "https://www.example.org/fuer-veranstalter");
    const events = daten?.["@graph"] as Record<string, unknown>[];
    expect(events).toHaveLength(2);
    expect(events.map((e) => e.startDate)).toEqual(["2018", "2019"]);
    expect(events[0]).toMatchObject({
      "@type": "Event",
      name: "Burgfest",
      description: "Lager unterhalb der Burg.",
      location: { "@type": "Place", name: "Musterburg" },
      organizer: { "@type": "Organization", name: "Burgverein Musterburg", url: "https://burgverein.example" },
      performer: { "@type": "Organization", name: "Beispielverein", url: "https://www.example.org" },
      url: "https://www.example.org/fuer-veranstalter",
    });
  });

  it("lässt Auftritte ohne Jahr oder Ort weg", () => {
    expect(auftritteAlsDaten([{ ...BURGFEST, jahre: "jedes Jahr" }], verein)).toBeUndefined();
    expect(auftritteAlsDaten([{ ...BURGFEST, ort: "" }], verein)).toBeUndefined();
    expect(auftritteAlsDaten(undefined, verein)).toBeUndefined();
  });

  it("schreibt keine Skript-Adresse als Website des Veranstalters", () => {
    const daten = auftritteAlsDaten([{ ...BURGFEST, ziel: "javascript:alert(1)" }], verein);
    const event = (daten?.["@graph"] as Record<string, { url?: string }>[])[0];
    expect(event.organizer.url).toBeUndefined();
  });
});

describe("Auftritte im Vorab-HTML", () => {
  const seite = {
    content: [
      { type: "Textabschnitt", props: { inhalt: "<p>Für Veranstalter</p>" } },
      { type: "Auftritte", props: { ueberschrift: "Wo wir schon waren", auftritte: [BURGFEST, { titel: "", jahre: "2020" }] } },
    ],
  };

  it("liest die Einträge aller Auftritte-Bausteine", () => {
    expect(auftritteDerSeite(seite)).toHaveLength(2);
    expect(auftritteDerSeite(null)).toEqual([]);
  });

  it("steht als Liste mit Link zum Veranstalter im Text", () => {
    const { html } = seitenInhalt(seite);
    expect(html).toContain("<h1>Wo wir schon waren</h1>");
    expect(html).toContain(
      '<li><strong>2018, 2019 – Burgfest</strong> (Musterburg, <a href="https://burgverein.example">Burgverein Musterburg</a>) Lager unterhalb der Burg.</li>',
    );
    // Ein Eintrag ohne Veranstaltung erscheint auch nicht als leere Zeile.
    expect(html.match(/<li>/g)).toHaveLength(1);
  });

  it("macht aus einem Skript keinen Link", () => {
    const boese = { content: [{ type: "Auftritte", props: { auftritte: [{ ...BURGFEST, ziel: "javascript:alert(1)", name: "<b>x</b>" }] } }] };
    const { html } = seitenInhalt(boese);
    expect(html).not.toContain("javascript:");
    expect(html).toContain("&lt;b&gt;x&lt;/b&gt;");
  });

  it("zeigt ohne Einträge auch keine Überschrift", () => {
    expect(seitenInhalt({ content: [{ type: "Auftritte", props: { ueberschrift: "Wo wir schon waren", auftritte: [] } }] }).html).toBe("");
  });
});

describe("Auftritte aus dem Kalender", () => {
  const TERMINE = [
    { title: "Burgfest", start_date: "2026-08-29T08:00:00Z", location: "Musterburg", veranstalter: null, veranstalter_url: null },
    { title: "Spektakel", start_date: "2026-06-06T08:00:00Z", location: "Stadtpark" },
    { title: "Burgfest ", start_date: "2025-08-30T08:00:00Z", location: "Musterburg",
      veranstalter: "Burgverein", veranstalter_url: "https://burgverein.example" },
  ];

  it("fasst denselben Titel zu einem Eintrag mit allen Jahren zusammen", () => {
    expect(auftritteAusTerminen(TERMINE)).toEqual([
      { titel: "Burgfest", jahre: "2025, 2026", ort: "Musterburg", name: "Burgverein", ziel: "https://burgverein.example" },
      { titel: "Spektakel", jahre: "2026", ort: "Stadtpark", name: "", ziel: "" },
    ]);
  });

  it("ergänzt Kalendereinträge um ältere Jahre und den Text von Hand", () => {
    const liste = auftritteZusammenfuehren(auftritteAusTerminen(TERMINE), [
      { ...BURGFEST, jahre: "2018, 2019" },
      { jahre: "2012", titel: "Museumstag", ort: "Museum" },
    ]);
    expect(liste.map((a) => a.titel)).toEqual(["Burgfest", "Spektakel", "Museumstag"]);
    expect(liste[0]).toMatchObject({ jahre: "2018, 2019, 2025, 2026", text: BURGFEST.text, name: BURGFEST.name });
  });

  it("erkennt einen übersetzten Eintrag am Ort", () => {
    const liste = auftritteZusammenfuehren(auftritteAusTerminen(TERMINE), [
      { jahre: "2019", titel: "Castle festival", ort: "Musterburg" },
    ]);
    expect(liste).toHaveLength(2);
    expect(liste[0]).toMatchObject({ titel: "Castle festival", jahre: "2019, 2025, 2026" });
  });

  it("setzt die Termine nur in Bausteine ein, die den Kalender zeigen", () => {
    const seite = {
      content: [
        { type: "Auftritte", props: { auftritte: [] } },
        { type: "Auftritte", props: { ausKalender: "nein", auftritte: [] } },
        { type: "Textabschnitt", props: { text: "x" } },
      ],
    };
    const mit = auftritteEinsetzen(seite, TERMINE);
    expect(mit.content[0].props.auftritte).toHaveLength(2);
    expect(mit.content[1].props.auftritte).toHaveLength(0);
    expect(mit.content[2]).toBe(seite.content[2]);
    expect(seitenInhalt(mit).html).toContain("Burgverein");
  });
});

describe("auftrittSpalten", () => {
  it("macht einen internen Termin nie zum Auftritt", () => {
    expect(auftrittSpalten(false, { ...KEIN_AUFTRITT, zeigen: true }).als_auftritt).toBe(false);
    expect(auftrittSpalten(true, { ...KEIN_AUFTRITT, zeigen: true }).als_auftritt).toBe(true);
  });

  it("ergänzt eine Adresse ohne https und lässt leere Felder leer", () => {
    expect(auftrittSpalten(true, { zeigen: true, veranstalter: " Burgverein ", veranstalterUrl: "burgverein.example" }))
      .toEqual({ als_auftritt: true, veranstalter: "Burgverein", veranstalter_url: "https://burgverein.example" });
    expect(auftrittSpalten(true, KEIN_AUFTRITT)).toEqual({ als_auftritt: false, veranstalter: null, veranstalter_url: null });
  });
});
