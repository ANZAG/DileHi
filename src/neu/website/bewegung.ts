import { useEffect, type RefObject } from "react";

/** Wie weit ein Bild in seinem Rahmen wandert, als Anteil der Rahmenhöhe. Die Bilder sind um so viel höher als ihr Rahmen. */
const WEG_KOPFBILD = 0.12;
const WEG_FOTO = 0.14;

/** Lässt Fotos beim Scrollen langsamer wandern als die Seite. Wer Bewegung abgestellt hat, sieht sie still. */
export function useWanderndeBilder(wurzel: RefObject<HTMLElement>) {
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let bild = 0;
    const wandere = () => {
      bild = 0;
      const hoehe = window.innerHeight;
      // Die Türen auf der Startseite verschieben ihr Bild selbst.
      wurzel.current?.querySelectorAll<HTMLElement>(".rahmen > img, .foto:not(.tuer .foto) > img").forEach((img) => {
        const rahmen = img.parentElement!;
        const lage = rahmen.getBoundingClientRect();
        if (lage.bottom <= 0 || lage.top >= hoehe) return;
        const anteil = Math.min(1, Math.max(0, (hoehe - lage.top) / (hoehe + lage.height)));
        const weg = rahmen.matches(".rahmen") ? WEG_KOPFBILD : WEG_FOTO;
        img.style.transform = `translateY(${-anteil * weg * lage.height}px)`;
      });
    };
    const melde = () => { bild ||= requestAnimationFrame(wandere); };
    melde();
    window.addEventListener("scroll", melde, { passive: true });
    window.addEventListener("resize", melde);
    // Bilder und aufgeklappte Texte verschieben, was darunter steht.
    const waechter = new ResizeObserver(melde);
    if (wurzel.current) waechter.observe(wurzel.current);
    return () => {
      cancelAnimationFrame(bild);
      window.removeEventListener("scroll", melde);
      window.removeEventListener("resize", melde);
      waechter.disconnect();
    };
  }, [wurzel]);
}
