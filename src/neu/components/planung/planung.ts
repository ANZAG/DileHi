import { isBefore, parseISO, startOfDay, subDays } from "date-fns";
import { alsIso } from "@/lib/datum";
import type { FormSettings } from "@/components/event-forms/formSettings";
import type { HelperTaskResult } from "@/neu/components/evaluation/EvalHelperTasks";
import type { Person } from "@/neu/components/anmeldung/auswertung";
import type { Essensgeld } from "@/neu/components/kueche/essensgeld";
import type { Einkaufsstand, Mahlzeit } from "@/neu/components/kueche/kueche";
import type { Packstueck } from "./packliste";

/** Eine Aufgabe zu einem Punkt der Planung. */
export interface Aufgabe {
  id: string;
  /** Kennung des Punkts, zu dem sie gehört. */
  bereich: string;
  text: string;
  /** Kennung eines Mitglieds. */
  wer?: string;
  /** yyyy-MM-dd */
  bis?: string;
  fertig?: boolean;
}

export type Gruppe = "anfang" | "fein" | "danach";

/** Ein selbst dazugenommener Punkt, etwa „Genehmigungen“. */
export interface EigenerPunkt { id: string; name: string; gruppe: Gruppe }

export interface Programmpunkt { point: string; person: string; zeit?: string }

/** Alles, was zur Planung einer Veranstaltung eingetragen ist. */
export interface Planung {
  /** Grob geschätzt, bevor die ersten Anmeldungen da sind. */
  plan_erwartet?: { leute?: number; zelte?: number };
  /** Hänger, die das Material braucht, und die der Verein selbst stellt. */
  plan_haenger?: { gebraucht?: number; verein?: number };
  /** Punkt → Kennung des zuständigen Mitglieds. */
  plan_wer?: Record<string, string>;
  plan_aufgaben?: Aufgabe[];
  plan_punkte?: EigenerPunkt[];
  plan_mahlzeiten?: Mahlzeit[];
  plan_einkauf?: Einkaufsstand;
  plan_essensgeld?: Essensgeld;
  plan_packliste?: Packstueck[];
  /** Plätze im Stellplan, die für noch nicht angemeldete Zelte frei bleiben. */
  plan_freie_plaetze?: number;
}

/** Die Planung zusammen mit dem, was in den Einstellungen des Formulars steht: Leitung, Programm, Fristen der Anmeldung. */
export type Einstellungen = Omit<FormSettings, "program_items"> & Planung & { program_items?: Programmpunkt[] };

/**
 * Welche Helferaufgabe aus dem Formular zu welchem Punkt gehört. Der Verein
 * benennt die Aufgaben selbst, deshalb entscheidet das Wort darin; was zu
 * nichts passt, sammelt „Weitere Dienste“.
 */
export function bereichDerAufgabe(label: string): "packen" | "aufbau" | "kueche" | "dienste" {
  if (/laden|räumen|pack/i.test(label)) return "packen";
  if (/aufbau|abbau|auf- und/i.test(label)) return "aufbau";
  if (/koch|küche|einkauf|spül|abwasch/i.test(label)) return "kueche";
  return "dienste";
}

export interface Besetzung { noetig: number; da: number; fehlen: number }

export function besetzung(aufgaben: HelperTaskResult[]): Besetzung {
  const mitZahl = aufgaben.filter((a) => a.min);
  const noetig = mitZahl.reduce((s, a) => s + a.min!, 0);
  const da = mitZahl.reduce((s, a) => s + Math.min(a.count, a.min!), 0);
  return { noetig, da, fehlen: noetig - da };
}

export interface Materialfahrt { haenger: number; zugfahrzeuge: Person[]; fahren: number; gebraucht: number; fehlen: number }

/**
 * Reichen Hänger und Zugfahrzeuge? Ein Hänger ohne Auto mit Kupplung bleibt
 * stehen, also zählt das Knappere. Und das Auto muss am ersten Tag kommen, sonst
 * ist das Material nicht zum Aufbau da.
 */
export function materialfahrt(personen: Person[], { gebraucht = 0, verein = 0 }: { gebraucht?: number; verein?: number } = {}): Materialfahrt {
  const ersterTag = personen.map((p) => p.tage[0]).filter(Boolean).sort()[0];
  const haenger = verein + personen.filter((p) => p.anhaenger).length;
  const zugfahrzeuge = personen.filter((p) => p.kupplung);
  const fahren = Math.min(haenger, zugfahrzeuge.filter((p) => p.tage[0] === ersterTag).length);
  return { haenger, zugfahrzeuge, fahren, gebraucht, fehlen: Math.max(0, gebraucht - fahren) };
}

/** Offene Aufgaben mit Termin, die nächste zuerst. */
export const naechsteAufgaben = (aufgaben: Aufgabe[]) =>
  aufgaben.filter((a) => !a.fertig && a.bis).sort((a, b) => a.bis!.localeCompare(b.bis!));

/** Eine übliche Aufgabe, bei Bedarf mit den Tagen vor Beginn, an denen sie fertig sein soll. */
export type Vorgabe = string | [text: string, tageVorher: number];

/** Ein Vorschlag aus dem Fenster „Punkt hinzufügen“, mit den üblichen ersten Aufgaben. */
export interface Vorschlag {
  name: string;
  hinweis: string;
  gruppe: Gruppe;
  aufgaben: Vorgabe[];
  /** Kennung eines Punkts, der in jeder Planung steht und sich nicht entfernen lässt. */
  fest?: string;
}

