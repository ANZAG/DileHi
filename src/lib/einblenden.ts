import { useEffect, useRef, useState } from "react";

/**
 * Sanftes Einblenden per CSS (tailwindcss-animate) statt framer-motion, das
 * allein dafür rund 120 kB ins Hauptpaket brächte.
 *
 * Wer „weniger Bewegung“ eingestellt hat, sieht alles sofort.
 */
export const EINBLENDEN =
  "animate-in fade-in slide-in-from-bottom-5 [animation-duration:600ms] fill-mode-both motion-reduce:animate-none";

/**
 * Einblenden für den Rahmen einer ganzen Seite im Mitgliederbereich.
 *
 * Ohne „fill-mode-both“: Sonst bliebe die Verschiebung nach dem Ende in Kraft,
 * und Kinder mit `position: fixed` richteten sich nach dem Rahmen statt nach
 * dem Fenster.
 */
export const EINBLENDEN_SEITE =
  "animate-in fade-in slide-in-from-bottom-5 [animation-duration:500ms] motion-reduce:animate-none";

/** Kleine Karte nach dem Absenden: wächst leicht heran statt hochzurutschen. */
export const EINBLENDEN_KARTE =
  "animate-in fade-in zoom-in-95 [animation-duration:300ms] motion-reduce:animate-none";

/**
 * Blendet ein Element einmal ein, sobald es ins Bild kommt; bis dahin ist es unsichtbar.
 *
 * Ohne IntersectionObserver steht alles sofort da: lieber ohne Bewegung als
 * ein Inhalt, der nie erscheint.
 */
export function useEinblenden<T extends HTMLElement>(): [React.RefObject<T>, string] {
  const ref = useRef<T>(null);
  const beobachtbar = typeof window !== "undefined" && "IntersectionObserver" in window;
  const [sichtbar, setSichtbar] = useState(!beobachtbar);

  useEffect(() => {
    if (sichtbar || !ref.current) return;
    const beobachter = new IntersectionObserver((eintraege) => {
      if (eintraege.some((e) => e.isIntersecting)) {
        setSichtbar(true);
        beobachter.disconnect();
      }
    }, { rootMargin: "0px 0px -10% 0px" });
    beobachter.observe(ref.current);
    return () => beobachter.disconnect();
  }, [sichtbar]);

  return [ref, sichtbar ? EINBLENDEN : "opacity-0 motion-reduce:opacity-100"];
}
