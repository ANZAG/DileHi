import type { Config, Field } from "@puckeditor/core";
import type { ComponentType } from "react";
import type { Eintrag, Skizze } from "@/components/sitebuilder/skizze";
import { kategorieAuswahl } from "@/components/sitebuilder/auswahl";
import { bildFeld, textFeld } from "@/components/sitebuilder/felder";
import { gehoertInsKapitel } from "./aufbau";
import { NEUE_BAUSTEINE } from "./bausteine";
import type { NeuerName } from "./namen";
import { STATIONEN } from "./zeitreise/fahrplan";
import type { ZeitreiseAngaben } from "./typen";
import "./website.css";

/* Die Bausteine der neuen Website im Seiten-Editor: Felder, Vorgaben, Skizzen. */

type Felder = Record<string, Field>;

const wort = (label: string): Field => ({ type: "text", label });
const zeilen = (label: string): Field => ({ type: "textarea", label });
const wahl = (label: string, werte: [string, string][]): Field => ({
  type: "select", label, options: werte.map(([value, name]) => ({ value, label: name })),
});
const liste = (label: string, arrayFields: Felder, name = "titel"): Field => ({
  type: "array", label, arrayFields,
  getItemSummary: (e: Record<string, unknown>, i?: number) => String(e?.[name] || `Nr. ${(i ?? 0) + 1}`),
} as Field);

const ueberschrift = wort("Überschrift");
const inhalt = textFeld as Field;
const knopf = wort("Verweis (leer = keiner)");
const ziel = wort("… führt auf, z. B. /verein#mitmachen");
const bild = {
  bildSchluessel: bildFeld as Field,
  ausschnitt: wort("Ausschnitt, z. B. 50% 30% (leer = Mitte)"),
};
const durchsehen: Field = {
  type: "radio", label: "Text vom Verein gelesen?",
  options: [{ label: "Ja", value: false }, { label: "Noch nicht", value: true }],
};
const bildunterschrift = wort("Bildunterschrift");

const FLIESS = "<p>Hier steht dein Text.</p>";
const OHNE_BILD = { bildSchluessel: "", ausschnitt: "" };

interface Angaben {
  label: string;
  kurz: string;
  skizze: Skizze;
  fields: Felder;
  defaultProps: Record<string, unknown>;
  /** Felder, deren Auswahl erst aus der Datenbank kommt. */
  resolveFields?: () => Promise<Felder>;
}

const weitereQuellen = liste("Weitere Quellen", { quelle: wort("Quelle, *Titel* in Sternchen") }, "quelle");

const NACHWEIS_FELDER = async (): Promise<Felder> => ({
  epoche: wahl("Quellen aus", [["", "— keine —"], ...(await kategorieAuswahl()).map((k): [string, string] => [k.value, k.label])]),
  weitereQuellen,
  inhalt,
});

