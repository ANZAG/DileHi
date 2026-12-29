import { useEffect, useRef } from "react";

/**
 * Ruft `schliesse` auf, wenn Escape gedrückt wird, solange `offen` gilt.
 *
 * Hat ein Fenster darüber die Taste schon verbraucht (`preventDefault`),
 * bleibt das darunter offen.
 */
export function useEscape(offen: boolean, schliesse: () => void): void {
  const zu = useRef(schliesse);
  zu.current = schliesse;
  useEffect(() => {
    if (!offen) return;
    const taste = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !e.defaultPrevented) zu.current();
    };
    window.addEventListener("keydown", taste);
    return () => window.removeEventListener("keydown", taste);
  }, [offen]);
}
