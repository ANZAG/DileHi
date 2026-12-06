/**
 * Was die Startseite des Mitgliederbereichs als „Das ist neu“ zeigt.
 *
 * Reine Auswahl aus Daten, die die einzelnen Seiten ohnehin laden – damit die
 * Startseite dasselbe sagt wie die Seite, auf die sie verweist.
 */

type Termin = { id: string; title: string; start_date: string; end_date: string | null; all_day: boolean | null };

/**
 * Der nächste Termin, der noch nicht vorbei ist.
 *
 * Ein Termin gilt bis zum Ende seines letzten Tages, ohne Ende bis zum Ende
 * seines Anfangstags – wie auf der Mitgliederkarte. Ein laufendes Lager steht
 * so noch da, solange es läuft.
 */
export function naechsterTermin<T extends Termin>(termine: T[], jetzt = new Date()): T | null {
  const heuteFrueh = new Date(jetzt);
  heuteFrueh.setHours(0, 0, 0, 0);
  const kommend = termine
    .filter((t) => new Date(t.end_date ?? t.start_date) >= heuteFrueh)
    .sort((a, b) => a.start_date.localeCompare(b.start_date));
  return kommend[0] ?? null;
}

/** Abstimmungen, die laufen und in denen die Person noch keine Stimme abgegeben hat. */
export function offeneAbstimmungen<A extends { id: string; status: string }>(
  abstimmungen: A[],
  meineStimmen: { election_id: string }[],
): A[] {
  const abgestimmt = new Set(meineStimmen.map((s) => s.election_id));
  return abstimmungen.filter((a) => a.status === "active" && !abgestimmt.has(a.id));
}

/**
 * Beiträge, die erfasst und noch nicht ganz bezahlt sind, das älteste Jahr
 * zuerst.
 *
 * Nur erfasste Zeilen: Ein Jahr ohne Eintrag ist oft nur noch nicht verbucht,
 * und eine Mahnung auf der Startseite, die nicht stimmt, verunsichert mehr,
 * als sie nützt.
 */
export function offeneBeitraege<B extends { year: number; status: string }>(beitraege: B[]): B[] {
  return beitraege
    .filter((b) => b.status === "offen" || b.status === "teilzahlung")
    .sort((a, b) => a.year - b.year);
}