const ANGABEN: Record<NeuerName, Angaben> = {
  // Startseite
  Wappenstart: {
    label: "Einstieg mit Wappen",
    kurz: "Der Anfang der Startseite: die Überschrift zwischen zwei Wappen, darunter ein Satz und ein Knopf.",
    skizze: [["bild", 6, 16, 22, 36], ["titel", 38, 16, 44, 7], ["titel", 44, 27, 32, 7], ["text", 38, 40, 44, 6], ["knopf", 48, 53, 24, 8], ["bild", 92, 16, 22, 36]],
    fields: { ueberschrift, hervorgehoben: wort("Zweite Hälfte der Überschrift"), inhalt, knopf: wort("Knopf"), ziel, wappen: liste("Wappen, links und rechts", { bildSchluessel: bild.bildSchluessel }, "bildSchluessel") },
    defaultProps: { ueberschrift: "Geschichte", hervorgehoben: "lebendig erleben", inhalt: FLIESS, knopf: "", ziel: "", wappen: [] },
  },
  Vorstellung: {
    label: "Wer wir sind",
    kurz: "Foto links, daneben ein kurzer Text über den Verein mit einigen Eckdaten.",
    skizze: [["bild", 6, 12, 56, 46], ["titel", 68, 12, 36, 7], ["text", 68, 25, 46, 20], ["wort", 68, 52, 10, 4], ["wort", 84, 52, 10, 4], ["wort", 100, 52, 10, 4]],
    fields: { ueberschrift, inhalt, ...bild, eckdaten: liste("Eckdaten", { titel: wort("Stichwort"), wert: wort("Angabe") }), knopf, ziel, durchsehen },
    defaultProps: { ueberschrift: "Wer wir sind", inhalt: FLIESS, ...OHNE_BILD, eckdaten: [], knopf: "", ziel: "", durchsehen: false },
  },
  DreiZeiten: {
    label: "Unsere Zeiten",
    kurz: "Die Darstellungen nebeneinander: eine steht groß, ein Klick fährt die nächste aus.",
    skizze: [["titel", 6, 4, 50, 6], ["bild", 6, 16, 72, 38], ["bild", 82, 16, 14, 38], ["bild", 100, 16, 14, 38], ["titel", 6, 58, 24, 4], ["text", 6, 66, 40, 2]],
    fields: {
      ueberschrift,
      zeiten: liste("Zeiten", {
        titel: wort("Name"), jahre: wort("Jahre"), text: wort("Ein Satz dazu"), knopf: wort("Verweis"), ziel, ...bild,
        blick: { type: "number", label: "Welche Stelle schmal zu sehen ist (Prozent von links)", min: 0, max: 100 },
      }),
    },
    defaultProps: { ueberschrift: "Unsere Zeiten", zeiten: [] },
  },
  Klammer: {
    label: "Text mit rundem Bild, groß",
    kurz: "Ein kurzer Absatz mit großer Überschrift, rechts ein rundes Bild, das mit auf die Seite führt.",
    skizze: [["titel", 8, 14, 52, 8], ["text", 8, 28, 56, 16], ["wort", 8, 52, 30, 3], ["bild", 76, 14, 36, 42]],
    fields: { ueberschrift, text: zeilen("Text"), knopf, ziel, ...bild, durchsehen },
    defaultProps: { ueberschrift: "Überschrift", text: "Hier steht dein Text.", knopf: "", ziel: "", ...OHNE_BILD, durchsehen: false },
  },
  Unterwegs: {
    label: "Termine und Rückblick",
    kurz: "Kommende öffentliche Termine aus dem Kalender. Steht nichts an, zeigt der Abschnitt, wo ihr zuletzt wart.",
    skizze: [["titel", 8, 8, 46, 7], ...[0, 1, 2].flatMap((i): Skizze => [["linie", 8, 22 + i * 16, 104, 1], ["wort", 8, 27 + i * 16, 20, 5], ["titel", 42, 27 + i * 16, 44, 4]])],
    fields: {
      ueberschrift: wort("Überschrift mit kommenden Terminen"), text: wort("Satz daneben"),
      titel: wort("Überschrift ohne kommende Termine"), hinweis: wort("Satz daneben"),
      anzahl: { type: "number", label: "So viele vergangene zeigen", min: 1, max: 20 },
    },
    defaultProps: { ueberschrift: "Hier treffen Sie uns", text: "", titel: "Zuletzt unterwegs", hinweis: "", anzahl: 5 },
  },
  ZweiWege: {
    label: "Zwei Wege",
    kurz: "Zwei große Bilder mit Text, die weiterführen: einladen oder mitmachen.",
    skizze: [6, 64].flatMap((x): Skizze => [["bild", x, 4, 50, 36], ["titel", x, 45, 30, 5], ["text", x, 54, 46, 6], ["wort", x, 66, 20, 3]]),
    fields: { wege: liste("Wege", { titel: ueberschrift, text: zeilen("Text"), knopf: wort("Verweis"), ziel, ...bild }) },
    defaultProps: { wege: [] },
  },
  Zeitreise: {
    label: "Karte durch die Zeit",
    kurz: "Beim Scrollen läuft eine Karte durch sieben Jahrhunderte. Hier pflegst du die Texte der Stationen.",
    skizze: [["flaeche", 0, 0, 120, 72], ["titel", 8, 14, 34, 9], ["text", 8, 28, 36, 14], ["bild", 60, 8, 50, 44], ["linie", 8, 62, 104, 1], ...[0, 1, 2, 3, 4].map((i) => ["wort", 8 + i * 25, 60, 4, 4] as Skizze[number])],
    fields: {
      ueberschrift,
      bildSchluessel: { ...bildFeld, label: "Zeichen auf der Karte" } as Field,
      stationen: liste("Stationen", {
        station: wahl("Karte von", STATIONEN.map((s) => [s.name, s.name])),
        titel: wort("Überschrift"), unterzeile: wort("Zeile darunter"), text: zeilen("Text"), knopf, ziel, ...bild,
      }),
    },
    defaultProps: { ueberschrift: "Im Lauf der Zeit", bildSchluessel: "", stationen: [] },
  },

  // Unterseiten
  Kopfbild: {
    label: "Seitenkopf mit Bild",
    kurz: "Große Überschrift, ein Satz dazu und ein breites Bild. Darunter steht von selbst, welche Kapitel es gibt.",
    skizze: [["titel", 8, 6, 70, 9], ["text", 8, 20, 50, 3], ["bild", 4, 28, 112, 30], ["karte", 4, 62, 34, 8], ["karte", 43, 62, 34, 8], ["karte", 82, 62, 34, 8]],
    fields: { ueberschrift, unterzeile: zeilen("Satz darunter"), eckzeile: liste("Eckdaten in einer Zeile", { wert: wort("Angabe") }, "wert"), ...bild },
    defaultProps: { ueberschrift: "Neue Seite", unterzeile: "", eckzeile: [], ...OHNE_BILD },
  },
  Kapitel: {
    label: "Kapitel",
    kurz: "Beginnt einen neuen Teil der Seite mit großer Ziffer. Was darunter folgt, gehört dazu.",
    skizze: [["wort", 8, 12, 24, 48], ["titel", 48, 22, 60, 9], ["text", 48, 38, 60, 16]],
    fields: {
      ueberschrift, beschriftung: wort("Kurzer Name für die Leiste oben (leer = Überschrift)"), inhalt,
      anker: { type: "text", label: "Sprungziel in der Adresse, z. B. mitmachen" }, durchsehen,
    },
    defaultProps: { ueberschrift: "Neues Kapitel", beschriftung: "", inhalt: FLIESS, anker: "", durchsehen: false },
  },
  Abschnitt: {
    label: "Abschnitt",
    kurz: "Überschrift links, Text rechts. Wahlweise steht links ein Bild, auf Wunsch folgt eine Liste.",
    skizze: [["linie", 8, 8, 104, 1], ["titel", 8, 16, 34, 6], ["text", 52, 16, 60, 46]],
    fields: {
      ueberschrift, inhalt,
      bildart: wahl("Links steht", [["ohne", "Die Überschrift"], ["foto", "Ein Foto"], ["siegel", "Ein Siegel oder Gegenstand auf Weiß"], ["wappen", "Ein Wappen"]]),
      ...bild, bildunterschrift,
      punkte: liste("Liste mit Stichworten", { titel: wort("Stichwort"), text: wort("Erklärung") }),
      stationen: liste("Liste mit Jahren", { name: wort("Was"), jahre: wort("Jahre") }, "name"),
      durchsehen,
    },
    defaultProps: { ueberschrift: "Überschrift", inhalt: FLIESS, bildart: "ohne", ...OHNE_BILD, bildunterschrift: "", punkte: [], stationen: [], durchsehen: false },
  },
  Textkarte: {
    label: "Text mit runder Karte",
    kurz: "Links der Text, rechts eine runde Karte oder ein rundes Bild mit Unterschrift.",
    skizze: [["titel", 8, 14, 40, 6], ["text", 8, 26, 54, 32], ["bild", 74, 12, 38, 42], ["text", 82, 58, 22, 3]],
    fields: { ueberschrift, inhalt, ...bild, bildunterschrift, durchsehen },
    defaultProps: { ueberschrift: "Überschrift", inhalt: FLIESS, ...OHNE_BILD, bildunterschrift: "", durchsehen: false },
  },
  Thema: {
    label: "Bild mit drei Texten",
    kurz: "Ein breites Bild, darunter drei kurze Texte nebeneinander.",
    skizze: [["titel", 8, 4, 44, 5], ["bild", 8, 14, 104, 26], ["text", 8, 46, 30, 18], ["text", 45, 46, 30, 18], ["text", 82, 46, 30, 18]],
    fields: { ueberschrift, einleitung: zeilen("Einleitung"), ...bild, spalten: liste("Texte", { titel: ueberschrift, inhalt }), durchsehen },
    defaultProps: { ueberschrift: "Überschrift", einleitung: "", ...OHNE_BILD, spalten: [], durchsehen: false },
  },
  Bilderpaar: {
    label: "Bilderpaar",
    kurz: "Zwei Bilder nebeneinander, leicht in der Höhe versetzt.",
    skizze: [["bild", 8, 6, 46, 48], ["bild", 62, 18, 50, 48]],
    fields: {
      art: wahl("Format", [["versetzt", "Hoch- und Querformat"], ["hochformat", "Zwei Hochformate"]]),
      bilder: liste("Bilder, links und rechts", { ...bild, bildunterschrift }, "bildunterschrift"),
    },
    defaultProps: { art: "versetzt", bilder: [] },
  },
  Vorfuehrungen: {
    label: "Was wir zeigen",
    kurz: "Drei Vorführungen: links ein hohes Bild, rechts zwei breite, je mit Titel und Zeit.",
    skizze: [["bild", 8, 6, 48, 52], ["text", 8, 62, 40, 3], ["bild", 62, 6, 50, 22], ["text", 62, 31, 40, 3], ["bild", 62, 38, 50, 20], ["text", 62, 62, 40, 3]],
    fields: { eintraege: liste("Vorführungen", { titel: wort("Titel"), unterzeile: wort("Ein Satz dazu"), jahre: wort("Zeit"), ...bild }) },
    defaultProps: { eintraege: [] },
  },
  Stichworte: {
    label: "Stichworte",
    kurz: "Kurze Liste: links das Stichwort, rechts ein Satz dazu.",
    skizze: [0, 1, 2].flatMap((i): Skizze => [["linie", 8, 12 + i * 18, 104, 1], ["titel", 8, 18 + i * 18, 24, 4], ["text", 46, 18 + i * 18, 60, 4]]),
    fields: { eintraege: liste("Stichworte", { titel: wort("Stichwort"), text: wort("Erklärung") }) },
    defaultProps: { eintraege: [] },
  },
  Ausruestung: {
    label: "Ausrüstung zum Blättern",
    kurz: "Freigestellte Stücke auf Weiß in einer Reihe, seitlich zum Durchblättern.",
    skizze: [["titel", 8, 8, 46, 6], ["text", 8, 18, 60, 3], ...[0, 1, 2, 3].map((i) => ["flaeche", 8 + i * 28, 30, 24, 28] as Skizze[number]), ...[0, 1, 2, 3].map((i) => ["text", 10 + i * 28, 62, 18, 2] as Skizze[number])],
    fields: { ueberschrift, text: zeilen("Einleitung"), stuecke: liste("Stücke", { titel: wort("Name"), bildSchluessel: bild.bildSchluessel }), anker: { type: "text", label: "Sprungziel in der Adresse (leer = keins)" } },
    defaultProps: { ueberschrift: "Ausrüstung", text: "", stuecke: [], anker: "" },
  },
  Darstellungsliste: {
    label: "Verweise auf Darstellungen",
    kurz: "Die Darstellungen als Reihen mit Bild, Satz und Jahren, jede führt auf ihre Seite.",
    skizze: [0, 1, 2].flatMap((i): Skizze => [["bild", 8, 6 + i * 21, 26, 17], ["titel", 40, 10 + i * 21, 34, 4], ["text", 40, 18 + i * 21, 40, 2], ["wort", 96, 12 + i * 21, 16, 4]]),
    fields: { ueberschrift, eintraege: liste("Darstellungen", { titel: wort("Name"), text: wort("Ein Satz dazu"), jahre: wort("Jahre"), ziel, ...bild }) },
    defaultProps: { ueberschrift: "Unsere Darstellungen", eintraege: [] },
  },
  MitmachWeg: {
    label: "Mitmachen",
    kurz: "Zwei Spalten Text und ein ruhiges Feld mit den Schritten bis zur Mitgliedschaft.",
    skizze: [["text", 8, 6, 46, 20], ["text", 64, 6, 46, 20], ["flaeche", 6, 32, 108, 36], ["titel", 14, 40, 30, 5], ["text", 54, 40, 52, 20], ["knopf", 14, 54, 26, 7]],
    fields: { spalten: liste("Spalten", { titel: ueberschrift, inhalt }), ueberschrift: wort("Überschrift im Feld"), schritte: liste("Schritte", { titel: wort("Schritt"), inhalt }), knopf: wort("Knopf"), ziel, durchsehen },
    defaultProps: { spalten: [], ueberschrift: "Wie es weitergeht", schritte: [], knopf: "Kontakt aufnehmen", ziel: "/kontakt", durchsehen: false },
  },
  Anfrage: {
    label: "Formular für Veranstalter",
    kurz: "Das Formular, mit dem Veranstalter euch anfragen.",
    skizze: [["titel", 8, 10, 32, 6], ["karte", 48, 6, 30, 10], ["karte", 82, 6, 30, 10], ["karte", 48, 20, 64, 10], ["karte", 48, 34, 64, 18], ["knopf", 48, 58, 28, 8]],
    fields: { ueberschrift },
    defaultProps: { ueberschrift: "Ihre Anfrage" },
  },
  Begruendung: {
    label: "Ruhiger Text",
    kurz: "Ein einzelner Text mit viel Raum, für das, was man nicht überlesen soll.",
    skizze: [["titel", 8, 20, 34, 7], ["text", 50, 18, 62, 34]],
    fields: { ueberschrift, inhalt, durchsehen },
    defaultProps: { ueberschrift: "Warum uns das wichtig ist", inhalt: FLIESS, durchsehen: false },
  },
  Bilderstreifen: {
    label: "Galerie zum Wischen",
    kurz: "Bilder in einer Reihe zum Wischen; ein Klick zeigt sie groß.",
    skizze: [["titel", 8, 8, 30, 6], ["bild", 8, 22, 44, 40], ["bild", 56, 22, 30, 40], ["bild", 90, 22, 30, 40]],
    fields: { ueberschrift, bilder: liste("Bilder", { bildSchluessel: bild.bildSchluessel, bildunterschrift: wort("Text unter dem großen Bild (leer = Bildbeschreibung)") }, "bildunterschrift") },
    defaultProps: { ueberschrift: "Galerie", bilder: [] },
  },
  Fragen: {
    label: "Häufige Fragen",
    kurz: "Fragen und Antworten in Reihen, alle offen lesbar.",
    skizze: [["titel", 8, 6, 50, 7], ...[0, 1, 2].flatMap((i): Skizze => [["linie", 8, 20 + i * 17, 104, 1], ["titel", 8, 25 + i * 17, 34, 4], ["text", 52, 25 + i * 17, 60, 8]])],
    fields: { ueberschrift, fragen: liste("Fragen", { titel: wort("Frage"), inhalt }), durchsehen },
    defaultProps: { ueberschrift: "Häufige Fragen", fragen: [], durchsehen: false },
  },
  Nachweise: {
    label: "Quellen und Bildnachweise",
    kurz: "Zum Aufklappen: die Quellen aus der Quellenverwaltung und woher die Bilder stammen.",
    skizze: [["titel", 8, 14, 44, 6], ["wort", 104, 14, 8, 6], ["linie", 8, 34, 104, 1], ["titel", 8, 46, 52, 6], ["wort", 104, 46, 8, 6]],
    fields: { epoche: wahl("Quellen aus", [["", "— keine —"]]), weitereQuellen, inhalt },
    defaultProps: { epoche: "", weitereQuellen: [], inhalt: "" },
    resolveFields: NACHWEIS_FELDER,
  },
  NaechsteSeite: {
    label: "Weiter zur nächsten Seite",
    kurz: "Rundes Bild und großer Name am Seitenende, führt zur nächsten Darstellung.",
    skizze: [["bild", 10, 20, 32, 32], ["text", 52, 24, 26, 2], ["titel", 52, 32, 56, 9]],
    fields: { oberzeile: wort("Kleine Zeile"), titel: wort("Name"), ziel, ...bild },
    defaultProps: { oberzeile: "Nächste Darstellung", titel: "Name", ziel: "", ...OHNE_BILD },
  },
};

