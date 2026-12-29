/** Läuft die Seite auf einem Handy? Finger statt Maus und ein schmaler Bildschirm; ein Tablet zählt nicht. */
export function amHandy(): boolean {
  try {
    return window.matchMedia("(pointer: coarse) and (max-width: 900px)").matches;
  } catch {
    return false;
  }
}

/** iPhone oder iPad: Beide öffnen für Bilder ihre eigene Auswahl. Ein iPad gibt sich als Mac aus. */
export const amIphone = (): boolean =>
  /iPhone|iPad|iPod/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
