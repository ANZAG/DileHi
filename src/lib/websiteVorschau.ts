import { merker } from "@/lib/merker";

const SCHLUESSEL = "website-vorschau";

/**
 * Ob dieses Gerät die neue Website zeigen soll, bevor sie für Besucher gilt.
 *
 * Nur ein Wunsch: Die Seiten dazu gibt die Datenbank allein an Personen
 * heraus, die eines der `RECHTE_VORSCHAU` haben. Steht beim Laden fest, damit nie Teile
 * beider Fassungen nebeneinander erscheinen.
 */
export const VORSCHAU_GEWUENSCHT = merker.lies(SCHLUESSEL) === "1";

/** Schaltet die Vorschau auf diesem Gerät um und lädt die Adresse neu. */
export function schalteVorschau(an: boolean, adresse = window.location.pathname) {
  merker.setze(SCHLUESSEL, an ? "1" : null);
  window.location.assign(adresse);
}
