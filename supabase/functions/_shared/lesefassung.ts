/** Was über die Lesefassung einer Quelle vermerkt ist (Tabelle source_reading_copies). */
export interface LesefassungZeile {
  item_id: string | null;
  of_size: number;
  error?: string | null;
  tried_at?: string;
  /** Grösse des Originals, aus dem die Teile entstanden; leer, solange sie fehlen. */
  parts_of_size?: number | null;
  parts_tried_at?: string | null;
}

/** Ab dieser Dateigrösse bekommt ein PDF eine Lesefassung. Darunter lädt ein Handy auch das Original. */
export const LESEFASSUNG_AB = 40_000_000;

/** So lange ruht ein gescheiterter Bau: Er lädt jedes Mal das ganze Buch herunter. */
const NEUER_VERSUCH_MS = 7 * 24 * 60 * 60 * 1000;

/** Die Datei der Lesefassung, solange sie zum Original passt; sonst `null`. */
export const lesefassungGilt = (z: LesefassungZeile | null | undefined, groesse: number | null): string | null =>
  z?.item_id && z.of_size === groesse ? z.item_id : null;

const ruht = (versucht: string | null | undefined, jetzt: number) => !!versucht && jetzt - Date.parse(versucht) < NEUER_VERSUCH_MS;

/**
 * Fehlt einer Quelle ihre Lesefassung oder das Buch in Teilen? Ja, wenn sie gross genug ist und zur
 * jetzigen Datei noch nichts vermerkt wurde. „Lohnt sich nicht“ zählt als
 * erledigt.
 */
export function lesefassungFehlt(
  quelle: { file_name: string | null; mime_type: string | null; file_size: number | null },
  z: LesefassungZeile | null | undefined,
  jetzt = Date.now()
): boolean {
  if ((quelle.file_size ?? 0) < LESEFASSUNG_AB) return false;
  if (!/pdf/i.test(quelle.mime_type ?? "") && !/\.pdf$/i.test(quelle.file_name ?? "")) return false;
  if (z?.error && ruht(z.tried_at, jetzt)) return false;
  if (!z || z.error || z.of_size !== quelle.file_size) return true;
  return z.parts_of_size !== quelle.file_size && !ruht(z.parts_tried_at, jetzt);
}
