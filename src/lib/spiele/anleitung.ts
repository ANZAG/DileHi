import { brettVon, istFlaeche, istSchachbrett, type Brettart } from "./bretter";
import { FIGUREN_AUF, erreichbar } from "./gangarten";
import { BRETTSPIELE, istBrettspiel, istWuerfelspiel } from "./index";
import { FARBEN, FIGUREN, HAND, NAME, SACHEN, WARTET, WEG, ZIEL, aufBrett, mit, type Farbe, type Figurenart, type Sache, type Stein } from "./typen";

/**
 * Ein Schritt der Anleitung: ein Satz und, was sich dazu auf dem Brett bewegt.
 * Ohne `stellung` geht es weiter, wo der Schritt davor aufgehört hat.
 */
export interface Spielschritt {
  titel: string;
  text: string;
  /**
   * Wer wo steht, z. B. `hell: a1, b2; dunkel: c3, hand x3`, beim Schach `hell: König e1, Vende e2`.
   * Auf einer freien Fläche steht davor, was es ist, und wahlweise ein Name: `hell: Mensch=anna 20-60, Kugel 30-60`.
   */
  stellung?: string;
  /**
   * Was nacheinander geschieht, je Zeile ein Bild: `a1 nach a4`, `hell setzt b2`, `hell setzt 6 x5`, `c3 weg`,
   * `c3 wartet`, `c3 hinaus`, `a8 wird Königin`, `anna nach 20-60`, `wurf 3 5`, `zeige a1 b2`, `ziele d1`; mehreres zugleich mit
   * Komma, hinter `|` ein kurzer Satz dazu.
   */
  ablauf?: string[];
  /** Eine Bildtafel oder ein Bild unter `bilder/` statt des Bretts. */
  bild?: string;
}

/** Eine Stellung, in der einer in fester Zahl von Zügen mattsetzt. */
export interface Spielaufgabe {
  id: string;
  name: string;
  text: string;
  stellung: string;
  dran?: Farbe;
  zuege: number;
  tipp?: string;
  /** Die Züge beider Seiten, geschrieben wie in `Spielschritt.ablauf`. */
  loesung: string[];
}

/** Eine Linie, ein Ring, eine Grube, ein Beet oder ein Wort auf einer freien Fläche, gemessen von links oben. */
export type Bodenzeichen = { art: "linie"; von: [number, number]; bis: [number, number] } | { art: "ring" | "grube" | "beet"; mitte: [number, number]; radius: number } | { art: "wort"; mitte: [number, number]; text: string };

/** Ein Spiel mit Anleitung, zum Spielen am Gerät und zum Drucken. */
export interface Spielanleitung {
  id: string;
  name: string;
  /** Welche Regeln das Gerät anwendet; ohne Angabe gibt es nur die Anleitung. */
  regeln?: string;
  /** Nur nötig, wenn `regeln` fehlt und trotzdem ein Brett zu sehen sein soll. */
  brett?: Brettart;
  /** Was auf einer freien Fläche fest eingezeichnet ist. */
  boden?: Bodenzeichen[];
  /** Für Spiele auf einem Brett, das das Gerät nicht zeichnet: eine Bildtafel oder ein Bild unter `bilder/`. */
  bild?: string;
  /** Ein Satz, worum es geht. */
  text: string;
  /** Was man braucht, wie viele spielen, wie lange es dauert. */
  angaben?: { name: string; text: string }[];
  /** So gewinnt man. */
  ziel?: string;
  schritte: Spielschritt[];
  /** Zeigt, wie jede Schachfigur zieht, um 1300 und heute. */
  figuren?: { art: Figurenart; feld: string; text: string }[];
  aufgaben?: Spielaufgabe[];
  /** Andere Fassungen desselben Spiels; Regeln, die das Gerät kennt, lassen sich auch spielen. */
  varianten?: { name: string; text: string; regeln?: string }[];
  /** Woher die Regeln kommen: Buch, Herausgeber, Deutsche Texte, Wir. */
  herkunft?: { name: string; text: string }[];
  /** Was Gäste fragen und was man antwortet. */
  fragen?: { frage: string; antwort: string }[];
  /** Für die Spielleitung: womit man beginnt und worauf man achtet. */
  leitung?: string[];
}

/** Ein Augenblick der Anleitung. */
export interface Spielbild {
  steine: readonly Stein[];
  wurf?: number[];
  /** Hervorgehobene Punkte. */
  zeige: readonly string[];
  text?: string;
}

