/** Die Spalten von `scan_projects`, an denen sich ein Auftrag erkennen lässt. */
export interface Buchabgabe {
  finish_requested_at: string | null;
  finish_failed_at: string | null;
}

/** Ein Auftrag „PDF bauen“ wartet: gestellt und nicht vor dem letzten Fehler. */
export const buchWartet = (b: Buchabgabe): boolean =>
  !!b.finish_requested_at && (!b.finish_failed_at || Date.parse(b.finish_failed_at) < Date.parse(b.finish_requested_at));
