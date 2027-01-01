/** Etwas, das ins Lager mitmuss. */
export interface Packstueck {
  id: string;
  was: string;
  anzahl?: number;
  gruppe: string;
  /** Kennung des Mitglieds, das es mitbringt oder einpackt. */
  wer?: string;
  eingepackt?: boolean;
  /** Nach dem Lager wieder an seinem Platz. */
  zurueck?: boolean;
  /** Wird aufgebraucht und muss deshalb nicht zurück. */
  verbrauch?: boolean;
}

export const OHNE_GRUPPE = "Außerdem";

type Vorlage = [gruppe: string, sachen: [was: string, anzahl?: number][], verbrauch?: boolean];

/** Die Inventarliste des Versorgungszelts und die Gruppenausrüstung aus früheren Planungen des Vereins. */
const VORLAGE: Vorlage[] = [
  ["Küche", [["Wasserkanister", 2], ["Topf mit Deckel", 1], ["Pfanne", 1], ["Schneidbrett", 1], ["Messer", 1], ["Kochlöffel", 1], ["Mörser", 1], ["Spülbecken", 1], ["Abtrockentücher", 10], ["Tonkrug", 1], ["Brotkorb", 1], ["Gewürze"]]],
  ["Feuer und Licht", [["Feuerlöscher", 2], ["Schürhaken", 1], ["Laternen", 5], ["Taschenlampe", 1]]],
  ["Lager", [["Hammer", 2], ["Tische und Bänke"], ["Absperrung"], ["Teppiche"], ["Malerplane", 1], ["Wäscheklammern"], ["Visitenkarten"], ["Block und Stift", 1]]],
  ["Wird aufgebraucht", [["Grillanzünder"], ["Feuerzeuge", 3], ["Kerzen"], ["Müllsäcke"], ["Klopapier"], ["Spülmittel", 1], ["Spülschwämme", 3], ["Panzertape", 1]], true],
];

export const vorlage = (): Packstueck[] => VORLAGE.flatMap(([gruppe, sachen, verbrauch]) =>
  sachen.map(([was, anzahl]) => ({ id: crypto.randomUUID(), was, anzahl, gruppe, verbrauch })));

/** Übernimmt eine frühere Liste ohne Haken und ohne Namen. */
export const vonVorn = (liste: Packstueck[]): Packstueck[] =>
  liste.map(({ was, anzahl, gruppe, verbrauch }) => ({ id: crypto.randomUUID(), was, anzahl, gruppe, verbrauch }));

/** Liest „2 Wasserkanister“ als Anzahl und Sache. */
export function lesePackstueck(text: string): Packstueck | null {
  const [, anzahl, was] = text.trim().match(/^(?:(\d+)\s*x?\s+)?(.+)$/) ?? [];
  return was ? { id: crypto.randomUUID(), was, anzahl: anzahl ? Number(anzahl) : undefined, gruppe: OHNE_GRUPPE } : null;
}

/** Was auf dem Rückweg wieder da sein muss. */
export const kommtZurueck = (liste: Packstueck[]) => liste.filter((p) => p.eingepackt && !p.verbrauch);

/** Wo die Liste steht: vor dem Lager zählt das Einpacken, danach die Rückgabe. */
export function packstand(liste: Packstueck[], vorbei: boolean) {
  if (liste.length === 0) return { stand: "Noch leer", anteil: 0, offen: "offen" };
  const alle = vorbei ? kommtZurueck(liste) : liste;
  const da = alle.filter((p) => (vorbei ? p.zurueck : p.eingepackt)).length;
  return { stand: `${da} von ${alle.length} ${vorbei ? "wieder da" : "eingepackt"}`, anteil: alle.length ? da / alle.length : 1, offen: da < alle.length ? `${alle.length - da} offen` : undefined };
}
