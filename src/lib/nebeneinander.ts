/**
 * Arbeitet eine Liste ab, höchstens `zahl` Einträge zugleich.
 *
 * Scheitert einer, beginnt kein weiterer; die schon laufenden dürfen fertig
 * werden, damit ihre Arbeit nicht verloren ist.
 *
 * @throws Den ersten Fehler, sobald nichts mehr läuft.
 */
export async function nebeneinander<T>(liste: readonly T[], zahl: number, tun: (eintrag: T) => Promise<void>): Promise<void> {
  let naechster = 0;
  let gescheitert = false;
  const spur = async () => {
    while (!gescheitert && naechster < liste.length) {
      const eintrag = liste[naechster++];
      try {
        await tun(eintrag);
      } catch (e) {
        gescheitert = true;
        throw e;
      }
    }
  };
  const spuren = await Promise.allSettled(Array.from({ length: Math.min(zahl, liste.length) }, spur));
  for (const s of spuren) if (s.status === "rejected") throw s.reason;
}
