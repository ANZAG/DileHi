import type { Protokollblatt, Versammlung } from "@/daten/versammlungen";

export type Zeitpunkt = "vorher" | "termin" | "danach";

/** Den Zeitpunkt bestimmt der Vorstand, nicht die Uhr: Versammlungen beginnen später und dauern länger als geplant. */
export const zeitpunktVon = (v: Pick<Versammlung, "closed_at"> | undefined): Zeitpunkt =>
  !v ? "vorher" : v.closed_at ? "danach" : "termin";

/** Ob der Tag der Versammlung da ist. Auch später noch, falls niemand rechtzeitig eröffnet hat. */
export const istTag = (beginn: string, jetzt = Date.now()) => jetzt >= new Date(beginn).setHours(0, 0, 0, 0);

/** Ob ein Termin oder eine Ankündigung dem Titel nach eine Versammlung ist, auch abgekürzt als JHV oder MV. */
export const istVersammlung = (titel: string) => /versammlung|\b(JHV|MV)\b/i.test(titel);

/** Ob in der Versammlung nach ihrem Titel die Entlastungen anstehen. */
export const mitEntlastung = (titel: string) => /(mitglieder|haupt)versammlung|\b(JHV|MV)\b/i.test(titel);

/** Ob es die Jahreshauptversammlung ist. Für andere Mitgliederversammlungen gelten laut Satzung weder ihre Frist noch ihre Tagesordnung. */
export const istJhv = (titel: string) => /hauptversammlung|\bJHV\b/i.test(titel);

/** Titel für die nächste Jahreshauptversammlung: dieses Jahr, oder das folgende, wenn die diesjährige schon war. */
export function naechsterTitel(termine: { title: string; start_date: string }[], jetzt = new Date()) {
  const jahr = jetzt.getFullYear();
  const schonGewesen = termine.some((t) => mitEntlastung(t.title) && new Date(t.start_date).getFullYear() === jahr && new Date(t.start_date) < jetzt);
  return `Jahreshauptversammlung ${schonGewesen ? jahr + 1 : jahr}`;
}

/** Name des Abstimmungsthemas zu einem Termin; das Jahr unterscheidet die Versammlungen gleichen Namens. */
export const themaTitel = (termin: { title: string; start_date: string }) =>
  /\d{4}/.test(termin.title) ? termin.title : `${termin.title} ${new Date(termin.start_date).getFullYear()}`;

/** Die nummerierten Zeilen der Einladung sind die Tagesordnung. */
export const tagesordnung = (einladung?: string) => [...(einladung ?? "").matchAll(/^\s*\d+\.\s+(.+)$/gm)].map((m) => m[1].trim());

type Ergebniszeile = { candidate_name: string; vote_count: number };

/** Ein Ergebnis in Worten, bei Ja und Nein mit dem Ausgang. */
export function ergebnisInWorten(zeilen: Ergebniszeile[], personenwahl = false): string {
  if (zeilen.every((z) => !z.vote_count)) return "Niemand hat abgestimmt.";
  const zahlen = zeilen.map((z) => `${z.candidate_name} ${z.vote_count}`).join(", ");
  if (personenwahl) {
    // Einfache Mehrheit der abgegebenen Stimmen; Enthaltungen zählen nicht mit.
    const gueltig = zeilen.filter((z) => z.candidate_name !== "Enthaltung");
    const vorn = [...gueltig].sort((a, b) => b.vote_count - a.vote_count)[0];
    const mehrheit = vorn && vorn.vote_count * 2 > gueltig.reduce((n, z) => n + z.vote_count, 0);
    return `${!mehrheit ? "Niemand hat die Mehrheit." : vorn.candidate_name === "Nein" ? "Nicht gewählt." : `Gewählt ist ${vorn.candidate_name}.`} ${zahlen}`;
  }
  const von = (name: string) => zeilen.find((z) => z.candidate_name === name)?.vote_count;
  const ja = von("Ja"), nein = von("Nein");
  return `${ja === undefined || nein === undefined ? "" : ja > nein ? "Angenommen. " : "Abgelehnt. "}${zahlen}`;
}

interface Angaben {
  termin: { title: string; start_date: string; location: string | null };
  tagesordnung: string[];
  /** Was die Anwendung zur Eröffnung weiß: Einladung, Anwesenheit, Protokollant. */
  eroeffnung: string[];
  /** Geschlossene Abstimmungen in ihrer Reihenfolge. */
  wahlen: { titel: string; begruendung: string | null; ergebnis: string }[];
  /** Texte des Protokollanten nach Punkt. */
  texte: Record<string, string>;
}

const leer = (html?: string) => !html || !html.replace(/<[^>]*>/g, "").trim();

/** Setzt das Protokoll zusammen: Punkte aus der Tagesordnung, dazu Abstimmungen, die dort nicht stehen. */
export function protokollblatt({ termin, tagesordnung: ordnung, eroeffnung, wahlen, texte }: Angaben): Protokollblatt {
  const punkte = [...new Set([...ordnung, ...wahlen.map((w) => w.titel)])];
  // Ohne Einladung und Abstimmungen braucht das Protokoll trotzdem eine Stelle zum Schreiben.
  if (!punkte.length) punkte.push("Verlauf");
  return {
    titel: termin.title,
    beginn: termin.start_date,
    ort: termin.location,
    items: punkte.map((titel, i) => ({
      titel,
      bekannt: [
        ...(i === 0 ? eroeffnung : []),
        ...wahlen.filter((w) => w.titel === titel).flatMap((w) => [...(w.begruendung ? [`Begründung: ${w.begruendung}`] : []), w.ergebnis]),
      ],
      text: leer(texte[titel]) ? null : texte[titel],
    })),
  };
}
