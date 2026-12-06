import { moduleOn, type ModuleState } from "@/hooks/useModule";
import type { Beitragsmodell } from "@/hooks/useBeitragsmodell";

/**
 * Was im Profil unter „Mitgliedschaft“ überhaupt zu entscheiden ist.
 *
 * Ein Feld, das nach etwas fragt, das es nicht gibt, ist schlimmer als keines:
 * Wer es ausfüllt, glaubt, es passiere etwas damit. Als eigene Funktionen,
 * damit sich das ohne Browser prüfen lässt.
 */

/** Ob nach dem Beitragseinzug gefragt wird: nur mit Modul „Beiträge“ und erhobenem Beitrag. */
export function beitragseinzugZeigen(
  module: ModuleState[] | undefined,
  modell: Beitragsmodell
): boolean {
  return moduleOn(module, "contributions") && modell !== "keiner";
}

/**
 * Ob nach der Art der Mitgliedschaft gefragt wird – nur, wenn es etwas zu wählen gibt.
 *
 * @param zurAuswahl Arten, wie die Maske sie anbietet: die angebotenen plus die
 *                   eigene, falls sie nicht mehr angeboten wird.
 */
export function mitgliedsartZeigen(zurAuswahl: number): boolean {
  return zurAuswahl > 1;
}
