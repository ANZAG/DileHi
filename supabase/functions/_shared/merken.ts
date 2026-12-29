/**
 * Merkt sich je Schlüssel eine Minute lang, was `laden` geliefert hat.
 *
 * Kurz genug, dass eine Änderung in der Verwaltung gleich greift; lang genug,
 * dass ein Versand an viele Mitglieder nicht je Mail die Datenbank fragt. Ein
 * Fehler wird nicht gemerkt.
 */
export function eineMinute<T>(laden: (schluessel: string) => Promise<T>): (schluessel?: string) => Promise<T> {
  const gemerkt = new Map<string, { stand: T; bis: number }>();
  return async (schluessel = "") => {
    const vorhanden = gemerkt.get(schluessel);
    if (vorhanden && Date.now() < vorhanden.bis) return vorhanden.stand;
    const stand = await laden(schluessel);
    gemerkt.set(schluessel, { stand, bis: Date.now() + 60_000 });
    return stand;
  };
}
