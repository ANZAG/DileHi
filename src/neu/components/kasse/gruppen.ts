import { nachMuster } from "@/lib/datumsmuster";
import type { AuslagenTermin } from "@/daten/auslagen";
import { KATEGORIE, type Auslage } from "@/lib/auslagen";

export type Merkmal = "stand" | "mitglied" | "termin" | "art" | "monat";
export type Filter = Partial<Record<Merkmal | "jahr", string>>;

export interface Gruppe {
  wert: string;
  name: string;
  auslagen: Auslage[];
  summe: number;
}

/** Was zum Benennen und Sortieren der Gruppen nötig ist. */
export interface Umfeld {
  /** `null` steht für ein gelöschtes Mitglied. */
  nameVon: (userId: string | null) => string;
  termine: AuslagenTermin[];
  /** Die Kasse liest „Zu prüfen“, alle anderen „Eingereicht“. */
  kasse: boolean;
}

export const MERKMALE: Record<Merkmal, string> = { stand: "Stand", mitglied: "Mitglied", termin: "Veranstaltung", art: "Art", monat: "Monat" };
const OHNE = "ohne";
const REIHENFOLGE = ["submitted", "approved", "paid", "rejected"];

const STAND: Record<Auslage["status"], string> = { submitted: "Eingereicht", approved: "Genehmigt", paid: "Erstattet", rejected: "Abgelehnt" };
export const standName = (status: Auslage["status"], kasse: boolean) =>
  kasse && status === "submitted" ? "Zu prüfen" : kasse && status === "approved" ? "Zu erstatten" : STAND[status];

export const wertVon = (a: Auslage, m: Merkmal | "jahr"): string => {
  switch (m) {
    case "stand": return a.status;
    case "mitglied": return a.user_id ?? OHNE;
    case "termin": return a.event_id ?? OHNE;
    case "art": return a.category;
    case "monat": return a.spent_on.slice(0, 7);
    case "jahr": return a.spent_on.slice(0, 4);
  }
};

export function nameZu(m: Merkmal | "jahr", wert: string, { nameVon, termine, kasse }: Umfeld): string {
  switch (m) {
    case "stand": return standName(wert as Auslage["status"], kasse);
    case "mitglied": return nameVon(wert === OHNE ? null : wert);
    case "termin": return wert === OHNE ? "Ohne Veranstaltung" : termine.find((t) => t.id === wert)?.title ?? "Frühere Veranstaltung";
    case "art": return KATEGORIE[wert as Auslage["category"]];
    case "monat": return nachMuster(`${wert}-01`, "MMMM yyyy");
    case "jahr": return wert;
  }
}

/** Zusammen, in Cent gerechnet; Abgelehntes kostet den Verein nichts und zählt nur in seiner eigenen Gruppe. */
export const summe = (auslagen: Auslage[]) => {
  const zaehlt = auslagen.some((a) => a.status !== "rejected") ? auslagen.filter((a) => a.status !== "rejected") : auslagen;
  return zaehlt.reduce((s, a) => s + Math.round(Number(a.amount) * 100), 0) / 100;
};

/** Teilt nach einem Merkmal auf: Stand in Arbeitsreihenfolge, Monate und Termine neueste zuerst, der Rest nach Namen. */
export function gruppiere(auslagen: Auslage[], m: Merkmal, umfeld: Umfeld): Gruppe[] {
  const werte = [...new Set(auslagen.map((a) => wertVon(a, m)))];
  const beginn = (wert: string) => umfeld.termine.find((t) => t.id === wert)?.start_date ?? "";
  const vergleich = (a: string, b: string) =>
    m === "stand" ? REIHENFOLGE.indexOf(a) - REIHENFOLGE.indexOf(b)
      : m === "monat" ? b.localeCompare(a)
        : m === "termin" ? beginn(b).localeCompare(beginn(a))
          : nameZu(m, a, umfeld).localeCompare(nameZu(m, b, umfeld), "de");
  return werte.sort(vergleich).map((wert) => {
    const hier = auslagen.filter((a) => wertVon(a, m) === wert);
    return { wert, name: nameZu(m, wert, umfeld), auslagen: hier, summe: summe(hier) };
  });
}

/** Lässt übrig, was zu allen Filtern und jedem Wort der Suche passt. */
export function filtere(auslagen: Auslage[], filter: Filter, suche: string, umfeld: Umfeld): Auslage[] {
  const woerter = suche.toLocaleLowerCase("de").split(/\s+/).filter(Boolean);
  return auslagen.filter((a) => {
    if (Object.entries(filter).some(([m, wert]) => wert && wertVon(a, m as Merkmal) !== wert)) return false;
    const text = [a.title, a.note, umfeld.nameVon(a.user_id), nameZu("termin", wertVon(a, "termin"), umfeld), KATEGORIE[a.category]].join(" ").toLocaleLowerCase("de");
    return woerter.every((w) => text.includes(w));
  });
}
