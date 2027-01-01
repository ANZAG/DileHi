import { useSyncExternalStore } from "react";

/** Dieselbe Grenze, ab der die Bände im Stylesheet einspaltig werden. */
const SCHMAL = "(max-width: 760px)";

const melde = (geaendert: () => void) => {
  const abfrage = window.matchMedia(SCHMAL);
  abfrage.addEventListener("change", geaendert);
  return () => abfrage.removeEventListener("change", geaendert);
};

/** Ob die Seite so schmal ist wie auf einem Handy. */
export const useSchmal = (): boolean => useSyncExternalStore(melde, () => window.matchMedia(SCHMAL).matches);
