import { ENTLASTUNGEN, WAHLEN } from "@/neu/components/abstimmung/personen";
import { nachMuster } from "@/lib/datumsmuster";
import { alsDatum, tageBis } from "@/lib/datum";
import { tagesordnung } from "@/neu/components/versammlung/stand";

/** Amtszeit des Vorstands nach § 5 Abs. 2 der Satzung, in Jahren. */
const AMTSZEIT = 2;
/** Einladungsfrist zur Jahreshauptversammlung nach § 6 Abs. 1b der Satzung, in Tagen. */
const EINLADUNGSFRIST = 28;
const APRIL = 3;

const VORSTANDSENTLASTUNG = ENTLASTUNGEN[1].titel;
const SCHLUSSPUNKTE = ["Verschiedenes, Anträge, Bekanntgaben", "Schlusswort des Vorsitzenden"];

// Die Wahlleitung wird vor der Entlastung bestimmt, weil sie ab dort die Versammlung führt (§ 6 Abs. 1b).
const VOR_DER_ENTLASTUNG = ["Wahl des Wahlleiters und der Wahlhelfer"];
const aemter = WAHLEN.map((w) => w.titel);
const NACH_DER_ENTLASTUNG = [...aemter.slice(0, -1), "Wahl der Beisitzer", ...aemter.slice(-1)];
const WAHLPUNKTE = [...VOR_DER_ENTLASTUNG, ...NACH_DER_ENTLASTUNG];

/** Die Punkte jeder Jahreshauptversammlung. Entlastungen heißen wie ihre Abstimmungen, damit das Protokoll beide zusammenführt. */
const TAGESORDNUNG = [
  "Begrüßung durch den Vorsitzenden",
  "Feststellung der ordnungsgemäßen Einladung",
  "Feststellung der Beschlussfähigkeit",
  "Wahl des Protokollanten",
  "Rechenschaftsbericht des 1. Officiatus",
  "Rechenschaftsbericht des 2. Officiatus",
  "Kassenbericht des Schatzmeisters",
  "Bericht des Revisors",
  "Aussprache zu den Berichten",
  ...ENTLASTUNGEN.map((e) => e.titel),
  "Ergebnisse der Vorstandsversammlung",
  ...SCHLUSSPUNKTE,
];

export interface Terminangaben {
  /** Tag als JJJJ-MM-TT; leer, solange er nicht gewählt ist. */
  tag: string;
  uhrzeit: string;
  ort: string;
}

function ortszeile(ort: string): string {
  if (/^https:\/\/(\w+\.)?discord\.(com|gg)\//.test(ort)) return `💬 In Discord – [Kanal beitreten](${ort})`;
  if (/^https?:\/\/\S+$/.test(ort)) return `💻 Online – [Beitreten](${ort})`;
  return `📍 ${ort || "Ort wird noch bekanntgegeben"}`;
}

const terminzeilen = ({ tag, uhrzeit, ort }: Terminangaben) =>
  `📅 Am **${tag ? nachMuster(tag, "dd.MM.yyyy") : "…"}** ab **${uhrzeit || "…"} Uhr**\n${ortszeile(ort.trim())}`;

/** Die fertige Einladung zur Jahreshauptversammlung, noch ohne Wahlen. */
export function jhvEinladung(termin: Terminangaben, absender: { name: string; amt?: string; verein: string }): string {
  return `Liebe Mitglieder,

unsere Jahreshauptversammlung steht an. Ihr seid alle herzlich eingeladen, und ich freue mich über jedes Mitglied, das dabei ist. Die Tagesordnung steht unten.

Liebe Grüße
${[absender.name && `**${absender.name}**`, absender.amt && `*${absender.amt}*`, `*${absender.verein}*`].filter(Boolean).join("\n")}

---

## Datum und Ort der Versammlung

${terminzeilen(termin)}

---

## Tagesordnung

${TAGESORDNUNG.map((punkt, i) => `${i + 1}. ${punkt}`).join("\n")}`;
}

/**
 * Zieht Datum, Uhrzeit und Ort im Text nach, wenn sie im Fenster geändert
 * werden. Wer die Zeilen selbst umgeschrieben hat, behält seine Fassung.
 */
export const mitNeuemTermin = (text: string, bisher: Terminangaben, neu: Terminangaben) =>
  text.replace(terminzeilen(bisher), () => terminzeilen(neu));

const PUNKT = /^\d+\.\s+(.+?)\s*$/;

/**
 * Nimmt die Wahlen in die Tagesordnung auf oder heraus und zählt neu durch.
 * Ein Text ohne nummerierte Zeilen bleibt, wie er ist.
 */
export function mitWahlen(text: string, wahlen: boolean): string {
  const zeilen = text.split("\n");
  const titel = (zeile: string) => zeile.match(PUNKT)?.[1];
  if (!zeilen.some(titel)) return text;

  const ohne = zeilen.filter((z) => !WAHLPUNKTE.includes(titel(z) ?? ""));
  if (wahlen) {
    const punkte = (namen: string[]) => namen.map((n) => `1. ${n}`);
    const entlastung = ohne.findIndex((z) => titel(z) === VORSTANDSENTLASTUNG);
    const schluss = ohne.findIndex((z) => SCHLUSSPUNKTE.includes(titel(z) ?? ""));
    if (entlastung >= 0) {
      ohne.splice(entlastung + 1, 0, ...punkte(NACH_DER_ENTLASTUNG));
      ohne.splice(entlastung, 0, ...punkte(VOR_DER_ENTLASTUNG));
    } else {
      const letzter = ohne.map((z) => !!titel(z)).lastIndexOf(true);
      ohne.splice(schluss >= 0 ? schluss : letzter + 1, 0, ...punkte(WAHLPUNKTE));
    }
  }
  let nummer = 0;
  return ohne.map((z) => titel(z) ? z.replace(/^\d+/, () => String(++nummer)) : z).join("\n");
}

/** In welchem Jahr der Vorstand laut den Einladungen zuletzt gewählt wurde. */
export function letztesWahljahr(einladungen: { title: string; content: string; created_at: string }[]): number | undefined {
  const jahre = einladungen
    .filter((e) => tagesordnung(e.content).some((p) => /wahl des (gesamten )?(vorstands|1\. officiatus)/i.test(p)))
    .map((e) => Number(e.title.match(/\b20\d\d\b/)?.[0] ?? new Date(e.created_at).getFullYear()));
  return jahre.length ? Math.max(...jahre) : undefined;
}

/** Ob die Amtszeit des Vorstands in diesem Jahr abläuft. */
export const wahlenFaellig = (jahr: number, zuletzt: number | undefined) => zuletzt !== undefined && jahr - zuletzt >= AMTSZEIT;

/** Was die Satzung zum gewählten Tag einer Jahreshauptversammlung sagt; leer, wenn alles passt. */
export function satzungshinweis(beginn: string, heute = new Date()): string {
  const fruehestens = new Date(heute.getFullYear(), heute.getMonth(), heute.getDate() + EINLADUNGSFRIST);
  return [
    tageBis(beginn, heute) < EINLADUNGSFRIST && `Die Satzung verlangt vier Wochen zwischen Einladung und Versammlung. Lädst du heute ein, geht es ab dem ${nachMuster(fruehestens, "d. MMMM")}.`,
    alsDatum(beginn).getMonth() !== APRIL && "Laut Satzung findet sie im April statt.",
  ].filter(Boolean).join(" ");
}
