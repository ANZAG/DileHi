/**
 * Verein, eingetragener Verein, Interessengemeinschaft.
 *
 * Die Formen unterscheiden sich darin, was es bei ihnen überhaupt gibt: Eine IG
 * hat oft keinen Aufnahmeantrag, keine Beiträge und keinen Vorstand im
 * Rechtssinn. Hier steht das an einer Stelle, damit Einrichtung, Module und
 * Wortwahl dieselbe Antwort geben. Es ist eine Vorauswahl; abgeschaltet wird
 * nichts hart.
 */

export type OrgForm = "club" | "registered_club" | "interest_group";

export const ORG_FORMEN: OrgForm[] = ["registered_club", "club", "interest_group"];

export interface FormBeschreibung {
  key: OrgForm;
  /** Wie es im Einrichtungsprozess zur Auswahl steht. */
  label: string;
  /** Ein Satz, an dem man sich wiedererkennt. */
  text: string;
  /** Module, die für diese Form angeschaltet werden. */
  module: string[];
  /** Module, die abgeschaltet bleiben — sie gehen an der Form vorbei. */
  ohne: string[];
  /** Braucht die Form Registergericht und -nummer? */
  register: boolean;
  /** Gibt es einen Vorstand im Rechtssinn? */
  vorstand: boolean;
  /**
   * Ob nach der Gemeinnützigkeit gefragt wird.
   *
   * Die Anerkennung setzt eine Körperschaft mit Satzung voraus (§§ 51 ff. AO),
   * der Normalfall beim eingetragenen Verein. Ist der Haken schon gesetzt,
   * bleibt er samt Feldern: Eine aktive Einstellung zu verstecken, wäre
   * schlimmer als eine überflüssige Frage.
   */
  gemeinnuetzig: boolean;
  /** Wie die Leitung heisst — im Impressum, im Antrag, in der Verwaltung. */
  leitung: string;
  /** Wie die Leute heissen, die dabei sind. */
  mitglieder: string;
  /**
   * Die Wörter, mit denen die Oberfläche über die Organisation spricht. Alle
   * Beschriftungen, in denen „Verein" steckt, kommen von hier.
   */
  woerter: Grundwoerter;
}

export interface Grundwoerter {
  /** Die Organisation selbst: „der Verein", „die Interessengemeinschaft". */
  organisation: string;
  /** Mit Artikel, für Sätze: „des Vereins", „der Interessengemeinschaft". */
  organisationGenitiv: string;
  /**
   * Mit bestimmtem Artikel, für Überschriften: „Der Verein", „Die
   * Interessengemeinschaft". Der Artikel gehört dazu, weil er sich mit der Form ändert.
   */
  organisationBestimmt: string;
  /** Überschrift der Dokumentenseite. */
  dokumente: string;
  /** Die Gruppe, die führt — Überschrift in der Rollenverwaltung. */
  leitungsgruppe: string;
  /** Das Regelwerk, auf das sich alle geeinigt haben. */
  satzung: string;
  /** Wer neu dazukommt. */
  beitritt: string;
  /**
   * Das Dabeisein selbst — Überschrift im Profil. Eine Interessengemeinschaft
   * kennt keine Mitgliedschaft mit Antrag und Austritt, dort macht man mit.
   */
  mitgliedschaft: string;
  /**
   * Die Beschriftung des Feldes „Art der Mitgliedschaft" – ein eigenes Wort,
   * denn aus `mitgliedschaft` zusammengesetzt ergäbe „Art der Dabei sein".
   */
  mitgliedsart: string;
}

/**
 * Die Wörter für die Oberfläche: die der Form plus `leitung` und `mitglieder`,
 * die nur in `FormBeschreibung` gepflegt und hier dazugelegt werden.
 */
export interface Words extends Grundwoerter {
  /** Wie die Leitung heisst: „Vorstand", „Ansprechpartner". */
  leitung: string;
  /** Wie die Leute heissen, die dabei sind: „Mitglieder", „Mitmachende". */
  mitglieder: string;
}

/** Die Module, die jede Form bekommt. */
const IMMER = [
  "events",
  "forum",
  "announcements",
  "documents",
  "gallery",
  "contact",
  "member_map",
];

/** Was ein Verein mit Mitgliedschaft dazu braucht. */
const VEREINSSACHEN = ["applications", "contributions", "elections", "event_forms"];

