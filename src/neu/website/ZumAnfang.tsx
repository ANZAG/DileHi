import { useEffect, useRef, useState, type CSSProperties } from "react";
import { useSprache } from "@/hooks/useSprache";
import { Pfeil, rolleZu } from "./teile";

/**
 * Der runde Knopf unten rechts, sobald gut ein Bildschirm durchgelesen ist.
 * Solange die Zeitreise im Blick ist, bleibt er weg: Dort führen eigene Knöpfe
 * durch die Zeit.
 */
export function ZumAnfang() {
  const { t } = useSprache();
  const marke = useRef<HTMLDivElement>(null);
  const [da, setDa] = useState(false);
  const [hub, setHub] = useState(0);

  useEffect(() => {
    const website = marke.current?.parentElement;
    if (!website) return;
    const imBlick = new Set<Element>();
    const waechter = new IntersectionObserver((eintraege) => {
      eintraege.forEach((e) => (e.isIntersecting ? imBlick.add(e.target) : imBlick.delete(e.target)));
      setDa(imBlick.size === 0);
    });
    waechter.observe(marke.current!);
    website.querySelectorAll(".reise").forEach((r) => waechter.observe(r));
    return () => waechter.disconnect();
  }, []);

  // Am Seitenende steht der Knopf über der Fußzeile statt auf ihren Links.
  useEffect(() => {
    const hebe = () => {
      const zeile = document.querySelector("footer.schluss nav")?.getBoundingClientRect().top ?? Infinity;
      setHub(Math.min(0, Math.round(zeile - window.innerHeight)));
    };
    window.addEventListener("scroll", hebe, { passive: true });
    window.addEventListener("resize", hebe);
    return () => {
      window.removeEventListener("scroll", hebe);
      window.removeEventListener("resize", hebe);
    };
  }, []);

  return (
    <>
      <div ref={marke} className="anfangsmarke" />
      <button
        type="button"
        className={`oben${da ? " da" : ""}`}
        aria-label={t.zumAnfang}
        title={t.zumAnfang}
        style={{ "--hub": `${hub}px` } as CSSProperties}
        onClick={() => {
          const website = marke.current!.parentElement!;
          rolleZu(website, 0);
          // Der Knopf verschwindet oben; ohne neues Ziel ginge der Fokus der Tastatur verloren.
          website.focus({ preventScroll: true });
        }}
      >
        <Pfeil nach="hoch" />
      </button>
    </>
  );
}
