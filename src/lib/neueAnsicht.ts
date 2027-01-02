import { merker } from "@/lib/merker";
import { clearReloadWatch } from "@/lib/recovery";

const SCHLUESSEL = "bisherige-ansicht";

/**
 * Ob dieses Gerät den neuen Mitgliederbereich (`src/neu`) zeigt. Das ist die
 * Vorgabe für alle; nur wer im Kontomenü zurückwechselt, sieht den bisherigen.
 * Beide arbeiten mit denselben Daten.
 *
 * Steht beim Laden der Seite fest, damit nie Teile beider Fassungen
 * nebeneinander erscheinen.
 */
export const NEUE_ANSICHT = merker.lies(SCHLUESSEL) !== "1";

/** Wechselt die Fassung auf diesem Gerät und lädt die Seite neu. */
export function wechsleAnsicht() {
  merker.setze(SCHLUESSEL, NEUE_ANSICHT ? "1" : null);
  // Hin und gleich wieder zurück soll nicht als Neulade-Schleife gelten: Die meldet die Push-Nachrichten ab.
  clearReloadWatch();
  window.location.reload();
}

/**
 * Wählt die Klassen einer Stelle, die in beiden Ansichten denselben Code hat.
 *
 * @param alt Klassen der bisherigen Ansicht.
 * @param neu Klassen der neuen Ansicht.
 */
export const kleid = (alt: string, neu: string): string => (NEUE_ANSICHT ? neu : alt);
