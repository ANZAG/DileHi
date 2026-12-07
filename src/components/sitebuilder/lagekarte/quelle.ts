import type { Texte } from "@/lib/texte";
import type { Zeitpunkt } from "./NassauKarte";

/**
 * Die Quellenzeile unter einer Lagekarte: die Vorlage dieses Zeitpunkts, falls
 * er eine eigene hat, dann die Kartendaten aller Zeitpunkte. Die Lizenzen
 * (CC BY, CC BY-SA, ODbL) verlangen sie überall, wo die Karte erscheint.
 *
 * Eigene Datei ohne Kartendaten, damit Seiten sie einbinden können, ohne die
 * Karte selbst mitzuladen.
 */
export function kartenQuelle(t: Texte, zeit: Zeitpunkt): string {
  return [t.lagekarte[zeit].quelle, t.lagekarte.quellen].filter(Boolean).join(" ");
}