export const FORMEN: Record<OrgForm, FormBeschreibung> = {
  registered_club: {
    key: "registered_club",
    label: "Eingetragener Verein (e. V.)",
    text: "Im Vereinsregister eingetragen, mit Satzung, gewähltem Vorstand und Mitgliederversammlung.",
    module: [...IMMER, ...VEREINSSACHEN, "resolutions", "club_deadlines", "consents"],
    ohne: [],
    register: true,
    vorstand: true,
    gemeinnuetzig: true,
    leitung: "Vorstand",
    mitglieder: "Mitglieder",
    woerter: {
      organisation: "Verein",
      organisationGenitiv: "des Vereins",
      organisationBestimmt: "Der Verein",
      dokumente: "Vereinsdokumente",
      leitungsgruppe: "Vereinsleitung",
      satzung: "Satzung",
      beitritt: "Mitglied werden",
      mitgliedschaft: "Mitgliedschaft",
      mitgliedsart: "Art der Mitgliedschaft",
    },
  },
  club: {
    key: "club",
    label: "Verein ohne Eintrag",
    text: "Wie ein Verein organisiert — Satzung, Vorstand, Beiträge —, aber nicht im Register.",
    module: [...IMMER, ...VEREINSSACHEN, "consents"],
    // Ohne Eintragung betreffen ihn die Fristen des Registers nicht.
    ohne: ["club_deadlines"],
    register: false,
    vorstand: true,
    gemeinnuetzig: false,
    leitung: "Vorstand",
    mitglieder: "Mitglieder",
    woerter: {
      organisation: "Verein",
      organisationGenitiv: "des Vereins",
      organisationBestimmt: "Der Verein",
      dokumente: "Vereinsdokumente",
      leitungsgruppe: "Vereinsleitung",
      satzung: "Satzung",
      beitritt: "Mitglied werden",
      mitgliedschaft: "Mitgliedschaft",
      mitgliedsart: "Art der Mitgliedschaft",
    },
  },
  interest_group: {
    key: "interest_group",
    label: "Interessengemeinschaft",
    text: "Lose Gruppe ohne Satzung: Wer mitmacht, macht mit. Kein Aufnahmeantrag, keine Beiträge, kein Vorstand im Rechtssinn.",
    module: [...IMMER, "personas", "sources"],
    ohne: [
      "applications",
      "contributions",
      "elections",
      "resolutions",
      "club_deadlines",
      "donation_receipts",
      "expense_claims",
      "nonprofit",
    ],
    register: false,
    vorstand: false,
    gemeinnuetzig: false,
    leitung: "Ansprechpartner",
    mitglieder: "Mitmachende",
    woerter: {
      organisation: "Interessengemeinschaft",
      organisationGenitiv: "der Interessengemeinschaft",
      organisationBestimmt: "Die Interessengemeinschaft",
      dokumente: "Dokumente",
      leitungsgruppe: "Leitung",
      // Eine IG hat keine Satzung, aber meistens Absprachen, auf die sich
      // alle geeinigt haben.
      satzung: "Absprachen",
      beitritt: "Mitmachen",
      mitgliedschaft: "Dabei sein",
      mitgliedsart: "Wie du dabei bist",
    },
  },
};

/** Die Wörter der Oberfläche für eine Organisationsform. */
export function woerter(wert: string | null | undefined): Words {
  const f = form(wert);
  return { ...f.woerter, leitung: f.leitung, mitglieder: f.mitglieder };
}

/**
 * Setzt die Wörter der Organisation in einen gespeicherten Text ein, etwa
 * „{satzung}" → „Satzung" oder „Absprachen".
 *
 * Ein unbekannter Platzhalter bleibt stehen, damit er auffällt.
 */
export function einsetzen(text: string, w: Words): string {
  return (text ?? "").replace(/\{(\w+)\}/g, (ganz, name) => {
    const wert = (w as unknown as Record<string, string>)[name];
    return typeof wert === "string" ? wert : ganz;
  });
}

/** Die Form einer Installation, mit Rückfall auf den Verein ohne Eintrag. */
export function form(wert: string | null | undefined): FormBeschreibung {
  const key = (wert ?? "") as OrgForm;
  return FORMEN[key] ?? FORMEN.club;
}

/**
 * Was die Einrichtung an den Modulen ändern würde – als Entscheidung, nicht
 * ausgeführt, damit der Einrichtungsprozess sie vorher zeigen kann.
 */
export function modulVorauswahl(
  wert: string | null | undefined,
  vorhandene: string[]
): { an: string[]; aus: string[] } {
  const f = form(wert);
  const an = f.module.filter((m) => vorhandene.includes(m));
  const aus = f.ohne.filter((m) => vorhandene.includes(m));
  return { an, aus };
}

/** Die Felder der Vereinsdaten, die diese Form wirklich braucht. */
export function pflichtfelder(wert: string | null | undefined): string[] {
  const f = form(wert);
  const felder = ["org_name", "org_street", "org_zip", "org_city", "org_email"];
  if (f.vorstand) felder.push("board_members");
  if (f.register) felder.push("register_court", "register_number");
  return felder;
}
