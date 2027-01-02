import { lazy } from "react";
import { zwischenspeicherLeeren } from "./recovery";

const RETRY_KEY = "chunk-retry";

/**
 * Lädt eine Seite erst beim Aufruf nach und lädt bei einem Fehler genau einmal neu.
 *
 * Das Nachladen scheitert typischerweise, wenn die Website inzwischen
 * aktualisiert und die alten Programmteile gelöscht wurden; ohne Neuladen
 * bliebe die Seite weiß.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- wie React.lazy selbst: jede Komponente, ihre Eigenschaften bleiben erhalten
export const lazyPage = <T extends React.ComponentType<any>>(load: () => Promise<{ default: T }>) => Object.assign(
  lazy<T>(() =>
    load()
      .then((mod) => {
        // Erst der Erfolg hebt die Sperre auf; sonst lüde ein dauerhaft
        // fehlender Programmteil die Seite endlos neu.
        try { sessionStorage.removeItem(RETRY_KEY); } catch { /* Speicher gesperrt */ }
        return mod;
      })
      .catch(async (err) => {
        let retried = "1";
        try { retried = sessionStorage.getItem(RETRY_KEY) ?? ""; } catch { /* Speicher gesperrt */ }
        if (!retried) {
          try { sessionStorage.setItem(RETRY_KEY, "1"); } catch { /* Speicher gesperrt */ }
          // Ein älterer Service Worker kann die Startseite unter der Adresse des
          // fehlenden Programmteils zwischengespeichert haben; dann hilft auch
          // Neuladen nicht. Er bedient weiter, bis jemand die Aktualisierung
          // bestätigt, deshalb räumt die Seite selbst auf.
          await zwischenspeicherLeeren();
          window.location.reload();
        }
        throw err;
      })
  ),
  {
    /**
     * Holt den Programmteil, bevor jemand die Seite aufruft; der Klick darauf
     * wartet dann nicht mehr aufs Netz. Scheitert es, lädt der Aufruf selbst.
     */
    vorladen: () => { void load().catch(() => undefined); },
  },
);

/** Eine Seite, die sich vorab holen lässt. */
export interface Vorladbar { vorladen: () => void }

/** So lange hat die aufgerufene Seite das Netz für sich, bevor die nächsten geholt werden. */
const VORSPRUNG_MS = 2500;
/** Abstand zwischen zwei Seiten, damit ihre Abrufe nicht alle gleichzeitig laufen. */
const ABSTAND_MS = 250;

/**
 * Holt Seiten nacheinander vorab, sobald die aufgerufene steht.
 *
 * Nicht bei gewünschter Datensparsamkeit und nicht im langsamen Netz: Dort
 * nähme das Vorabholen der Seite, die jemand gerade braucht, die Leitung weg.
 *
 * @returns Bricht ab, was noch nicht geholt ist.
 */
export function ladeVoraus(seiten: Vorladbar[]): () => void {
  const netz = (navigator as Navigator & { connection?: { saveData?: boolean; effectiveType?: string } }).connection;
  if (netz?.saveData || netz?.effectiveType?.endsWith("2g")) return () => undefined;
  const uhren = seiten.map((s, i) => window.setTimeout(s.vorladen, VORSPRUNG_MS + i * ABSTAND_MS));
  return () => uhren.forEach((u) => window.clearTimeout(u));
}
