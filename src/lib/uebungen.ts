/** Ein Kommando mit dem, was darauf geschieht. Alle Zeiten in Sekunden seit dem Anfang der Bewegung im Modell. */
export interface Kommando {
  /** Leer, wenn die Bewegung ohne Kommando folgt. */
  kommando: string;
  /** Dasselbe Kommando auf Französisch. */
  franzoesisch?: string;
  /** Was zu tun ist, in einfachen Worten. */
  text?: string;
  /** Je Bewegung ein Satz. */
  teile?: string[];
  von: number;
  /** Ab hier bewegt sich etwas, davor wird gerufen. */
  los?: number;
  bis: number;
  /** Die einzelnen Bewegungen; dazwischen steht der Mann still. */
  bewegungen?: { von: number; bis: number }[];
}

/** Eine Übung zum Ansehen: ein Modell mit einer Bewegung, unterteilt nach Kommandos. */
export interface Uebung {
  id: string;
  name: string;
  /** Pfad im Ordner `bilder/`. */
  modell: string;
  /** Name der Bewegung im Modell; ohne Angabe die Kennung der Übung. */
  animation?: string;
  /** Wie viele Leute mitmachen. */
  leute?: number;
  text?: string;
  /** Kennung der Bildtafel mit den Zeichnungen und Quellen. */
  tafel?: string;
  quelle?: string;
  /** Was das Modell noch nicht zeigt. */
  luecke?: string;
  /** Worauf sich der Ablauf stützt, wenn er nicht in Bewegungen zerfällt. */
  ablauf?: string;
  /** Was über die Stellung nach einer Bewegung zu sagen ist; ohne Angabe gilt der Satz aus `lagen`. */
  stellung?: string;
  schritte: Kommando[];
}

/** Übungen zum Aussuchen und Abspielen, nach Gruppen geordnet. */
export interface Uebungsbuch {
  titel?: string;
  text?: string;
  /** Zeigt die erste Übung, bis das Modell geladen ist. */
  standbild?: string;
  /** Sätze, die beim Abspielen sagen, was belegt und was angenommen ist. */
  lagen?: { ruf?: string; bewegung?: string; stellung?: string; ablauf?: string };
  gruppen: { id: string; name: string; text?: string; uebungen: Uebung[] }[];
  hinweise?: { name: string; text: string }[];
}

/** Wo eine Übung gerade steht. */
export interface Uebungsstand {
  /** Das laufende Kommando; −1 vor dem ersten. */
  schritt: number;
  /** Die laufende oder zuletzt beendete Bewegung; −1 davor. */
  bewegung: number;
  lage: "anfang" | "ruf" | "bewegung" | "stellung" | "ablauf";
}

/** Gleitkommazahlen treffen eine Grenze selten genau. */
const SPIEL = 0.005;

/** Welches Kommando zu einer Zeit gilt und ob gerufen wird, sich etwas bewegt oder alle stehen. */
export function standBei({ schritte }: Uebung, zeit: number): Uebungsstand {
  const t = zeit + SPIEL;
  const schritt = schritte.reduce((letzter, s, i) => (t >= s.von ? i : letzter), -1);
  const s = schritte[schritt];
  if (!s) return { schritt, bewegung: -1, lage: "anfang" };
  if (s.los !== undefined && t < s.los) return { schritt, bewegung: -1, lage: "ruf" };
  if (!s.bewegungen?.length) return { schritt, bewegung: -1, lage: "ablauf" };
  const bewegung = s.bewegungen.reduce((letzte, b, i) => (t >= b.von ? i : letzte), -1);
  return { schritt, bewegung, lage: bewegung >= 0 && zeit < s.bewegungen[bewegung].bis - SPIEL ? "bewegung" : "stellung" };
}

/** Was unter der Bühne steht: woran man erkennt, was belegt und was angenommen ist. */
export function lageInWorten(buch: Uebungsbuch, uebung: Uebung, { schritt, bewegung, lage }: Uebungsstand): string {
  const viele = (uebung.schritte[schritt]?.bewegungen?.length ?? 0) > 1;
  const mit = (anfang: string, satz = "") => (viele ? `${anfang}: ${satz}` : satz);
  switch (lage) {
    case "anfang": return "";
    case "ruf": return buch.lagen?.ruf ?? "";
    case "bewegung": return mit(`Bewegung ${bewegung + 1} von ${uebung.schritte[schritt].bewegungen?.length}`, buch.lagen?.bewegung);
    case "stellung": return mit(`Ende der Bewegung ${bewegung + 1}`, uebung.stellung ?? buch.lagen?.stellung);
    case "ablauf": return uebung.ablauf ?? buch.lagen?.ablauf ?? "";
  }
}

/** Was an den Angaben nicht stimmt, in Sätzen für die Hinweisliste. */
export function uebungsMaengel(buch: Uebungsbuch): string[] {
  const alle = buch.gruppen.flatMap((g) => g.uebungen ?? []);
  const doppelt = alle.filter((u, i) => alle.findIndex((v) => v.id === u.id) !== i);
  return [
    ...buch.gruppen.filter((g) => !g.uebungen?.length).map((g) => `uebungen: Die Gruppe „${g.name}“ ist leer.`),
    ...doppelt.map((u) => `uebungen: Die Kennung „${u.id}“ kommt zweimal vor.`),
    ...alle.filter((u) => !/\.glb$/i.test(u.modell ?? "")).map((u) => `uebungen: ${u.name} braucht ein „modell“ (GLB unter bilder/).`),
    ...alle.filter((u) => !u.schritte?.length || u.schritte.some((s, i) => !(s.bis > s.von) || (i > 0 && s.von < u.schritte[i - 1].bis - SPIEL)))
      .map((u) => `uebungen: Bei ${u.name} passen die Zeiten nicht; jedes Kommando braucht „von“ und „bis“, eins nach dem anderen.`),
  ];
}
