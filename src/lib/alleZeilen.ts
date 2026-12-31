/**
 * Eine Abfrage für die Zeilen `von` bis `bis` (beide eingeschlossen).
 *
 * Sie muss `count: "exact"` anfordern und eindeutig sortiert sein, sonst kommen
 * Zeilen zwischen zwei Seiten doppelt oder fehlen.
 */
export type Seitenabfrage<T> = (von: number, bis: number) => PromiseLike<{
  data: T[] | null;
  error: { message: string } | null;
  count?: number | null;
}>;

const SEITENGROESSE = 1000;

/**
 * Liest eine ganze Tabelle seitenweise.
 *
 * Supabase kürzt jede Antwort ohne Fehler auf „Max rows“ des Projekts (Vorgabe
 * 1000). Die erste Seite nennt die Gesamtzahl; die übrigen kommen zugleich, in
 * Schritten der ersten – so stimmt das Ergebnis auch, wenn diese Grenze kleiner
 * ist als `groesse`. Ohne Gesamtzahl geht es Seite für Seite, bis eine kürzer ist.
 */
export async function alleZeilen<T>(abfrage: Seitenabfrage<T>, groesse = SEITENGROESSE): Promise<T[]> {
  const seite = async (von: number, anzahl: number) => {
    const { data, error, count } = await abfrage(von, von + anzahl - 1);
    if (error) throw new Error(error.message);
    return { zeilen: data ?? [], gesamt: count ?? null };
  };

  const { zeilen: alle, gesamt } = await seite(0, groesse);
  const schritt = alle.length;
  if (gesamt !== null) {
    if (schritt === 0 || schritt >= gesamt) return alle;
    const anfaenge = Array.from({ length: Math.ceil(gesamt / schritt) - 1 }, (_, i) => (i + 1) * schritt);
    const weitere = await Promise.all(anfaenge.map((von) => seite(von, schritt)));
    return [alle, ...weitere.map((w) => w.zeilen)].flat();
  }

  const liste = [...alle];
  for (let letzte = schritt; letzte === groesse;) {
    const { zeilen } = await seite(liste.length, groesse);
    liste.push(...zeilen);
    letzte = zeilen.length;
  }
  return liste;
}

/** Teilt eine Liste in Stücke – etwa für `.in(…)`, dessen Werte in der Adresse stehen. */
export function inStuecken<T>(liste: T[], groesse: number): T[][] {
  const stuecke: T[][] = [];
  for (let i = 0; i < liste.length; i += groesse) stuecke.push(liste.slice(i, i + groesse));
  return stuecke;
}
