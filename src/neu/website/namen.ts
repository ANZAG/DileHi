import { VORSILBE_NEU } from "@/lib/websiteUmstieg";

/**
 * Die Bausteine der neuen Website. Die Seitenanzeige erkennt an ihnen, welche
 * Gestaltung sie laden muss, ohne die Bausteine selbst zu laden.
 */
export const NEUE_NAMEN = [
  "Wappenstart", "Vorstellung", "DreiZeiten", "Klammer", "Unterwegs", "ZweiWege",
  "Kopfbild", "Kapitel", "Abschnitt", "Textkarte", "Thema", "Bilderpaar", "Vorfuehrungen", "Stichworte",
  "Ausruestung", "Darstellungsliste", "MitmachWeg", "Anfrage",
  "Begruendung", "Bilderstreifen", "Fragen", "Nachweise", "NaechsteSeite", "Zeitreise",
] as const;

export type NeuerName = (typeof NEUE_NAMEN)[number];

const NEU = new Set<string>(NEUE_NAMEN);

/** Ob eine Seite aus den Bausteinen der neuen Website besteht. */
export const istNeueSeite = (bausteine: { type: string }[] | undefined) => Boolean(bausteine?.some((b) => NEU.has(b.type)));

/**
 * Welche Bausteine der Editor für eine Seite anbietet: die der neuen Website
 * oder die bisherigen.
 *
 * @param gilt Ob die neue Website für Besucher gilt; danach richtet sich eine
 *             Seite, die noch leer ist.
 */
export function bautMitNeuen(seite: { slug: string; design?: string | null }, bausteine: { type: string }[], gilt: boolean) {
  if (seite.design || seite.slug.startsWith(VORSILBE_NEU)) return seite.design !== "bisher";
  return bausteine.length > 0 ? istNeueSeite(bausteine) : gilt;
}
