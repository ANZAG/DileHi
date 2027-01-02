import { useEffect, useSyncExternalStore } from "react";

let arbeiten = 0;
const hoerer = new Set<() => void>();

const aendern = (um: number) => {
  arbeiten += um;
  hoerer.forEach((melden) => melden());
};

const abonnieren = (melden: () => void) => {
  hoerer.add(melden);
  return () => { hoerer.delete(melden); };
};

/**
 * Meldet eine lange Arbeit an, die ein Neuladen der Seite abbräche, etwa das
 * Übernehmen eines ganzen Buchs.
 */
export function useNichtStoeren(an: boolean) {
  useEffect(() => {
    if (!an) return;
    aendern(1);
    return () => aendern(-1);
  }, [an]);
}

/** Läuft gerade eine Arbeit, die nicht unterbrochen werden darf? */
export function useArbeitLaeuft(): boolean {
  return useSyncExternalStore(abonnieren, () => arbeiten > 0, () => false);
}
