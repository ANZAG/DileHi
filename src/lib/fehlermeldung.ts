/**
 * Liest die Meldung eines abgefangenen Fehlers, ohne `catch (err: any)`.
 *
 * Nimmt `message` aus jedem Objekt, nicht nur aus `Error`: Die Fehler von
 * supabase-js (PostgrestError, StorageError) sind keine `Error`-Instanzen,
 * tragen ihre Meldung aber genauso.
 */
export function fehlermeldung(err: unknown, ersatz = "Unbekannter Fehler"): string {
  if (typeof err === "string" && err) return err;
  if (err && typeof err === "object" && "message" in err && typeof err.message === "string" && err.message) {
    return err.message;
  }
  return ersatz;
}