/** Auf der Startseite stehen die Bausteine etwas anders als auf den Unterseiten. */
const AUF_STARTSEITE = new Set<string>(["Wappenstart", "Vorstellung", "DreiZeiten", "Klammer", "Unterwegs", "ZweiWege"]);

/** Gibt einem einzelnen Baustein im Editor die Umgebung, die er auf der Seite hat. */
function imRahmen(name: NeuerName) {
  const Baustein: ComponentType<Record<string, unknown>> = name === "Zeitreise" ? Stationsliste : NEUE_BAUSTEINE[name];
  const ImRahmen = ({ puck: _puck, editMode: _editMode, ...props }: Record<string, unknown>) => (
    <div className="website">
      <div className={AUF_STARTSEITE.has(name) ? "seite" : "seite gegliedert"}>
        {name === "Kapitel" || gehoertInsKapitel(name)
          ? <section className="zeitkapitel"><Baustein {...props} /></section>
          : <Baustein {...props} />}
      </div>
    </div>
  );
  return ImRahmen;
}

/** Im Editor stehen die Stationen untereinander: Die Karte braucht den Bildlauf der ganzen Seite. */
function Stationsliste(props: Record<string, unknown>) {
  const { ueberschrift: titel, stationen } = props as unknown as ZeitreiseAngaben;
  return (
    <section className="fragen breit">
      <h2>{titel}</h2>
      <p className="leise">Auf der Website läuft hier beim Scrollen die Karte durch die Jahre.</p>
      <div className="reihen">
        {(stationen ?? []).map((s, i) => <div key={i}><h3>{s.titel}</h3><div><p><b>{s.unterzeile}</b></p><p>{s.text}</p></div></div>)}
      </div>
    </section>
  );
}

