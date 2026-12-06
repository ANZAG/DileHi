const KEY = "reload-watch";
const WINDOW_MS = 20_000;
const LIMIT = 3;

interface Watch {
  count: number;
  first: number;
}

/**
 * Notausstieg gegen Neulade-Schleifen.
 *
 * Hält ein Service Worker eine kaputte Fassung fest, startet die Anwendung nie
 * weit genug, um selbst Hilfe anzubieten. Deshalb wird gezählt, wie oft die
 * Seite in kurzer Folge geladen wurde; ab dem dritten Mal werden Service Worker
 * und Zwischenspeicher entfernt und einmal sauber neu geladen.
 */
export function watchForReloadLoop() {
  if (typeof window === "undefined") return;

  let watch: Watch = { count: 0, first: Date.now() };
  try {
    const raw = sessionStorage.getItem(KEY);
    if (raw) watch = JSON.parse(raw) as Watch;
  } catch {
    return; // Ohne Speicher keine Zählung – dann greift der Notausstieg eben nicht.
  }

  const now = Date.now();
  // Liegt der erste Ladevorgang länger zurück, war es keine Schleife.
  if (now - watch.first > WINDOW_MS) watch = { count: 0, first: now };
  watch.count += 1;

  try {
    sessionStorage.setItem(KEY, JSON.stringify(watch));
  } catch {
    return;
  }

  if (watch.count < LIMIT) return;

  try {
    sessionStorage.removeItem(KEY);
    sessionStorage.removeItem("chunk-retry");
  } catch { /* ignorieren */ }

  void (async () => {
    try {
      if ("serviceWorker" in navigator) {
        const registrations = await navigator.serviceWorker.getRegistrations();
        await Promise.all(registrations.map((r) => r.unregister()));
      }
      if ("caches" in window) {
        const names = await caches.keys();
        await Promise.all(names.map((n) => caches.delete(n)));
      }
    } catch {
      /* Wenn das Aufräumen scheitert, hilft das Neuladen vielleicht trotzdem. */
    } finally {
      // replace statt reload: Der kaputte Zustand soll nicht im Verlauf bleiben.
      window.location.replace(window.location.pathname + window.location.search);
    }
  })();
}

/**
 * Leert alle Zwischenspeicher des Service Workers.
 *
 * Nötig, wenn ein Programmteil nicht mehr nachgeladen werden kann: Ein älterer
 * Worker kann unter seiner Adresse die Startseite abgelegt haben, und dann
 * hilft auch Neuladen nicht.
 *
 * Der Worker wird bewusst NICHT abgemeldet – daran hängen die Push-Meldungen.
 */
export async function zwischenspeicherLeeren(): Promise<void> {
  try {
    if (!("caches" in window)) return;
    const namen = await caches.keys();
    await Promise.all(namen.map((n) => caches.delete(n)));
  } catch {
    /* Ohne Aufräumen hilft das Neuladen vielleicht trotzdem. */
  }
}

/** Nach einem erfolgreichen Start ist die Zählung hinfällig. */
export function clearReloadWatch() {
  try {
    sessionStorage.removeItem(KEY);
  } catch { /* ignorieren */ }
}
