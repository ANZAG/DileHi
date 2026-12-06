-- Die Sicherung holt große Tabellen in Abschnitten ab.
--
-- Seit dem 23. November scheiterte die tägliche Sicherung (backup-export)
-- jeden Tag mit WORKER_RESOURCE_LIMIT: Die Funktion hielt alle Tabellen auf
-- einmal im Speicher, und source_pages – der erkannte Text der Quellen,
-- 20261119100000_quelltext.sql – ist allein über 200 MB groß. Eine Edge
-- Function hat rund 150 MB.
--
-- Jetzt holt der Sicherungslauf jede Tabelle in Stücken ab, der Reihe nach
-- über den Primärschlüssel. Dafür nennt die Tabellenliste zusätzlich
--   key_columns  die Spalten des Primärschlüssels (leer, wenn es keinen gibt),
--   columns      die Spalten, die gesichert werden.
-- Nicht gesichert werden berechnete Spalten und Suchindizes (tsvector): Sie
-- lassen sich beim Einspielen ohnehin nicht setzen bzw. werden vom Trigger aus
-- dem Text neu berechnet – bei source_pages.doc sind das 67 MB, die nichts
-- enthalten, was nicht schon im Text steht.
--
-- Die Rückgabe ändert sich, deshalb DROP und CREATE. Ausführen darf sie wie
-- bisher nur der Server. Wiederholbar.

DROP FUNCTION IF EXISTS public.backup_manifest();

CREATE FUNCTION public.backup_manifest()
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
  ORDER BY c.relname;
$function$;

REVOKE ALL ON FUNCTION public.backup_manifest() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.backup_manifest() TO service_role;
