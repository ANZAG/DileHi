import { useEffect, useRef, useState } from "react";

/**
 * Hält die Seite unter einer Vollbildebene fest und schließt sie mit Escape.
 *
 * @returns Höhe des Fensters in Bildpunkten, auch nach dem Drehen des Geräts.
 */
export function useVollbildEbene(offen: boolean, schliesse: () => void): number {
  const [hoehe, setHoehe] = useState(() => window.innerHeight);
  const zu = useRef(schliesse);
  zu.current = schliesse;
  useEffect(() => {
    if (!offen) return;
    const messe = () => setHoehe(window.innerHeight);
    const taste = (e: KeyboardEvent) => { if (e.key === "Escape" && !e.defaultPrevented) zu.current(); };
    const vorher = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    messe();
    window.addEventListener("resize", messe);
    window.addEventListener("keydown", taste);
    return () => {
      document.body.style.overflow = vorher;
      window.removeEventListener("resize", messe);
      window.removeEventListener("keydown", taste);
    };
  }, [offen]);
  return hoehe;
}
