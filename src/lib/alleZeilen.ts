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

export const SEITENGROESSE = 1000;

/**
 * Liest eine ganze Tabelle seitenweise.
 *
 * Supabase kürzt jede Antwort ohne Fehler auf „Max rows“ des Projekts (Vorgabe
 * 1000). Gelesen wird, bis die Gesamtzahl erreicht ist oder eine Seite leer
 * bleibt – so stimmt das Ergebnis auch, wenn diese Grenze kleiner ist als `groesse`.
 */
export async function alleZeilen<T>(abfrage: Seitenabfrage<T>, groesse = SEITENGROESSE): Promise<T[]> {
  const alle: T[] = [];
  let gesamt: number | null = null;
  for (;;) {
    const { data, error, count } = await abfrage(alle.length, alle.length + groesse - 1);
    if (error) throw new Error(error.message);
    const teil = data ?? [];
    gesamt ??= count ?? null;
    alle.push(...teil);
    if (teil.length === 0) break;
    if (gesamt !== null ? alle.length >= gesamt : teil.length < groesse) break;
  }
  return alle;
}

/** Teilt eine Liste in Stücke – etwa für `.in(…)`, dessen Werte in der Adresse stehen. */
export function inStuecken<T>(liste: T[], groesse: number): T[][] {
  const stuecke: T[][] = [];
  for (let i = 0; i < liste.length; i += groesse) stuecke.push(liste.slice(i, i + groesse));
  return stuecke;
}
