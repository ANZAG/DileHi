import { aendereAbstimmung, legeAbstimmungAn, legeThemaAn, setzeAbstimmungsStatus, type Abstimmung } from "@/daten/wahlen";

export const JA_NEIN = ["Ja", "Nein", "Enthaltung"];
const KEINE_PERSON = ["Nein", "Enthaltung"];

/** Die vorgeschlagenen Personen, ohne die Antworten, die beim Öffnen von selbst dazukommen. */
export const vorgeschlagene = (w: Abstimmung) => w.candidates.map((k) => k.name).filter((n) => !KEINE_PERSON.includes(n));

export interface Eingabe {
  titel: string;
  beschreibung: string | null;
  kandidaten: string[];
  /** Die Namen dürfen erst in der Versammlung dazukommen. */
  personenwahl: boolean;
}

/** Wohin neue Abstimmungen gehören: in ein vorhandenes Thema oder in eines, das dabei entsteht. */
export interface Ziel {
  themaId?: string;
  themaTitel: string;
  /** Die Versammlung, zu der ein neues Thema gehört. */
  terminId?: string;
  userId: string;
}

/** Legt Abstimmungen als Entwurf an. Fehlt das Thema noch, entsteht es unter `themaTitel`. */
export async function bereiteVor(eingaben: Eingabe[], { themaId, themaTitel, terminId, userId }: Ziel): Promise<void> {
  const ziel = themaId ?? await legeThemaAn(themaTitel, userId, terminId);
  // Nacheinander, weil die Reihenfolge des Anlegens die Reihenfolge in der Versammlung ist.
  for (const e of eingaben) await legeAbstimmungAn({ ...e, themaId: ziel, userId });
}

export const setzeNamen = (w: Abstimmung, namen: string[]) =>
  aendereAbstimmung(w.id, { titel: w.title, beschreibung: w.description, kandidaten: namen });

/** Öffnet eine Abstimmung. Bei nur einer Person muss man auch dagegen stimmen können. */
export async function oeffne(w: Abstimmung): Promise<void> {
  if (w.is_person_vote) {
    const namen = vorgeschlagene(w);
    await setzeNamen(w, [...namen, ...(namen.length === 1 ? ["Nein"] : []), "Enthaltung"]);
  }
  await setzeAbstimmungsStatus(w.id, "active");
}

const entlastung = (wen: string): Eingabe => ({ titel: `Entlastung des ${wen}`, beschreibung: null, kandidaten: JA_NEIN, personenwahl: false });
const wahl = (amt: string): Eingabe => ({ titel: `Wahl des ${amt}`, beschreibung: null, kandidaten: [], personenwahl: true });

/** Gehört zu jeder Jahreshauptversammlung. */
export const ENTLASTUNGEN = [entlastung("Schatzmeisters"), entlastung("Vorstands")];

const VORSTANDSWAHL = [wahl("1. Officiatus"), wahl("2. Officiatus"), wahl("Schatzmeisters")];
const REVISORWAHL = [wahl("Revisors")];

/** Kommt dazu, wenn die Amtszeit des Vorstands endet; der Revisor wird laut Satzung im selben Zug gewählt. */
export const WAHLEN = [...VORSTANDSWAHL, ...REVISORWAHL];

/** Was in Mitgliederversammlungen wiederkehrt, mit den Ämtern aus der Satzung. */
export const VORLAGEN: { name: string; wahlen: Eingabe[] }[] = [
  { name: "Entlastungen", wahlen: ENTLASTUNGEN },
  { name: "Vorstandswahl", wahlen: VORSTANDSWAHL },
  { name: "Revisorwahl", wahlen: REVISORWAHL },
];
