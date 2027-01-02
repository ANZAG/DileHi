-- Dritte Zahl für die Platzhalter im Seitentext: {{zeiten}}, die Zahl der
-- gepflegten Kategorien (src/lib/vereinszahlen.mjs).
--
-- Eine Funktion mit neuer Ergebnisspalte lässt sich nicht ersetzen, nur neu
-- anlegen; die Rechte sind deshalb wieder zu vergeben.
DROP FUNCTION IF EXISTS public.public_site_figures();

CREATE FUNCTION public.public_site_figures()
RETURNS TABLE(members integer, contribution numeric, periods integer)
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path TO 'public'
AS $$
  SELECT
    (SELECT count(*)::int FROM public.profiles p
      WHERE EXISTS (SELECT 1 FROM public.user_roles r WHERE r.user_id = p.id)
        AND p.is_active IS DISTINCT FROM false
        AND (p.exit_date IS NULL OR p.exit_date > current_date)),
    CASE WHEN coalesce((SELECT s.contribution_model FROM public.app_settings s WHERE s.id), 'fest') = 'fest'
      THEN public.get_current_contribution_rate()
    END,
    (SELECT count(*)::int FROM public.site_categories)
$$;

REVOKE ALL ON FUNCTION public.public_site_figures() FROM public;
GRANT EXECUTE ON FUNCTION public.public_site_figures() TO anon, authenticated, service_role;
