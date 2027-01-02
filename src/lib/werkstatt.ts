import type { Anmerkung, Antrag, Antragsdatei, Herkunft, Personen, Stand, Vorgang, Wahlquelle } from "@/daten/werkstatt";
import { FREIER_PLATZ, type Kapitelblock } from "@/lib/bibliothekKapitel";

/** Regeln der Bücherwerkstatt: wer an der Reihe ist, was ein Antrag braucht und welche Dateien gehen. */

export const WERKSTATT = "/intern/bibliothek/werkstatt";

/** Der Wert für eine Zeit, zu der es keine Kategorie gibt. */
export const ANDERE_ZEIT = "other";

/** Wer gerade hinsieht. */
export interface Betrachter {
  id: string | undefined;
  /** Darf Anträge freigeben. */
  leitet: boolean;
}

/** Ist das Konto des Antragstellers gelöscht, übernimmt, wer freigibt. */
export const istEigen = (v: Pick<Vorgang, "requested_by">, ich: Betrachter) => (v.requested_by ? v.requested_by === ich.id : ich.leitet);

/** Ob jemand das Buch gerade prüft oder gegenliest. */
export const liestGerade = (v: Pick<Vorgang, "requested_by" | "second_reader" | "status">, ich: Betrachter) =>
  (v.status === "review" && istEigen(v, ich)) || (v.status === "second_reading" && v.second_reader === ich.id);

const FERTIG_GEBAUT: readonly Stand[] = ["review", "revising", "second_reading", "approved", "published"];

/** Wie weit ein Buch geschrieben ist, zwischen 0 und 1. */
export const anteil = (v: Pick<Vorgang, "status" | "chapters_done" | "chapters_total">) =>
  FERTIG_GEBAUT.includes(v.status) ? 1 : v.status === "building" ? Math.min(0.9, v.chapters_done / v.chapters_total) : 0;

const name = (wer: string | null) => wer ?? "Ein früheres Mitglied";

/** Ein Satz zum Stand und, wenn diese Person etwas tun muss, was. */
export function lage(v: Vorgang, ich: Betrachter): { satz: string; dran?: string } {
  const eigen = istEigen(v, ich);
  const buch = v.kind === "book";
  switch (v.status) {
    case "draft": return { satz: buch ? `Noch nicht abgeschickt, Schritt ${v.step + 1} von 5` : "Noch nicht abgeschickt", dran: "Weiter" };
    case "requested": return ich.leitet ? { satz: `Beantragt von ${eigen ? "dir" : name(v.requester_name)}`, dran: "Entscheiden" } : frage(v, eigen) ?? { satz: "Wartet auf die Freigabe" };
    case "postponed": return { satz: "Zurückgestellt" };
    case "declined": return { satz: "Nicht angenommen" };
    case "waiting": return frage(v, eigen) ?? { satz: "Freigegeben, kommt als Nächstes an die Reihe" };
    case "building": return frage(v, eigen) ?? { satz: !buch ? "Wir bauen gerade daran" : v.chapters_done ? `In Arbeit, ${v.chapters_done} von ${v.chapters_total} Kapiteln fertig` : "In Arbeit" };
    case "review":
      return eigen
        ? { satz: buch ? `Fertig zum Prüfen, ${v.chapters_passed} von ${v.chapters_done} Kapiteln gelesen` : "Fertig zum Ansehen", dran: "Prüfen" }
        : { satz: `${name(v.requester_name)} prüft` };
    case "revising": return frage(v, eigen) ?? { satz: "Anmerkungen werden eingearbeitet" };
    case "second_reading":
      return v.second_reader === ich.id ? { satz: `${name(v.requester_name)} bittet dich ums Gegenlesen`, dran: "Lesen" } : { satz: `${name(v.reader_name)} liest gegen` };
    case "approved": return eigen ? { satz: "Gegengelesen und freigegeben", dran: "Veröffentlichen" } : { satz: "Gegengelesen" };
    case "published": return { satz: buch ? "Steht in der Bibliothek" : "Liegt in der Bibliothek" };
  }
}

const frage = (v: Vorgang, eigen: boolean) => (eigen && v.open_question ? { satz: "Wir haben eine Frage an dich", dran: "Antworten" } : null);

/** Kennungen von Bänden, die noch niemand veröffentlicht hat. Ins Regal gehören sie auch für Beteiligte nicht. */
export const unveroeffentlicht = (vorgaenge: Vorgang[]) =>
  new Set(vorgaenge.filter((v) => v.status !== "published").flatMap((v) => v.presentation_id ?? []));

// ── Antrag ──────────────────────────────────────────────────────────────────

