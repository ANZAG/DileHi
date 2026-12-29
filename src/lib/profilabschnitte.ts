import { moduleOn, type ModuleState } from "@/lib/module";
import type { Beitragsmodell } from "@/lib/beitragsstufen";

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
 * Ob die Art der Mitgliedschaft überhaupt etwas aussagt: nur, wenn es mehrere gibt.
 *
 * @param arten Zahl der Arten, auch der nicht mehr angebotenen.
 */
export function mitgliedsartZeigen(arten: number): boolean {
  return arten > 1;
}
