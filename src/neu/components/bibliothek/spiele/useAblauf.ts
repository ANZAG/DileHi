import { useCallback, useEffect, useState, type RefObject } from "react";

/** So lange bleibt ein Bild stehen, bis das nächste kommt; mit Text etwas länger, damit man ihn lesen kann. */
const TAKT_MS = 1100;
const TAKT_MIT_TEXT_MS = 2300;

const ruhig = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Sagt, ob ein Element gerade gut zur Hälfte im Fenster steht. */
export function useImBlick(element: RefObject<HTMLElement>): boolean {
  const [da, setDa] = useState(false);
  useEffect(() => {
    if (!element.current) return;
    const waechter = new IntersectionObserver(([e]) => setDa(e.isIntersecting), { threshold: 0.45 });
    waechter.observe(element.current);
    return () => waechter.disconnect();
  }, [element]);
  return da;
}

/**
 * Spielt eine Folge von Bildern ab, solange sie zu sehen ist, und bleibt beim letzten stehen.
 * Wer wenig Bewegung möchte, schaltet selbst weiter.
 *
 * @param folge Ein neues Feld beginnt von vorn.
 */
export function useAblauf<T extends { text?: string }>(folge: readonly T[], imBlick: boolean) {
  const [stand, setStand] = useState({ folge, nummer: 0, laeuft: true });
  const gilt = stand.folge === folge ? stand : { folge, nummer: 0, laeuft: true };
  const letztes = folge.length - 1;
  const { nummer } = gilt;
  const laeuft = gilt.laeuft && nummer < letztes && !ruhig();
  useEffect(() => {
    if (!laeuft || !imBlick) return;
    const uhr = setTimeout(() => setStand({ folge, nummer: nummer + 1, laeuft: true }), folge[nummer].text ? TAKT_MIT_TEXT_MS : TAKT_MS);
    return () => clearTimeout(uhr);
  }, [folge, nummer, laeuft, imBlick]);
  return {
    bild: folge[Math.min(nummer, letztes)],
    nummer, laeuft, amEnde: nummer >= letztes,
    halte: useCallback(() => setStand({ folge, nummer, laeuft: false }), [folge, nummer]),
    weiter: useCallback(() => setStand({ folge, nummer, laeuft: true }), [folge, nummer]),
    nochmal: useCallback(() => setStand({ folge, nummer: 0, laeuft: true }), [folge]),
    gehe: useCallback((n: number) => setStand({ folge, nummer: Math.max(0, Math.min(letztes, n)), laeuft: false }), [folge, letztes]),
  };
}