const FUELLWOERTER = new Set(["eine", "einen", "oder", "wurde", "wurden", "haben", "unser", "unsere", "welche", "womit", "mittelalter", "dieser", "diese", "nach"]);

/** Wortanfänge, an denen sich ein Thema mit Titeln vergleichen lässt. */
export const stichworte = (text: string): string[] =>
  [...new Set((text.toLowerCase().match(/[a-zäöüß]{4,}/g) ?? []).filter((w) => !FUELLWOERTER.has(w)).map((w) => w.slice(0, 5)))];

/** So viele Vorschläge lassen sich noch überblicken. */
const VORSCHLAEGE = 12;

/** Die Quellen, die zu einem Thema passen könnten, die treffendsten zuerst. */
export function passendeQuellen(quellen: Wahlquelle[], thema: string, zeit: string | null): Wahlquelle[] {
  const suche = stichworte(thema);
  if (!suche.length) return [];
  const treffer = (q: Wahlquelle) => {
    const titel = `${q.titel} ${q.ordner}`.toLowerCase();
    const inhalt = q.inhalt.toLowerCase();
    return suche.reduce((n, w) => n + (titel.includes(w) ? 3 : inhalt.includes(w) ? 1 : 0), 0);
  };
  return quellen
    .filter((q) => !zeit || zeit === ANDERE_ZEIT || q.epoche === zeit)
    .map((q) => ({ q, n: treffer(q) }))
    .filter(({ n }) => n > 0)
    .sort((a, b) => b.n - a.n)
    .slice(0, VORSCHLAEGE)
    .map(({ q }) => q);
}

/** So lang darf die Überschrift eines 3D-Wunsches werden, damit sie in Listen und Meldungen passt. */
const KURZTITEL = 60;

/** Die Überschrift zu einem frei beschriebenen Wunsch: seine erste Zeile, am Wortende gekürzt. */
export function kurztitel(wunsch: string): string {
  const zeile = wunsch.trim().split("\n")[0].trim();
  if (zeile.length <= KURZTITEL) return zeile;
  const stueck = zeile.slice(0, KURZTITEL + 1);
  const ende = stueck.lastIndexOf(" ");
  return `${stueck.slice(0, ende > 0 ? ende : KURZTITEL).replace(/[\s,;:.–-]+$/, "")} …`;
}

/** @returns Wie viel noch in ein Feld passt, sobald es knapp wird; vorher `null`. */
export function zeichenhinweis(zeichen: number, hoechstens: number): string | null {
  const frei = hoechstens - zeichen;
  if (frei <= 0) return "Das Feld ist voll. Was darüber hinausgeht, fehlt hier.";
  return frei <= Math.max(10, hoechstens * 0.1) ? `Noch ${frei} Zeichen` : null;
}

/** Hat die Werkstatt so lange nichts von sich hören lassen, ist der letzte Lauf zu Ende oder hängen geblieben. */
const STILLE_MS = 20 * 60 * 1000;

/** Ob ein Antrag auf die Werkstatt wartet und dort gerade niemand daran arbeitet. */
export function liegtStill(v: Pick<Antrag, "status" | "worked_at" | "dates">, jetzt = Date.now()): boolean {
  if (v.status !== "waiting" && v.status !== "building" && v.status !== "revising") return false;
  const seit = (v.dates as Partial<Record<Stand, string>>)[v.status];
  return [v.worked_at, seit].every((zeit) => !zeit || jetzt - Date.parse(zeit) > STILLE_MS);
}

/** @returns Die Meldung, wenn eine Eingabe keine Internetadresse ist. */
export const pruefeAdresse = (wert: string): string | null =>
  /^https?:\/\/[^\s.]+\.[^\s]+$/i.test(wert) || /^[^\s/:]+\.[a-z]{2,}(\/\S*)?$/i.test(wert)
    ? null : "Das sieht nicht nach einer Internetadresse aus. Kopiere sie aus der Adresszeile des Browsers.";

