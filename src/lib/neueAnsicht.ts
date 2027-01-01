import { merker } from "@/lib/merker";

const SCHLUESSEL = "neue-ansicht";

/**
 * Ob dieses Gerät den neuen Mitgliederbereich (`src/neu`) statt des bisherigen
 * zeigt. Beide arbeiten mit denselben Daten.
 *
 * Steht beim Laden der Seite fest, damit nie Teile beider Fassungen
 * nebeneinander erscheinen.
 */
export const NEUE_ANSICHT = merker.lies(SCHLUESSEL) === "1";

/** Wechselt die Fassung auf diesem Gerät und lädt die Seite neu. */
export function wechsleAnsicht() {
  merker.setze(SCHLUESSEL, NEUE_ANSICHT ? null : "1");
  window.location.reload();
}
