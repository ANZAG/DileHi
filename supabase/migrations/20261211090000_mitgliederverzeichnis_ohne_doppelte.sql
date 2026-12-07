-- Das Mitgliederverzeichnis liefert jede Person genau einmal.
--
-- Seit der Zusatzrolle Websiteadmin kann eine Person zwei Zeilen in
-- user_roles haben. Der Join auf user_roles gab sie dann doppelt zurück, und
-- jede Auswahlliste zeigte den Namen zweimal; Radix setzt bei zwei Einträgen
-- mit demselben Wert sogar beide Beschriftungen in das Feld
-- („Eric TreisbachEric Treisbach“). Gefragt ist nur, ob jemand überhaupt
-- eine Rolle hat, also EXISTS statt Join.
--
-- CREATE OR REPLACE behält die Rechte auf die Funktion.
CREATE OR REPLACE FUNCTION public.get_member_directory()
 RETURNS TABLE(id uuid, display_name text, is_active boolean)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT p.id, p.display_name, p.is_active
  FROM profiles p
  WHERE EXISTS (SELECT 1 FROM user_roles ur WHERE ur.user_id = p.id)
$function$;
