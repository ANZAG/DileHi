import { invokeFunction } from "@/lib/functionError";
import type { Buchangaben } from "@/lib/scan/titelei";

/**
 * Titel, Autor und Jahr zu einer ISBN aus dem Bibliothekskatalog.
 *
 * @returns Die Angaben oder `null`, wenn kein Katalog die Nummer kennt oder
 *          der Abruf scheitert – der Scan geht dann mit der eigenen Lesung
 *          der Titelseite weiter.
 */
export async function buchNachIsbn(isbn: string): Promise<(Buchangaben & { quelle: string }) | null> {
  const daten = await invokeFunction<Buchangaben & { quelle: string }>("buchangaben", { body: { isbn } }).catch(() => null);
  return daten?.titel ? daten : null;
}
