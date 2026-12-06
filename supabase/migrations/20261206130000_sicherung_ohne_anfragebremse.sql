-- Die Anfragebremse gehört nicht in die Sicherung.
--
-- anfragen_bremse (20261123230000_formulare_bremsen.sql) zählt Formular-
-- aufrufe der letzten 24 Stunden je Absender – als Prüfsumme der Adresse –
-- und räumt sich selbst nach einem Tag ab. In einer Sicherung, die 90 Tage
-- aufbewahrt wird, lägen diese Prüfsummen viel länger als gewollt. Lesen
-- konnte die Sicherung sie ohnehin nicht (kein Recht für den Dienst), und
-- jeder Lauf meldete das als Warnung.
--
-- Ausdrücklich ausgenommen statt stillschweigend über fehlende Rechte: Eine
-- Tabelle, die bloss versehentlich nicht lesbar ist, soll weiter auffallen.
-- Wiederholbar.

CREATE OR REPLACE FUNCTION public.backup_manifest()
 RETURNS TABLE(table_name text, approx_rows bigint, key_columns text[], columns text[])
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT
    c.relname::text,
    GREATEST(c.reltuples::bigint, 0),
    COALESCE((
      SELECT array_agg(a.attname::text ORDER BY array_position(k.conkey, a.attnum))
      FROM pg_constraint k
      JOIN pg_attribute a ON a.attrelid = k.conrelid AND a.attnum = ANY (k.conkey)
      WHERE k.conrelid = c.oid AND k.contype = 'p'
    ), ARRAY[]::text[]),
    COALESCE((
      SELECT array_agg(a.attname::text ORDER BY a.attnum)
      FROM pg_attribute a
      WHERE a.attrelid = c.oid
        AND a.attnum > 0
        AND NOT a.attisdropped
        AND a.attgenerated = ''
        AND a.atttypid <> 'tsvector'::regtype
    ), ARRAY[]::text[])
  FROM pg_class c
  JOIN pg_namespace n ON n.oid = c.relnamespace
  WHERE n.nspname = 'public'
    AND c.relkind = 'r'
    -- Nur der Zähler der letzten 24 Stunden, mit Prüfsummen der Absender-
    -- adressen. Er löscht sich selbst nach einem Tag; eine Sicherung, die 90
    -- Tage liegt, soll ihn nicht verlängern.
    AND c.relname <> 'anfragen_bremse'
  ORDER BY c.relname;
$function$;

REVOKE ALL ON FUNCTION public.backup_manifest() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.backup_manifest() TO service_role;
