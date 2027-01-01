import type { Brettart } from "./bretter";

export type Farbe = "hell" | "dunkel";

/** Die Schachfiguren mit ihren Namen in den deutschen Texten um 1300. */
export type Figurenart = "König" | "Königin" | "Alter" | "Ritter" | "Roch" | "Vende";

/** Was auf einer freien Fläche stehen, liegen oder laufen kann. */
export const SACHEN = ["Mensch", "Kind", "Reiter", "Blinder", "Kugel", "Ziel", "Kegel", "Ball", "Feldstein", "Münze", "Ei", "Hahn", "Huhn", "Hirsch", "Hase", "Fisch", "Halm", "Langhalm", "Ringlein", "Knöchel", "Kreisel", "Bohne", "Schnurritter", "Faust", "Korb", "Kranz", "Horn", "Fiedel"] as const;
export type Sache = (typeof SACHEN)[number];

/** Neben den Punkten des Bretts: noch in der Hand, wartet auf den Wiedereinstieg, vom Brett genommen, ins Ziel gebracht. */
export const HAND = "hand";
export const WARTET = "wartet";
export const WEG = "weg";
export const ZIEL = "ziel";

/** Ein Stein mit seinem Ort: ein Punkt des Bretts oder einer der Plätze daneben. */
export interface Stein {
  id: string;
  farbe: Farbe;
  ort: string;
  art?: Figurenart;
  /** Nur auf freien Flächen. */
  sache?: Sache;
  /** Der Name, unter dem eine Anleitung diesen Stein bewegt, wenn der Ort dafür zu umständlich ist. */
  name?: string;
  /** Hat die Figur schon gezogen? Davon hängen die Sprünge beim ersten Zug ab. */
  gezogen?: boolean;
}

/** Ein halber oder ganzer Zug: Ein Stein geht an einen Ort. Geht ein fremder Stein nach `WEG`, wird er genommen. */
export interface Zug {
  stein: string;
  nach: string;
  /** Steine, die dabei geschlagen werden. */
  schlaegt?: string[];
  /** Der Würfel, den der Zug verbraucht, als Stelle in `Lage.wuerfel`. */
  wuerfel?: number;
}

/** Alles, was den Stand einer Partie ausmacht. */
export interface Lage {
  steine: readonly Stein[];
  dran: Farbe;
  /** So viele fremde Steine darf der Spieler gerade wegnehmen. */
  nimmt?: number;
  /** Dieser Stein darf weiterspringen. */
  springt?: string;
  /** Der letzte Wurf; `null` heißt: Erst würfeln. */
  wuerfel?: readonly number[] | null;
  /** Würfel, die noch zu ziehen sind, als Stellen in `wuerfel`. */
  offen?: readonly number[];
  /** Diese Würfel hat der Gegner nicht gebraucht; der Spieler nutzt sie vor seinem eigenen Wurf. */
  geerbt?: boolean;
  /** Wie oft jede Stellung schon auf dem Brett stand. */
  gesehen: Readonly<Record<string, number>>;
  /** Züge, seit zuletzt geschlagen wurde. */
  ruhig: number;
  /** Was gerade geschah und sich nicht von selbst erklärt, etwa ein verfallener Wurf. */
  meldung?: string;
}

/** Wie eine Partie ausging; ohne Sieger ist sie unentschieden. */
export interface Ausgang {
  sieger: Farbe | null;
  grund: string;
}

/** Die Regeln eines Brettspiels. Alle Funktionen geben eine neue Lage zurück. */
export interface Brettspiel {
  brett: Brettart;
  /** So viele Würfel fallen vor jedem Zug. */
  wuerfel?: number;
  /** Wie viele halbe Züge der Gegner am Gerät vorausrechnet. */
  tiefe: number;
  anfang: () => Lage;
  zuege: (lage: Lage) => Zug[];
  ziehe: (lage: Lage, zug: Zug) => Lage;
  /** Legt einen Wurf auf den Tisch; geht damit nichts, ist gleich der andere dran. */
  wirf?: (lage: Lage, augen: number[]) => Lage;
  /** Beendet einen Zug, den man fortsetzen dürfte, aber nicht muss. */
  aufhoeren?: (lage: Lage) => Lage;
  ausgang: (lage: Lage) => Ausgang | null;
  /** Was jetzt zu tun ist. */
  ansage: (lage: Lage) => string;
  /** Wie gut die Lage für eine Farbe ist; höher ist besser. */
  wert: (lage: Lage, fuer: Farbe) => number;
}

export const andere = (farbe: Farbe): Farbe => (farbe === "hell" ? "dunkel" : "hell");
export const NAME: Record<Farbe, string> = { hell: "Hell", dunkel: "Dunkel" };

/** Die Steine nach ihrem Ort; auf einem Ort mit mehreren Steinen der oberste. */
export const aufBrett = (steine: readonly Stein[]): Map<string, Stein> => new Map(steine.map((s) => [s.ort, s]));

/** Dieselben Steine, einige davon verändert. */
export const mit = (steine: readonly Stein[], neu: Record<string, Partial<Stein>>): Stein[] => steine.map((s) => (neu[s.id] ? { ...s, ...neu[s.id] } : s));

/** Zählt die Stellung mit und gibt beides zurück, damit dreimal dieselbe Lage auffällt. */
export function gezaehlt(lage: Lage): Lage {
  const bild = `${lage.dran}:${lage.steine.map((s) => `${s.farbe[0]}${s.art?.slice(0, 3) ?? ""}${s.ort}`).sort().join(" ")}`;
  return { ...lage, gesehen: { ...lage.gesehen, [bild]: (lage.gesehen[bild] ?? 0) + 1 } };
}

/** Stand eine Stellung dreimal auf dem Brett? */
export const dreimal = (lage: Lage): boolean => Object.values(lage.gesehen).some((n) => n >= 3);
