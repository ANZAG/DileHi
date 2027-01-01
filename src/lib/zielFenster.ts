/** Ein Menüpunkt, der auf eine fremde Seite zeigt (etwa den Dachverband), öffnet sich auf Wunsch in einem neuen Fenster. */
export const zielFenster = (eintrag: { opensNew?: boolean }) =>
  eintrag.opensNew ? { target: "_blank" as const, rel: "noreferrer" } : {};