/** Was an der Schreibweise einer Anleitung nicht stimmt. */
export class Spielfehler extends Error {}

/** Die meisten Flächen hat der Würfel des Großen Schachs. */
const HOECHSTE_AUGEN = 8;
const DANEBEN = new Set([HAND, WARTET, WEG, ZIEL]);
const teile = (text: string, trenner: string) => text.split(trenner).map((t) => t.trim()).filter(Boolean);

/** Die Farbe zu ihrem Namen in einer Anleitung, kleingeschrieben: `hell`, `grün`, `saturn`. */
const farbeZu = (wort: string): Farbe | undefined => FARBEN.find((f) => NAME[f].toLowerCase() === wort);

/** Das Brett, auf dem eine Anleitung spielt; Würfelspiele haben keins. */
export const brettZu = (spiel: Pick<Spielanleitung, "regeln" | "brett">): Brettart | undefined => spiel.brett ?? (istBrettspiel(spiel.regeln) ? BRETTSPIELE[spiel.regeln].brett : undefined);

function pruefeOrt(ort: string, brett: Brettart) {
  if (!DANEBEN.has(ort) && !brettVon(brett).punkte.has(ort.replace(/\+$/, ""))) throw new Spielfehler(`„${ort}“ gibt es auf diesem Brett nicht.`);
  return ort;
}

/** Was auf einem Brett stehen kann; eine leere Liste heißt: runde Steine. */
const artenAuf = (brett: Brettart): readonly string[] => (istSchachbrett(brett) ? FIGUREN_AUF[brett] : istFlaeche(brett) ? SACHEN : []);

/** Liest eine Stellung wie `hell: a1, b2; dunkel: c3`. */
export function stellungLesen(text: string, brett: Brettart): Stein[] {
  const nummer = new Map<Farbe, number>();
  const arten = artenAuf(brett);
  return teile(text, ";").flatMap((seite) => {
    const [, wort, liste] = seite.match(/^(\p{Ll}+)\s*:\s*(.*)$/su) ?? [];
    const farbe = farbeZu(wort);
    if (!farbe) throw new Spielfehler(`Eine Stellung beginnt mit einer Farbe wie „hell:“ oder „dunkel:“, nicht mit „${seite}“.`);
    return teile(liste, ",").flatMap((eintrag) => {
      const [, art, name, ort, anzahl] = eintrag.match(/^(?:(\p{Lu}\p{L}+)(?:=(\p{Ll}[\p{L}\d]*))?\s+)?(\S+)(?:\s+x(\d+))?$/u) ?? [];
      if (!ort || (arten.length ? !arten.includes(art) : !!art)) throw new Spielfehler(`„${eintrag}“ ist kein Stein mit Ort.`);
      pruefeOrt(ort, brett);
      const was = istFlaeche(brett) ? { sache: art as Sache } : art ? { art: art as Figurenart } : {};
      return Array.from({ length: Number(anzahl ?? 1) }, (): Stein => {
        nummer.set(farbe, (nummer.get(farbe) ?? 0) + 1);
        return { id: `${farbe}${nummer.get(farbe)}`, farbe, ort, ...was, ...(name && { name }) };
      });
    });
  });
}

const aufPunkt = (steine: readonly Stein[], ort: string) => {
  const stein = steine.find((s) => s.name === ort) ?? aufBrett(steine).get(ort);
  if (!stein) throw new Spielfehler(`Auf „${ort}“ steht kein Stein.`);
  return stein;
};
const verschiebe = (steine: readonly Stein[], ort: string, nach: string) => {
  const { id } = aufPunkt(steine, ort);
  return [...steine.filter((s) => s.id !== id), ...mit(steine.filter((s) => s.id === id), { [id]: { ort: nach, gezogen: true } })];
};

