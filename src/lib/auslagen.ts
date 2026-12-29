import type { Tables } from "@/integrations/supabase/types";
import { sichererName } from "@/lib/dateiname";
import { aufCent } from "@/lib/geld";

/**
 * Auslagen und Pauschalen.
 *
 * Die Werte in der Datenbank sind englisch, die Beschriftungen stehen hier.
 */

export type Kategorie = "travel" | "material" | "food" | "other";
export type AuslagenStatus = "submitted" | "approved" | "rejected" | "paid";
export type PauschalArt = "volunteer" | "trainer";

export interface Auslage {
  id: string;
  /** `null`, wenn das Mitglied gelöscht ist: Der Nachweis bleibt, die Person nicht. */
  user_id: string | null;
  title: string;
  category: Kategorie;
  amount: number;
  spent_on: string;
  event_id: string | null;
  note: string | null;
  receipt_path: string | null;
  status: AuslagenStatus;
  decision_note: string | null;
  decided_by: string | null;
  decided_at: string | null;
  paid_at: string | null;
  created_at: string;
}

/** Eine Zeile aus `expense_claims`: Kategorie und Status sind dort Text mit festem Wertevorrat. */
export const alsAuslage = (z: Tables<"expense_claims">): Auslage => ({
  ...z,
  category: z.category as Kategorie,
  status: z.status as AuslagenStatus,
});

export interface Pauschalzahlung {
  id: string;
  user_id: string;
  kind: PauschalArt;
  amount: number;
  paid_on: string;
  note: string | null;
}

export const KATEGORIE: Record<Kategorie, string> = {
  travel: "Fahrtkosten",
  material: "Material",
  food: "Verpflegung",
  other: "Sonstiges",
};

export const STATUS: Record<AuslagenStatus, { label: string; farbe: string }> = {
  submitted: { label: "Eingereicht", farbe: "bg-muted text-muted-foreground" },
  approved: { label: "Genehmigt", farbe: "bg-zustand-warnung-flaeche text-zustand-warnung" },
  rejected: { label: "Abgelehnt", farbe: "bg-zustand-fehler-flaeche text-zustand-fehler" },
  paid: { label: "Erstattet", farbe: "bg-zustand-gut-flaeche text-zustand-gut" },
};

export const PAUSCHALE: Record<PauschalArt, { label: string; paragraf: string }> = {
  volunteer: { label: "Ehrenamtspauschale", paragraf: "§ 3 Nr. 26a EStG" },
  trainer: { label: "Übungsleiterfreibetrag", paragraf: "§ 3 Nr. 26 EStG" },
};

/** Vorgaben, falls die Einstellungen nicht lesbar sind. Stand 2026. */
export const FREIBETRAG_VORGABE: Record<PauschalArt, number> = { volunteer: 960, trainer: 3300 };

/**
 * Wie viel von einem Freibetrag ein Mitglied in einem Jahr schon bekommen hat.
 *
 * Der Freibetrag gilt je Person und Jahr – über alle Zahlungen dieser Art
 * hinweg. Was darüber liegt, ist zu versteuern.
 */
export function pauschaleStand(
  zahlungen: Pick<Pauschalzahlung, "user_id" | "kind" | "amount" | "paid_on">[],
  userId: string,
  jahr: number,
  art: PauschalArt,
  freibetrag: number
): { summe: number; rest: number; ueberschritten: boolean } {
  const summe = zahlungen
    .filter((z) => z.user_id === userId && z.kind === art && z.paid_on.startsWith(String(jahr)))
    .reduce((s, z) => s + Number(z.amount), 0);
  const gerundet = aufCent(summe);
  return {
    summe: gerundet,
    rest: Math.max(0, aufCent(freibetrag - gerundet)),
    ueberschritten: gerundet > freibetrag,
  };
}

/** Pfad im Bucket „receipts“: immer im Ordner des Mitglieds – so verlangen es die Speicherregeln. */
export function belegPfad(userId: string, dateiname: string, jetzt = Date.now()): string {
  return `${userId}/${jetzt}_${sichererName(dateiname, "beleg")}`;
}
