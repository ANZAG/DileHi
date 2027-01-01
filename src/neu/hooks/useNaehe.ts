import { useEffect, useState, type RefObject } from "react";

/** So lange muss etwas in der Nähe bleiben; wer nur vorbeispringt, soll nichts laden. */
const VERWEILEN_MS = 350;

/** Ob jemand Datenvolumen spart oder eine sehr langsame Verbindung hat. */
function spartDaten(): boolean {
  const netz = (navigator as Navigator & { connection?: { saveData?: boolean; effectiveType?: string } }).connection;
  return !!netz?.saveData || /2g/.test(netz?.effectiveType ?? "");
}

/**
 * Sagt, sobald ein Element in die Nähe des Fensters kommt, und bleibt dann dabei.
 * Wer Daten spart, bekommt immer `false`: Große Dateien lädt dann erst ein Antippen.
 *
 * @param abstand Wie weit vor dem Fenster die Nähe beginnt, in Bildpunkten.
 */
export function useNaehe(element: RefObject<HTMLElement>, abstand: number): boolean {
  const [nah, setNah] = useState(false);
  useEffect(() => {
    const ziel = element.current;
    if (nah || !ziel || spartDaten()) return;
    let warten: ReturnType<typeof setTimeout> | undefined;
    const waechter = new IntersectionObserver(([e]) => {
      clearTimeout(warten);
      if (e.isIntersecting) warten = setTimeout(() => setNah(true), VERWEILEN_MS);
    }, { rootMargin: `${abstand}px` });
    waechter.observe(ziel);
    return () => { clearTimeout(warten); waechter.disconnect(); };
  }, [element, abstand, nah]);
  return nah;
}

/** Wie eine Seite an eine Stelle rollt: gleitend, außer jemand möchte wenig Bewegung. */
export const gleitend = (): ScrollBehavior => (matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth");
