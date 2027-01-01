import { gehoertDazu, zielVon } from "../_shared/bandablage.ts";

// Einen Band der Bücherwerkstatt aus seinem Ordner lesen. Ohne Deno- oder
// Supabase-Importe, damit die Tests es direkt laden. Den ganzen Ordner liest
// die Pflegeseite (src/lib/bibliothekDateien.ts) mit mehr Hinweisen; hier geht
// es nur um die Dateien eines Antrags.

/** Eine Datei im Ordner der Bibliothek, bei Markdown mit ihrem Inhalt. */
export interface Banddatei {
  id: string;
  path: string;
  size: number;
  etag: string | null;
  modified: string | null;
  width: number | null;
  height: number | null;
  text?: string;
  fehler?: string;
}

export interface Eintrag {
  art: string;
  datei: string;
  daten: Record<string, unknown>;
  text: string | null;
}

export interface Meldung {
  datei: string;
  meldung: string;
}

/** Karten verweisen auf Quellen, Tafeln und den Band, Kapitel auf alles. */
const REIHENFOLGE = ["darstellung", "quelle", "bild", "thema", "karte", "kapitel"];
const ART: Record<string, string> = {
  darstellungen: "darstellung", quellen: "quelle", bilder: "bild", themen: "thema", karten: "karte", kapitel: "kapitel",
};

const ordnerVon = (pfad: string) => pfad.split("/")[0];
const istMarkdown = (pfad: string) => /\.md$/i.test(pfad);

/** In welchen Ordnern die Dateien eines Antrags liegen. */
export function ordnerFuer(kennung: string): string[] {
  const { band, tafel } = zielVon(kennung);
  return tafel ? [`bilder/${band}`] : ["darstellungen", "quellen", ...["karten", "themen", "kapitel", "bilder"].map((o) => `${o}/${band}`)];
}

/**
 * Was davon zum Antrag gehört. Quellen zählen nur, wenn sie neu sind: Eine, die
 * schon im Register steht, benutzen auch andere Bände.
 */
export function auswahl<T extends { path: string }>(dateien: T[], kennung: string, register: ReadonlySet<string>): T[] {
  const ziel = zielVon(kennung);
  return dateien.filter((d) => {
    const fund = gehoertDazu(d.path, ziel);
    return fund && !(fund.quelle && register.has(fund.quelle));
  });
}

/** Die Quellen, deren Dateien in der Auswahl liegen. */
export const neueQuellen = (dateien: { path: string }[]): string[] =>
  dateien.flatMap((d) => (ordnerVon(d.path) === "quellen" ? [d.path.slice("quellen/".length, -".md".length)] : []));

function kopfUndText(inhalt: string, yaml: (text: string) => unknown): Pick<Eintrag, "daten" | "text"> {
  const teile = /^---\n([\s\S]*?)\n---[ \t]*(?:\n|$)([\s\S]*)$/.exec(inhalt.replace(/^\uFEFF/, "").replace(/\r\n/g, "\n"));
  if (!teile) throw new Error("Keine Kopfdaten (Block zwischen --- und ---) am Anfang der Datei.");
  const daten = yaml(teile[1]);
  if (!daten || typeof daten !== "object" || Array.isArray(daten)) throw new Error("Die Kopfdaten sind keine Liste von Feldern.");
  return { daten: daten as Record<string, unknown>, text: teile[2].trim() || null };
}

/**
 * Liest die Einträge in der Reihenfolge, in der sie aufeinander aufbauen.
 *
 * Kennung und Band müssen zum Dateinamen passen: Die Datenbank ordnet nach den
 * Kopfdaten zu, und damit überschriebe eine falsch beschriftete Datei einen
 * fremden Eintrag.
 */
export function eintraegeLesen(dateien: Banddatei[], kennung: string, yaml: (text: string) => unknown): { eintraege: Eintrag[]; fehler: Meldung[] } {
  const { band } = zielVon(kennung);
  const fehler: Meldung[] = [];
  const eintraege = dateien.filter((d) => istMarkdown(d.path)).flatMap((d): Eintrag[] => {
    try {
      if (d.text == null) throw new Error(`Nicht lesbar${d.fehler ? ` (${d.fehler})` : ""}. Lies noch einmal ein.`);
      const { daten, text } = kopfUndText(d.text, yaml);
      const art = ART[ordnerVon(d.path)];
      const name = d.path.slice(d.path.lastIndexOf("/") + 1, -".md".length);
      if (String(daten.id ?? "") !== name) throw new Error(`Die id in den Kopfdaten lautet „${String(daten.id ?? "")}“, die Datei „${name}“.`);
      if (art !== "darstellung" && art !== "quelle" && daten.darstellung !== band) throw new Error(`darstellung muss ${band} sein.`);
      return [{ art, datei: d.path, daten, text }];
    } catch (e) {
      fehler.push({ datei: d.path, meldung: (e as Error).message });
      return [];
    }
  });
  eintraege.sort((a, b) => REIHENFOLGE.indexOf(a.art) - REIHENFOLGE.indexOf(b.art) || a.datei.localeCompare(b.datei));
  return { eintraege, fehler };
}

/** Bilder und 3D-Modelle als Zeilen für library_images. */
export const bildzeilen = (dateien: Banddatei[]) =>
  dateien.filter((d) => !istMarkdown(d.path)).map((d) => ({
    path: d.path.slice("bilder/".length), item_id: d.id, etag: d.etag, size: d.size, width: d.width, height: d.height, modified_at: d.modified,
  }));

/**
 * Was vor dem Prüfen noch fehlt: Belege und Bilder, auf die der Text zeigt und
 * die es nicht gibt, und Kapitel, die noch als Entwurf gelten.
 */
export function maengel(eintraege: Eintrag[], bilder: { path: string }[], kennung: string): Meldung[] {
  const { band } = zielVon(kennung);
  const da = new Set(eintraege.map((e) => String(e.daten.id)));
  const verzeichnet = new Set(bilder.map((b) => b.path));
  return eintraege.flatMap((e) => {
    const inhalt = `${JSON.stringify(e.daten)}\n${e.text ?? ""}`;
    const fehlt = (muster: RegExp, vorhanden: ReadonlySet<string>) => [...new Set(inhalt.match(muster) ?? [])].filter((x) => !vorhanden.has(x));
    const belege = kennung === band ? fehlt(new RegExp(`\\b${band}-(?:T\\d+|\\d{4})\\b`, "g"), da) : [];
    const pfade = fehlt(new RegExp(`\\b${band}/[A-Za-z0-9][A-Za-z0-9_-]*\\.(?:jpe?g|png|webp|gif|glb)\\b`, "gi"), verzeichnet);
    return [
      ...(belege.length ? [`${belege.join(", ")} gibt es nicht.`] : []),
      ...(pfade.length ? [`${pfade.join(", ")} liegt nicht im Ordner bilder/.`] : []),
      ...(e.art === "kapitel" && e.daten.status !== "bereit" ? ["status ist nicht „bereit“, das Mitglied sieht das Kapitel deshalb nicht."] : []),
    ].map((meldung) => ({ datei: e.datei, meldung }));
  });
}