const alle = Object.entries(ANGABEN) as [NeuerName, Angaben][];

/** Felder, Vorgaben und Anzeige der neuen Bausteine für den Seiten-Editor. */
export const NEUE_KOMPONENTEN = Object.fromEntries(alle.map(([name, { label, fields, defaultProps, resolveFields }]) => {
  const Baustein = imRahmen(name);
  return [name, { label, fields, defaultProps, resolveFields, render: (props: Record<string, unknown>) => <Baustein {...props} /> }];
})) as unknown as Config["components"];

/** Skizze und Satz für die Bausteinleiste. */
export const NEUER_KATALOG: Record<string, Eintrag> = Object.fromEntries(alle.map(([name, { kurz, skizze }]) => [name, { kurz, skizze }]));

/** Die Gruppen der Bausteinleiste. */
export const NEUE_GRUPPEN: NonNullable<Config["categories"]> = {
  neuAnfang: { title: "Anfang und Kapitel", components: ["Kopfbild", "Kapitel"] },
  neuText: { title: "Text im Kapitel", components: ["Abschnitt", "Textkarte", "Thema", "Stichworte"] },
  neuBilder: { title: "Bilder im Kapitel", components: ["Bilderpaar", "Vorfuehrungen", "Ausruestung"] },
  neuWege: { title: "Verweise und Formulare", components: ["Darstellungsliste", "MitmachWeg", "Anfrage"] },
  neuEnde: { title: "Ende der Seite", components: ["Begruendung", "Bilderstreifen", "Fragen", "Nachweise", "NaechsteSeite"] },
  neuStart: { title: "Startseite und Zeitreise", components: ["Wappenstart", "Vorstellung", "DreiZeiten", "Klammer", "Unterwegs", "ZweiWege", "Zeitreise"] },
};