export const mitProtokoll = (adresse: string) => (/^https?:\/\//i.test(adresse) ? adresse : `https://${adresse}`);
export const ohneProtokoll = (adresse: string) => adresse.replace(/^https?:\/\/(www\.)?/i, "");

// ── Dateien ─────────────────────────────────────────────────────────────────

const BILD = /\.(jpe?g|png|webp|heic|heif|gif|tiff?)$/i;
const LESBAR = /\.(docx?|odt|rtf|txt|md|pdf|xlsx?|csv)$/i;
/** Dieselbe Grenze setzt der Speicher. */
const GRENZE = 50 * 1024 * 1024;

export const BILDARTEN = "image/*";
export const DATEIARTEN = "image/*,.doc,.docx,.odt,.rtf,.txt,.md,.pdf,.xls,.xlsx,.csv";

export const istBild = (dateiname: string) => BILD.test(dateiname);

/** Was ein Browser als Vorschau zeigen kann; Fotos im Format HEIC und TIFF gehören nicht dazu. */
export const hatVorschau = (datei: Pick<Antragsdatei, "is_image" | "name">) => datei.is_image && /\.(jpe?g|png|webp|gif)$/i.test(datei.name);

/** Warum eine Datei nicht angenommen wird, mit dem Weg, der stattdessen geht. */
export const warumNicht = (datei: Pick<File, "name" | "size">): string | null =>
  /\.(one|onepkg|onetoc2)$/i.test(datei.name) ? `„${datei.name}“ können wir nicht lesen. Speichere die Seiten in OneNote als PDF und lade das PDF hoch.`
    : !istBild(datei.name) && !LESBAR.test(datei.name) ? `„${datei.name}“ können wir nicht lesen. Es gehen Bilder, Word, Text und PDF.`
      : datei.size > GRENZE ? `„${datei.name}“ ist größer als 50 MB. Ganze Bücher gehören in die Quellensammlung.` : null;

export const dateigroesse = (bytes: number) =>
  bytes > 1e6 ? `${(bytes / 1e6).toLocaleString("de", { maximumFractionDigits: 1 })} MB` : `${Math.max(1, Math.round(bytes / 1000))} KB`;

export const HERKUNFT: [Herkunft, string][] = [["own", "Selbst fotografiert"], ["other", "Aus Buch oder Internet"], ["unknown", "Weiß ich nicht"]];
export const PERSONEN: [Personen, string][] = [["none", "Nein"], ["agreed", "Ja, sie sind einverstanden"], ["open", "Ja, noch nicht gefragt"]];

// ── Prüfen ──────────────────────────────────────────────────────────────────

/** Anmerkungen, die noch niemand beantwortet hat; mit `kapitel` nur die zu diesem. */
export const offene = (anmerkungen: Anmerkung[], kapitel?: number) =>
  anmerkungen.filter((a) => a.reply === null && (kapitel === undefined || a.chapter === kapitel));

/** Die Kapitel, die der, der gerade liest, für gut befunden hat. */
export const gelesene = (antrag: Pick<Antrag, "status" | "passed" | "second_passed">) => (antrag.status === "second_reading" ? antrag.second_passed : antrag.passed);

/** So viel vom Wortlaut genügt, um eine Stelle wiederzufinden. */
const STELLE_LAENGE = 500;

/** Der Wortlaut, an dem eine Anmerkung hängt. Nummern taugen dafür nicht: Beim Überarbeiten verschieben sich die Blöcke. */
export function wortlaut(block: Kapitelblock): string {
  const text = (() => {
    switch (block.art) {
      case "text":
      case "hinweis":
      case "ueberschrift": return block.text;
      case "bilder": return `Bild: ${block.bilder.map((b) => b.text || b.bild).join(" | ")}`;
      case "zeitleiste":
      case "meldungen": return block.zeilen.map((z) => `${z.wann}: ${z.text}`).join(" | ");
      case "vergleich": return `Vergleich: ${block.seiten.map((s) => s.name).join(" | ")}`;
      case "figur": return "Figur zum Ankleiden";
      case "auslage": return "Auslage";
      case "liste": return "Liste zum Abhaken";
      case "modelle": return "3D-Modelle";
      case "blaetter": return "Zeichenblätter";
      case "uebungen": return "Übungen zum Ansehen";
      case "spiel": return `Spiel: ${block.spiele.join(" | ")}`;
      case "stellen": return `Bild mit Stellen: ${block.stellen.map((s) => s.name).join(" | ")}`;
      case "stufen": return `Stufen: ${block.stufen.flat().map((s) => s.name).filter((name) => name !== FREIER_PLATZ).join(" | ")}`;
      case "anzahl": return `Anzahl: ${block.zeilen.map((z) => z.name).join(" | ")}`;
      case "kette": return `Kette: ${block.glieder.map((g) => g.name).join(" | ")}`;
      case "spalten": return `Spalten: ${block.spalten.join(" | ")}`;
    }
  })();
  return text.replace(/\s+/g, " ").trim().slice(0, STELLE_LAENGE);
}

/** Der Anfang einer Stelle ohne Auszeichnung, um sie in einer Liste wiederzuerkennen. */
export const anriss = (stelle: string) => {
  const text = stelle.replace(/\((?:[A-Z][A-Z0-9]+-T?\d+[,;\s]*)+\)|[*_`#]/g, "").trim();
  return text.length > 90 ? `${text.slice(0, 88).trimEnd()} …` : text;
};
