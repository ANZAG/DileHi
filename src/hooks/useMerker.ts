import { useEffect, useState } from "react";
import { merker } from "@/lib/merker";

/**
 * Ein Wert, den sich der Browser merkt und der in allen offenen Ansichten
 * gleich steht – auch in einem zweiten Reiter.
 *
 * @param schluessel Ohne Schlüssel gibt es keinen Wert, und Setzen bleibt ohne Wirkung.
 */
export function useMerker(schluessel: string | undefined): [string | null, (wert: string | null) => void] {
  const lies = () => (schluessel ? merker.lies(schluessel) : null);
  const [wert, setWert] = useState<string | null>(lies);

  useEffect(() => {
    if (!schluessel) return;
    const neu = () => setWert(merker.lies(schluessel));
    neu();
    // „storage“ meldet der Browser nur den anderen Reitern; im selben Reiter
    // sagt es das eigene Ereignis.
    window.addEventListener(schluessel, neu);
    window.addEventListener("storage", neu);
    return () => {
      window.removeEventListener(schluessel, neu);
      window.removeEventListener("storage", neu);
    };
  }, [schluessel]);

  const setze = (neu: string | null) => {
    if (!schluessel) return;
    merker.setze(schluessel, neu);
    window.dispatchEvent(new Event(schluessel));
    // Zuletzt, damit die Wahl auch ohne Speicher auf dieser Seite gilt.
    setWert(neu);
  };

  return [wert, setze];
}

/** Liste oder Kacheln. */
export type Ansicht = "liste" | "kacheln";

/** Die gewählte Ansicht einer Verwaltungsseite; ohne Wahl die Liste. */
export function useAnsicht(schluessel: string): [Ansicht, (ansicht: Ansicht) => void] {
  const [wert, setze] = useMerker(schluessel);
  return [wert === "kacheln" ? "kacheln" : "liste", setze];
}
