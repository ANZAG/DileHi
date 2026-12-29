import { useEffect, useState } from "react";
import { useEscape } from "@/hooks/useEscape";

/**
 * Hält die Seite unter einer Vollbildebene fest und schließt sie mit Escape.
 *
 * @returns Höhe des Fensters in Bildpunkten, auch nach dem Drehen des Geräts.
 */
export function useVollbildEbene(offen: boolean, schliesse: () => void): number {
  const [hoehe, setHoehe] = useState(() => window.innerHeight);
  useEscape(offen, schliesse);
  useEffect(() => {
    if (!offen) return;
    const messe = () => setHoehe(window.innerHeight);
    const vorher = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    messe();
    window.addEventListener("resize", messe);
    return () => {
      document.body.style.overflow = vorher;
      window.removeEventListener("resize", messe);
    };
  }, [offen]);
  return hoehe;
}
