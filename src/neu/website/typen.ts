import type { ReactNode } from "react";

/** Text aus dem Editor: in der Datenbank HTML, im Editor ein React-Baum. */
export type Formatiert = string | ReactNode;

/** Ein Bild aus der Bildverwaltung mit dem Ausschnitt, der im Rahmen stehen soll. */
export interface BildAngabe {
  bildSchluessel: string;
  /** Lage im Rahmen wie bei `object-position`, z. B. „62% 50%“; ohne Angabe die Mitte. */
  ausschnitt?: string;
}

/** Steht an jedem Baustein, dessen Text der Verein noch nicht gelesen hat. */
export interface Durchsicht {
  durchsehen?: boolean;
}

export interface WappenstartAngaben {
  ueberschrift: string;
  /** Zweite Hälfte der Überschrift; sie bricht nicht um. */
  hervorgehoben?: string;
  inhalt: Formatiert;
  knopf?: string;
  ziel?: string;
  /** Genau zwei Wappen: links das der Region, rechts das des Vereins. */
  wappen: BildAngabe[];
}

export interface VorstellungAngaben extends BildAngabe, Durchsicht {
  ueberschrift: string;
  inhalt: Formatiert;
  eckdaten: { titel: string; wert: string }[];
  knopf?: string;
  ziel?: string;
}

export interface DreiZeitenAngaben {
  ueberschrift: string;
  zeiten: (BildAngabe & {
    titel: string;
    jahre: string;
    text: string;
    knopf: string;
    ziel: string;
    /** Welche Stelle des Bildes im schmalen Rahmen steht, in Prozent von links. */
    blick?: number;
  })[];
}

export interface KlammerAngaben extends BildAngabe, Durchsicht {
  ueberschrift: string;
  text: string;
  knopf?: string;
  ziel?: string;
}

export interface UnterwegsAngaben {
  /** Überschrift und Satz, solange Termine anstehen. */
  ueberschrift: string;
  text?: string;
  /** Überschrift und Satz, wenn nur noch der Rückblick bleibt. */
  titel: string;
  hinweis?: string;
  /** Wie viele vergangene Termine ohne kommende dastehen. */
  anzahl: number;
}

export interface ZweiWegeAngaben {
  wege: (BildAngabe & { titel: string; text: string; knopf: string; ziel: string })[];
}

export interface KopfbildAngaben extends BildAngabe {
  ueberschrift: string;
  unterzeile?: string;
  eckzeile: { wert: string }[];
}

export interface KapitelAngaben extends Durchsicht {
  ueberschrift: string;
  /** Kurzer Name für die Leiste unter dem Kopfbild; ohne ihn steht dort die Überschrift. */
  beschriftung?: string;
  inhalt: Formatiert;
  /** Sprungziel in der Adresse, z. B. „mitmachen“ für /verein#mitmachen. */
  anker: string;
}

export interface AbschnittAngaben extends BildAngabe, Durchsicht {
  ueberschrift: string;
  inhalt: Formatiert;
  bildart: "ohne" | "foto" | "siegel" | "wappen";
  bildunterschrift?: string;
  punkte: { titel: string; text: string }[];
  /** Liste mit Name links und Jahren rechts, etwa bisherige Auftritte. */
  stationen: { name: string; jahre: string }[];
}

export interface TextkarteAngaben extends BildAngabe, Durchsicht {
  ueberschrift: string;
  inhalt: Formatiert;
  bildunterschrift?: string;
}

export interface ThemaAngaben extends BildAngabe, Durchsicht {
  ueberschrift: string;
  einleitung?: string;
  spalten: { titel: string; inhalt: Formatiert }[];
}

export interface BilderpaarAngaben {
  art: "versetzt" | "hochformat";
  bilder: (BildAngabe & { bildunterschrift?: string })[];
}

export interface VorfuehrungenAngaben {
  eintraege: (BildAngabe & { titel: string; unterzeile?: string; jahre?: string })[];
}

export interface StichworteAngaben {
  eintraege: { titel: string; text: string }[];
}

export interface AusruestungAngaben {
  ueberschrift: string;
  text?: string;
  stuecke: { titel: string; bildSchluessel: string }[];
  anker?: string;
}

export interface DarstellungslisteAngaben {
  ueberschrift: string;
  eintraege: (BildAngabe & { titel: string; text: string; jahre?: string; ziel: string })[];
}

export interface MitmachWegAngaben extends Durchsicht {
  spalten: { titel: string; inhalt: Formatiert }[];
  ueberschrift: string;
  schritte: { titel: string; inhalt: Formatiert }[];
  knopf?: string;
  ziel?: string;
}

export interface AnfrageAngaben {
  ueberschrift: string;
}

export interface BegruendungAngaben extends Durchsicht {
  ueberschrift: string;
  inhalt: Formatiert;
}

export interface BilderstreifenAngaben {
  ueberschrift: string;
  bilder: {
    bildSchluessel: string;
    /** Steht unter dem großen Bild; ohne sie die Bildbeschreibung. */
    bildunterschrift?: string;
  }[];
}

export interface FragenAngaben extends Durchsicht {
  ueberschrift: string;
  fragen: { titel: string; inhalt: Formatiert }[];
}

export interface NachweiseAngaben {
  /** Kategorie, deren gepflegte Quellen dastehen; leer = keine Quellen. */
  epoche: string;
  /** Quellen, die nur auf der neuen Website stehen sollen. */
  weitereQuellen?: { quelle: string }[];
  /** Bildnachweise, ein Absatz je Bild. */
  inhalt: Formatiert;
}

export interface NaechsteSeiteAngaben extends BildAngabe {
  oberzeile: string;
  titel: string;
  ziel: string;
}

export interface ZeitreiseAngaben {
  ueberschrift: string;
  /** Zeichen, das auf der Karte am Sitz des Vereins steht. */
  bildSchluessel: string;
  /**
   * Die Texte der Stationen. Welche Karte zu welcher Station gehört, legt
   * `zeitreise/fahrplan.ts` fest; `station` verbindet beides.
   */
  stationen: (BildAngabe & {
    station: string;
    titel: string;
    unterzeile: string;
    text: string;
    knopf?: string;
    ziel?: string;
  })[];
}
