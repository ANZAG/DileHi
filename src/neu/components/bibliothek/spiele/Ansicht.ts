import { createContext, useCallback, useState } from "react";
import { merker } from "@/lib/merker";

/** Wie Brett und Würfel zu sehen sind. */
export type Ansicht = "gezeichnet" | "3d";

const MERKER = "dilehi.spiele.ansicht";

/** Gilt für alle Bretter eines Spielbuchs; gedruckt wird immer die Zeichnung. */
export const Ansichtswahl = createContext<Ansicht>("gezeichnet");

/** Die zuletzt gewählte Ansicht; sie bleibt auf diesem Gerät gemerkt. */
export function useAnsicht(): [Ansicht, (neu: Ansicht) => void] {
  const [ansicht, setAnsicht] = useState<Ansicht>(() => (merker.lies(MERKER) === "3d" ? "3d" : "gezeichnet"));
  return [ansicht, useCallback((neu) => { merker.setze(MERKER, neu === "3d" ? neu : null); setAnsicht(neu); }, [])];
}
