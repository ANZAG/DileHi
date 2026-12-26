-- Zahlen des Vereins für die Platzhalter {{mitglieder}} und {{beitrag}} im
-- Seitentext (src/lib/vereinszahlen.mjs).
--
-- Öffentlich, weil die Website sie Besuchern zeigt. Heraus kommen nur zwei
-- Zahlen, keine Angaben zu einzelnen Mitgliedern.
--
-- Mitglied ist, wer eine Rolle hat, ohne ausdrücklich Inaktive und ohne
-- Ausgetretene – dieselbe Abgrenzung wie bei den Beitragszahlern. Der Beitrag
-- ist der Satz, der auch im Aufnahmeantrag steht; ohne festen Beitrag (Umlage
-- oder keiner) gibt es keinen.
CREATE OR REPLACE FUNCTION public.public_site_figures()
RETURNS TABLE(members integer, contribution numeric)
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
    END
$$;

REVOKE ALL ON FUNCTION public.public_site_figures() FROM public;
GRANT EXECUTE ON FUNCTION public.public_site_figures() TO anon, authenticated, service_role;