export const VORSCHLAEGE: Vorschlag[] = [
  { fest: "fest-platz", name: "Platz und Veranstalter", hinweis: "Zufahrt, Wasser, Strom, Holz, Toiletten", gruppe: "anfang", aufgaben: ["Ansprechpartner vor Ort eintragen", "Zufahrt und Parken klären", "Wasser, Strom und Toiletten klären", "Feuerholz und Stroh klären"] },
  { name: "Erlaubnisse", hinweis: "Offenes Feuer, Waffen, Pulver, Versicherung", gruppe: "anfang", aufgaben: ["Offenes Feuer mit dem Veranstalter klären", "Erlaubnisse für Waffen und Pulver prüfen", "Versicherung prüfen"] },
  { name: "Geld", hinweis: "Zusage des Veranstalters, Auslagen, Grenze", gruppe: "anfang", aufgaben: ["Zusage des Veranstalters schriftlich holen", "Rahmen für Einkauf und Sprit festlegen"] },
  { name: "Werbung", hinweis: "Termin, Plakat, Presse", gruppe: "anfang", aufgaben: ["Termin auf der Website zeigen", "Plakat oder Bild für den Veranstalter schicken"] },
  { name: "Sicherheit", hinweis: "Ersthelfer, Löscher, Wetter", gruppe: "fein", aufgaben: ["Ersthelfer benennen", "Feuerlöscher und Verbandkasten einpacken", "Festlegen, was bei Sturm gilt"] },
  { name: "Nachtwache", hinweis: "Wer nachts auf Feuer und Lager achtet", gruppe: "fein", aufgaben: ["Wachen für jede Nacht einteilen"] },
  { fest: "fest-infos", name: "Letzte Infos an alle", hinweis: "Adresse, Ankunft, Telefonnummer vor Ort", gruppe: "fein", aufgaben: [["Adresse, Ankunft und Telefonnummer an alle schicken", 7]] },
  { fest: "fest-trocknen", name: "Zelte trocknen", hinweis: "Nasses Material, Schäden, Rückgabe", gruppe: "danach", aufgaben: ["Nasse Zelte zum Trocknen aufhängen", "Schäden aufschreiben", "Geliehenes zurückgeben"] },
  { name: "Abrechnung", hinweis: "Belege und Auslagen", gruppe: "danach", aufgaben: ["Belege einsammeln", "Auslagen erstatten"] },
  { name: "Rückblick", hinweis: "Bilder und was nächstes Mal anders wird", gruppe: "danach", aufgaben: ["Bilder für die Galerie einsammeln", "Aufschreiben, was beim nächsten Mal anders wird"] },
];

/** Fristen, die sich beim Verein bewährt haben: Punkt → Aufgabe und Tage vor Beginn. */
const FRISTEN: Record<string, Vorgabe> = {
  formular: ["Dem Veranstalter sagen, wie viele Leute und Zelte kommen", 90],
  programm: ["Programm des Veranstalters mit unserem abgleichen", 30],
  kueche: ["Essensplan und Einkaufsliste stehen", 21],
  fahrzeuge: ["Treffpunkt, Abfahrt und Spritgeld abmachen", 14],
  packen: ["Packliste durchgehen", 7],
};

/** Macht aus einer üblichen Aufgabe eine echte. Läge der Termin vor dem Tag `ab`, bleibt er weg. */
export function ausVorgabe(vorgabe: Vorgabe, bereich: string, id: string, beginn?: string, ab = new Date()): Aufgabe {
  const [text, tageVorher] = typeof vorgabe === "string" ? [vorgabe] : vorgabe;
  const bis = beginn && tageVorher !== undefined ? subDays(parseISO(beginn), tageVorher) : undefined;
  return { id, bereich, text, bis: bis && !isBefore(bis, startOfDay(ab)) ? alsIso(bis) : undefined };
}

/** Die Punkte, die in jeder Planung stehen. */
export const FESTE_PUNKTE: EigenerPunkt[] = VORSCHLAEGE.filter((v) => v.fest).map((v) => ({ id: v.fest!, name: v.name, gruppe: v.gruppe }));

/** Gehört eine Kennung zu einer üblichen Aufgabe? Solche stehen erst in der Datenbank, wenn jemand etwas daran ändert. */
export const istUeblich = (id: string) => /^(frist|fest)-/.test(id);

/**
 * Die Aufgaben, die jede Veranstaltung hat: die üblichen Fristen und die ersten
 * Schritte der festen Punkte.
 *
 * @param angelegt Seit wann geplant wird. Eine Frist, die da schon vorbei war, hat keinen Termin.
 * @param vorbei   Nach der Veranstaltung braucht niemand mehr die Fristen davor.
 */
export function ueblicheAufgaben({ beginn, angelegt, vorbei }: { beginn?: string; angelegt?: string; vorbei?: boolean }): Aufgabe[] {
  const ab = angelegt ? parseISO(angelegt) : undefined;
  return [
    ...(vorbei ? [] : Object.entries(FRISTEN)).map(([bereich, v]) => ausVorgabe(v, bereich, `frist-${bereich}`, beginn, ab)),
    ...VORSCHLAEGE.filter((v) => v.fest).flatMap((v) => v.aufgaben.map((a, i) => ausVorgabe(a, v.fest!, `${v.fest}-${i}`, vorbei ? undefined : beginn, ab))),
  ];
}
