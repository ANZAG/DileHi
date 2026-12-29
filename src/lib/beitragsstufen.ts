/** Was `remove_contribution_category` zurückgibt. */
export interface Ergebnis {
  ok: boolean;
  reason?: "members" | "last" | "unknown";
  action?: "deleted" | "retired" | "scheduled";
  members?: number;
  former_members?: number;
  removed_from?: number;
  deletable_from?: number;
  last_data_year?: number;
}

/**
 * Wie der Verein Beiträge erhebt.
 *
 *   fest    Ein Satz je Jahr und Mitgliedsart.
 *   umlage  Kein Satz im Voraus – anteilige Beteiligung an den Unkosten.
 *   keiner  Es wird nichts erhoben.
 *
 * Der Aufnahmeantrag richtet sich danach: Beim festen Beitrag stehen Beträge
 * und der Zahlungsrhythmus im Formular, bei der Umlage nur die Verpflichtung,
 * ohne Beitrag gar nichts davon.
 */
export type Beitragsmodell = "fest" | "umlage" | "keiner";


export interface Mitgliedsart {
  key: string;
  label: string;
  description: string | null;
  /** Jahresbetrag – null bei Umlage und ohne Beitrag. */
  amount: number | null;
}


export interface Beitragseinstellungen {
  modell: Beitragsmodell;
  arten: Mitgliedsart[];
}


/** Der Schlüssel der Textvorlage, die zum Modell gehört. */
export function beitragsTextSchluessel(modell: Beitragsmodell): string {
  return modell === "umlage" ? "beitrag_umlage"
    : modell === "keiner" ? "beitrag_keiner"
    : "beitrag_fest";
}

/** Eine Mitgliedsart mit eigenem Beitrag: „Aktives Mitglied“, „Student“, „Rentner“. */
export interface Beitragsstufe {
  key: string;
  label: string;
  description: string | null;
  sort_order: number;
  is_active: boolean;
  /** Erstes Jahr ohne diese Stufe. null = wird angeboten. */
  removed_from: number | null;
}


export interface BeitragsstufeStatus extends Beitragsstufe {
  offered: boolean;
  /** Aktive Mitglieder in dieser Stufe. */
  members: number;
  /** Ausgetretene, deren Profil noch auf die Stufe zeigt. */
  former_members: number;
  /** Letztes Jahr, für das ein Beitragssatz hinterlegt ist. */
  last_data_year: number | null;
  /** Ab diesem Jahr ist die Aufbewahrungsfrist abgelaufen. */
  deletable_from: number | null;
}


/**
 * Welche Stufen bei der Ansicht eines Jahres gezeigt werden.
 *
 * Gezeigt wird eine Stufe, wenn sie in diesem Jahr gilt oder es für das Jahr
 * einen Satz gibt – an dem hängen die Zahlungen von damals, auch wenn die Stufe
 * inzwischen ausgelaufen ist.
 */
export function stufenFuerJahr<T extends { key: string; is_active: boolean; removed_from: number | null }>(
  stufen: T[],
  jahr: number,
  hatSatz: (key: string) => boolean
): T[] {
  return stufen.filter((s) =>
    s.is_active && (s.removed_from == null || jahr < s.removed_from)
      ? true
      : hatSatz(s.key)
  );
}
