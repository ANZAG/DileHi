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
export const lazyPage = <T extends React.ComponentType<any>>(load: () => Promise<{ default: T }>) =>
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
  );