/** Setzt eine Zeile des Ablaufs um. */
function bildNach(vorher: Spielbild, zeile: string, brett: Brettart | undefined): Spielbild {
  const [handlung, ...rest] = teile(zeile, "|");
  let bild: Spielbild = { steine: vorher.steine, wurf: vorher.wurf, zeige: [], ...(rest.length && { text: rest.join(" | ") }) };
  for (const h of teile(handlung, ",")) {
    const [erstes, zweites, drittes, wieOft] = h.split(/\s+/);
    if (erstes === "wurf") {
      const augen = h.split(/\s+/).slice(1).map(Number);
      if (!augen.length || augen.some((a) => !(a >= 1 && a <= HOECHSTE_AUGEN))) throw new Spielfehler(`„${h}“ ist kein Wurf.`);
      bild = { ...bild, wurf: augen };
      continue;
    }
    if (!brett) throw new Spielfehler(`„${h}“ braucht ein Brett.`);
    if (erstes === "zeige") bild = { ...bild, zeige: h.split(/\s+/).slice(1).map((p) => pruefeOrt(p, brett)) };
    else if (erstes === "ziele") {
      bild = { ...bild, zeige: erreichbar(aufPunkt(bild.steine, zweites), aufBrett(bild.steine), brett) };
    } else if (zweites === "nach") bild = { ...bild, steine: verschiebe(bild.steine, erstes, pruefeOrt(drittes, brett)) };
    else if (zweites === "setzt") {
      pruefeOrt(drittes, brett);
      const anzahl = Number(wieOft?.replace(/^x/, "") ?? 1);
      // Ein geschlagener Stein kommt immer vor denen aus der Hand herein.
      const ausHand = [WARTET, HAND].flatMap((ort) => bild.steine.filter((s) => s.farbe === farbeZu(erstes) && s.ort === ort)).slice(0, anzahl);
      if (!(anzahl >= 1) || ausHand.length < anzahl) throw new Spielfehler(`„${h}“: So viele Steine hat ${erstes} nicht in der Hand.`);
      bild = { ...bild, steine: mit(bild.steine, Object.fromEntries(ausHand.map((s) => [s.id, { ort: drittes }]))) };
    } else if (zweites === "weg") bild = { ...bild, steine: verschiebe(bild.steine, erstes, WEG) };
    else if (zweites === "wartet") bild = { ...bild, steine: verschiebe(bild.steine, erstes, WARTET) };
    else if (zweites === "hinaus") bild = { ...bild, steine: verschiebe(bild.steine, erstes, ZIEL) };
    else if (zweites === "wird" && istFlaeche(brett) && (SACHEN as readonly string[]).includes(drittes)) bild = { ...bild, steine: mit(bild.steine, { [aufPunkt(bild.steine, erstes).id]: { sache: drittes as Sache } }) };
    else if (zweites === "wird" && (FIGUREN as readonly string[]).includes(drittes)) bild = { ...bild, steine: mit(bild.steine, { [aufPunkt(bild.steine, erstes).id]: { art: drittes as Figurenart, gezogen: false } }) };
    else throw new Spielfehler(`„${h}“ ist unbekannt.`);
  }
  return bild;
}

/** Alle Bilder einer Anleitung, je Schritt das Anfangsbild und dann je Zeile des Ablaufs eins. */
export function bilderfolge(schritte: Pick<Spielschritt, "stellung" | "ablauf">[], brett: Brettart | undefined): Spielbild[][] {
  let steine: readonly Stein[] = [];
  return schritte.map((s) => {
    if (s.stellung && brett) steine = stellungLesen(s.stellung, brett);
    const bilder: Spielbild[] = [{ steine, zeige: [] }];
    for (const zeile of s.ablauf ?? []) bilder.push(bildNach(bilder[bilder.length - 1], zeile, brett));
    steine = bilder[bilder.length - 1].steine;
    return bilder;
  });
}

/** Die Bilder zur Lösung einer Aufgabe. */
export const loesungsbilder = (aufgabe: Spielaufgabe): Spielbild[] => bilderfolge([{ stellung: aufgabe.stellung, ablauf: aufgabe.loesung }], "schach")[0];

/** Was an einer Anleitung nicht stimmt, in Sätzen für die Hinweisliste. */
export function anleitungMaengel(spiel: Spielanleitung): string[] {
  const maengel: string[] = [];
  const pruefe = (wo: string, tue: () => unknown) => {
    try {
      tue();
    } catch (fehler) {
      if (!(fehler instanceof Spielfehler)) throw fehler;
      maengel.push(`spiele: ${spiel.name}, ${wo}: ${fehler.message}`);
    }
  };
  for (const regeln of [spiel.regeln, ...(spiel.varianten ?? []).map((v) => v.regeln)]) {
    if (regeln && !istBrettspiel(regeln) && !istWuerfelspiel(regeln)) maengel.push(`spiele: ${spiel.name}: Die Regeln „${regeln}“ kennt das Gerät nicht.`);
  }
  if (!spiel.schritte?.length) maengel.push(`spiele: ${spiel.name} braucht mindestens einen Schritt.`);
  else pruefe("Schritte", () => bilderfolge(spiel.schritte, brettZu(spiel)));
  for (const a of spiel.aufgaben ?? []) pruefe(a.name, () => loesungsbilder(a));
  return maengel;
}
