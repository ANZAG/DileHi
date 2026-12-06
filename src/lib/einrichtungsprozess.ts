/**
 * Der geführte Durchlauf nach dem ersten Zugang: was in welcher Reihenfolge
 * gefragt wird, eine Frage nach der anderen.
 *
 * Die Reihenfolge folgt den Abhängigkeiten:
 *
 *   1. Die Form entscheidet, was es überhaupt gibt (Aufnahmeantrag? Beiträge?)
 *      und wie die Oberfläche redet. Sie muss zuerst feststehen.
 *   2. Die Vereinsdaten stecken danach in Impressum, Mails und Anträgen.
 *   3. Das Erscheinungsbild: Farben und Logo machen die Seite zur eigenen.
 *   4. Die Module — vorausgewählt aus Schritt 1, jedes einzeln änderbar.
 *   5. Die Rollen, deren Rechte sich nach den Modulen richten.
 *   6. Der Mailversand, der für Einladungen gebraucht wird.
 *   7. Die ersten Leute einladen.
 *
 * Hier stehen nur die Entscheidungen, nicht die Oberfläche, damit sich der
 * Durchlauf ohne Browser prüfen lässt.
 */

import { form, type OrgForm } from "@/lib/organisationsform";
import type { Findings } from "@/lib/einrichtung";

export interface Durchlaufschritt {
  id: string;
  /** Die Überschrift, als Frage oder Aufforderung. */
  titel: string;
  /** Warum dieser Schritt kommt – ein Satz, keine Anleitung. */
  warum: string;
  /**
   * Der Verwaltungsbereich, den der Durchlauf eingebettet zeigt – damit das
   * Eingestellte später an derselben Stelle wieder auffindbar ist.
   */
  bereich?: string;
  /** Ohne diesen Schritt läuft die Installation nicht. */
  pflicht: boolean;
}

export const SCHRITTE: Durchlaufschritt[] = [
  {
    id: "form",
    titel: "Was seid ihr?",
    warum: "Danach richtet sich, was es bei euch gibt und wie DING darüber spricht.",
    pflicht: true,
  },
  {
    id: "verein",
    titel: "Eure Daten",
    warum: "Aus ihnen bauen sich Impressum, Mails und Anträge – einmal eintragen, überall richtig.",
    bereich: "erscheinungsbild",
    pflicht: true,
  },
  {
    id: "aussehen",
    titel: "Wie es aussehen soll",
    warum: "Farben, Logo und Schriften machen aus fremder Software eure Seite.",
    bereich: "erscheinungsbild",
    pflicht: false,
  },
  {
    id: "module",
    titel: "Was ihr braucht",
    warum: "Passend zu eurer Form vorausgewählt. Was ihr nicht braucht, schaltet ihr ab – auch später noch.",
    bereich: "module",
    pflicht: true,
  },
  {
    id: "rollen",
    titel: "Wer was darf",
    warum: "Die Ämter bei euch, und welche Rechte daran hängen.",
    bereich: "rollen",
    pflicht: false,
  },
  {
    id: "mail",
    titel: "Wie Post rausgeht",
    warum: "Ohne Mailversand gibt es Einladungen nur als Link zum Weitergeben.",
    bereich: "erscheinungsbild",
    pflicht: false,
  },
  {
    id: "leute",
    titel: "Die Ersten einladen",
    warum: "Sobald die ersten Mitglieder drin sind, könnt ihr loslegen. Weitere ladet ihr jederzeit unter „Mitglieder“ ein.",
    bereich: "members",
    pflicht: false,
  },
];

/** Der Stand des Durchlaufs, wie ihn `setup_status()` liefert. */
export interface Durchlaufstand {
  schritt?: number;
  fertig_am?: string | null;
}

/**
 * Ob ein Schritt inhaltlich erledigt ist – unabhängig davon, ob er durchgeklickt
 * oder übersprungen wurde.
 */
export function isDone(id: string, befund: Findings): boolean {
  const db = befund.datenbank ?? {};
  const verein = db.verein ?? {};
  const art = form(verein.org_form);

  switch (id) {
    case "form":
      // Wer die Vorgabe nur bestätigt, kommt über den Durchlaufstand weiter.
      return Boolean(verein.org_form);
    case "verein":
      return Boolean(
        verein.name &&
          verein.anschrift &&
          verein.email &&
          (!art.vorstand || verein.vorstand) &&
          (!art.register || verein.register)
      );
    case "aussehen":
      return Boolean(verein.logo || verein.farbe_gesetzt);
    case "module":
      return (db.module ?? 0) > 0;
    case "rollen":
      return (db.rollen_vergeben ?? 0) > 0;
    case "mail":
      return (befund.secrets?.mail ?? []).length === 0 && Boolean(verein.absender);
    case "leute":
      return (db.mitglieder ?? 0) > 1;
    default:
      return false;
  }
}

/**
 * Welcher Schritt jetzt dran ist: der erste, der weder erledigt noch abgehakt ist.
 *
 * Abgehakt zählt auch ein übersprungener Schritt, sonst käme er bei jedem
 * Öffnen wieder.
 */
export function nextStep(befund: Findings, stand: Durchlaufstand): number {
  const abgehakt = stand.schritt ?? 0;
  for (let i = 0; i < SCHRITTE.length; i++) {
    if (i < abgehakt) continue;
    if (isDone(SCHRITTE[i].id, befund)) continue;
    return i;
  }
  return SCHRITTE.length;
}

/** Ob sich der Durchlauf von selbst öffnet – nur, solange er nicht abgeschlossen ist. */
export function zeigen(stand: Durchlaufstand | null | undefined): boolean {
  return !stand?.fertig_am;
}

/** Was jemand ausdrücklich gesagt hat — oder eben noch nichts. */
export type Intent = "auf" | "zu" | null;

/**
 * Ob der Durchlauf gerade zu sehen ist.
 *
 * Getrennt von `zeigen()`: Ein ausdrücklicher Wunsch gilt auch nach dem
 * Abschluss, sonst käme niemand mehr hinein.
 */
export function setupRunVisible(
  wunsch: Intent,
  stand: Durchlaufstand | null | undefined
): boolean {
  if (wunsch === "auf") return true;
  if (wunsch === "zu") return false;
  return zeigen(stand);
}

/** Fortschritt für den Balken oben im Durchlauf. */
export function progress(befund: Findings, stand: Durchlaufstand): { fertig: number; gesamt: number } {
  const fertig = SCHRITTE.filter((s, i) => isDone(s.id, befund) || i < (stand.schritt ?? 0)).length;
  return { fertig, gesamt: SCHRITTE.length };
}

/** Die Formen, die im Durchlauf zur Auswahl stehen, nach Häufigkeit. */
export const FORM_REIHENFOLGE: OrgForm[] = ["registered_club", "club", "interest_group"];
