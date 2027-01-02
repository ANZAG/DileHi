import type { Brettart } from "./bretter";
import { SEITEN, type Farbe } from "./farben";

export * from "./farben";

/** Die Figuren: zuerst die sechs des gewöhnlichen Schachs mit ihren deutschen Namen um 1300, dann die der großen Spiele. */
export const FIGUREN = ["König", "Königin", "Alter", "Ritter", "Roch", "Vende", "Kurier", "Rat", "Schleich", "Turm", "Löwe", "Nashorn", "Giraffe", "Krokodil", "Anqa", "Bauer", "Pferd", "Elefant", "Berater"] as const;
export type Figurenart = (typeof FIGUREN)[number];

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
  /** Dorthin zieht ein Bauer, wenn es seine Farbe nicht schon sagt: Spalten und Reihen je Schritt. */
  lauf?: readonly [number, number];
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
  /** Von wem der Wurf stammt, wenn ein anderer nutzt, was übrig blieb. */
  geerbt?: Farbe;
  /** Wie oft jede Stellung schon auf dem Brett stand. */
  gesehen: Readonly<Record<string, number>>;
  /** Züge, seit zuletzt etwas geschah, das die Partie voranbringt. */
  ruhig: number;
  /** Nüsse oder Marken, um die das Spiel selbst geht. */
  marken?: Partial<Record<Farbe, number>>;
  /** Wie viele davon eine Farbe im Lauf des Spiels bekommen hat. */
  gewonnen?: Partial<Record<Farbe, number>>;
  /** Was davon in der Mitte liegt. */
  mitte?: number;
  /** Die wievielte Runde läuft, wenn das Spiel danach endet. */
  runde?: number;
  /** Wer nicht mehr mitspielt, in der Reihenfolge des Ausscheidens. */
  aus?: readonly Farbe[];
  /** So viele Steine hat eine Farbe geschlagen, seit ihre Sperre steht. */
  gefangen?: Partial<Record<Farbe, number>>;
  /** Hat seinen Wurf nicht ziehen können und deshalb verloren. */
  haengt?: Farbe;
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
  /** Wer mitspielt, in der Reihenfolge der Züge; ohne Angabe Hell und Dunkel. */
  farben?: readonly Farbe[];
  /** So viele Würfel fallen vor jedem Zug. */
  wuerfel?: number;
  /** So viele Flächen hat ein Würfel; ohne Angabe sechs. */
  flaechen?: number;
  /** Wie heißt, was in `Lage.marken` gezählt wird. */
  marken?: string;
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
  /** Bei diesem Abstand der Werte gewinnt der Bessere etwa drei von vier Spielen; ohne Angabe gilt, was für sein Brett üblich ist. */
  spanne?: number;
}

/** Der Gegner in einem Spiel zu zweit. */
export const andere = (farbe: Farbe): Farbe => (farbe === "hell" ? "dunkel" : "hell");
/** Wer mitspielt, in der Reihenfolge der Züge. */
export const spielerVon = (spiel: Pick<Brettspiel, "farben">): readonly Farbe[] => spiel.farben ?? SEITEN;

/** Wer als Nächster dran ist; wer ausgeschieden ist, wird übergangen. */
export function naechster(farben: readonly Farbe[], von: Farbe, aus: readonly Farbe[] = []): Farbe {
  const ab = farben.indexOf(von);
  return [...farben.slice(ab + 1), ...farben.slice(0, ab + 1)].find((f) => !aus.includes(f)) ?? von;
}

/** Die Steine nach ihrem Ort; auf einem Ort mit mehreren Steinen der oberste. */
export const aufBrett = (steine: readonly Stein[]): Map<string, Stein> => new Map(steine.map((s) => [s.ort, s]));

/** Dieselben Steine, einige davon verändert. */
export const mit = (steine: readonly Stein[], neu: Record<string, Partial<Stein>>): Stein[] => steine.map((s) => (neu[s.id] ? { ...s, ...neu[s.id] } : s));

/** Zählt die Stellung mit und gibt beides zurück, damit dreimal dieselbe Lage auffällt. */
export function gezaehlt(lage: Lage): Lage {
  const orte = lage.steine.map((s) => s.farbe + (s.art ?? "") + s.ort);
  // Runde Steine gleichen einander; bei Figuren spart sich das Gerät das Sortieren.
  const bild = `${lage.dran}:${(lage.steine[0].art ? orte : orte.sort()).join(" ")}`;
  return { ...lage, gesehen: { ...lage.gesehen, [bild]: (lage.gesehen[bild] ?? 0) + 1 } };
}

/** Stand eine Stellung dreimal auf dem Brett? */
export const dreimal = (lage: Lage): boolean => Object.values(lage.gesehen).some((n) => n >= 3);
