import { useCallback, useEffect, useState } from "react";

/**
 * Vorsilbe des Speicherschlüssels. Gemerkt wird je Nutzer, nicht je
 * Veranstaltung: Wer bei einer Auswertung nur die Anmeldungen offen hat, will
 * das bei der nächsten genauso.
 */
export const ABSCHNITTE_PRAEFIX = "auswertung-abschnitte:";

/** Ohne gemerkte Wahl offen: das, wofür man die Seite meistens aufruft. */
export const STANDARD_OFFEN: readonly string[] = ["bedarf", "anmeldungen"];

type Speicher = Pick<Storage, "getItem" | "setItem">;

const lokalerSpeicher = (): Speicher | null => {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
};

/**
 * Liest die offenen Abschnitte eines Nutzers.
 *
 * @returns Die gemerkten Kennungen, oder {@link STANDARD_OFFEN}, wenn nichts
 *   gemerkt ist oder der Eintrag nicht lesbar ist.
 */
export function leseOffeneAbschnitte(
  nutzerId: string | undefined,
  speicher: Speicher | null = lokalerSpeicher(),
): string[] {
  if (!nutzerId || !speicher) return [...STANDARD_OFFEN];
  try {
    const roh = speicher.getItem(ABSCHNITTE_PRAEFIX + nutzerId);
    if (roh === null) return [...STANDARD_OFFEN];
    const wert: unknown = JSON.parse(roh);
    return Array.isArray(wert) ? wert.filter((x): x is string => typeof x === "string") : [...STANDARD_OFFEN];
  } catch {
    return [...STANDARD_OFFEN];
  }
}

/** Merkt die offenen Abschnitte eines Nutzers; ohne Nutzer oder Speicher nichts. */
export function merkeOffeneAbschnitte(
  nutzerId: string | undefined,
  offen: string[],
  speicher: Speicher | null = lokalerSpeicher(),
): void {
  if (!nutzerId || !speicher) return;
  try {
    speicher.setItem(ABSCHNITTE_PRAEFIX + nutzerId, JSON.stringify(offen));
  } catch {
    // Voller oder gesperrter Speicher: Die Wahl gilt dann nur bis zum Neuladen.
  }
}

/**
 * Welche Abschnitte der Auswertung offen sind, gemerkt je Nutzer.
 *
 * @returns Die offenen Kennungen und eine Funktion, die einen Abschnitt
 *   öffnet oder schließt.
 */
export function useOffeneAbschnitte(
  nutzerId: string | undefined,
): [Set<string>, (id: string, offen: boolean) => void] {
  const [offen, setOffen] = useState<string[]>(() => leseOffeneAbschnitte(nutzerId));

  // Der Nutzer steht beim ersten Zeichnen oft noch nicht fest.
  useEffect(() => {
    setOffen(leseOffeneAbschnitte(nutzerId));
  }, [nutzerId]);

  const umschalten = useCallback(
    (id: string, auf: boolean) => {
      setOffen((vorher) => {
        const ohne = vorher.filter((x) => x !== id);
        const neu = auf ? [...ohne, id] : ohne;
        merkeOffeneAbschnitte(nutzerId, neu);
        return neu;
      });
    },
    [nutzerId],
  );

  return [new Set(offen), umschalten];
}
