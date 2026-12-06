-- Technik getrennt von der Vereinsarbeit: Zusatzrolle „Websiteadmin“.
--
-- Bisher hingen Erscheinungsbild, Module, Menü und Seitenaufbau, Einbindungen
-- und Wartung an den beiden Vorsitzrollen. Wer gewählt wird, bekam damit die
-- ganze Technik vorgesetzt. Jetzt liegen diese Rechte an einer eigenen Rolle,
-- die neben der Vereinsrolle vergeben wird (Zusatzrolle): Ein Vorstand, der
-- sich auskennt, bekommt sie dazu; alle anderen sehen die Technik nicht.
--
-- Was zur Vereinsarbeit gehört und bisher ebenfalls an system.settings hing –
-- Aufnahmeantrag, Mitgliederprofil, E-Mail-Texte, Einführung, Beitragsmodell –
-- bekommt das neue Recht club.settings und bleibt beim Vorstand.
--
-- Damit niemand plötzlich ausgesperrt ist, erhalten die jetzigen Inhaber der
-- Vorsitzrollen die Zusatzrolle. Wer sie nicht braucht, gibt sie in der
-- Mitgliederverwaltung ab.
-- Wiederholbar.

ALTER TABLE public.role_catalog
  ADD COLUMN IF NOT EXISTS is_addon boolean NOT NULL DEFAULT false;

COMMENT ON COLUMN public.role_catalog.is_addon IS
  'Zusatzrolle: wird neben der Vereinsrolle vergeben und beim Wechsel der Vereinsrolle behalten.';

INSERT INTO public.role_catalog (key, label, description, sort_order, is_board, public_listed, is_system, max_holders, is_leadership, is_addon)
VALUES (
  'websiteadmin',
  'Websiteadmin',
  'Technische Einstellungen: Erscheinungsbild, Module, Menü und Seitenaufbau, Einbindungen, Dateiablage. Wird zusätzlich zur Vereinsrolle vergeben.',
  90, false, false, true, NULL, false, true
)
ON CONFLICT (key) DO UPDATE SET
  label = EXCLUDED.label,
  description = EXCLUDED.description,
  is_system = true,
  is_addon = true;

INSERT INTO public.permission_catalog (key, label, category, sort_order)
VALUES ('club.settings', 'Vereinseinstellungen: Aufnahmeantrag, Mitgliederprofil, E-Mail-Texte, Einführung, Beitragsmodell', 'Allgemein', 4)
ON CONFLICT (key) DO UPDATE SET label = EXCLUDED.label, category = EXCLUDED.category;

-- Die Rechte der Technik.
INSERT INTO public.role_permissions (role, permission, granted)
SELECT 'websiteadmin', p, true
FROM unnest(ARRAY[
  'admin.access', 'system.settings', 'system.modules', 'system.email',
  'system.integrations', 'system.maintenance', 'site.layout_edit', 'site.content_edit'
]) AS p
WHERE NOT EXISTS (
  SELECT 1 FROM public.role_permissions rp WHERE rp.role = 'websiteadmin' AND rp.permission = p
);
UPDATE public.role_permissions SET granted = true
WHERE role = 'websiteadmin'
  AND permission IN ('admin.access', 'system.settings', 'system.modules', 'system.email',
                     'system.integrations', 'system.maintenance', 'site.layout_edit', 'site.content_edit');

-- Erst die Zusatzrolle an die jetzigen Vorsitzenden, dann die Technik von den
-- Vorsitzrollen nehmen – in umgekehrter Reihenfolge stünde für einen Moment
-- niemand mit Zugang zu den Einstellungen da.
INSERT INTO public.user_roles (user_id, role)
SELECT DISTINCT ur.user_id, 'websiteadmin'
FROM public.user_roles ur
WHERE ur.role IN ('officiatus_1', 'officiatus_2')
  AND NOT EXISTS (
    SELECT 1 FROM public.user_roles x WHERE x.user_id = ur.user_id AND x.role = 'websiteadmin'
  );

INSERT INTO public.role_permissions (role, permission, granted)
SELECT r, 'club.settings', true
FROM unnest(ARRAY['officiatus_1', 'officiatus_2']) AS r
WHERE EXISTS (SELECT 1 FROM public.role_catalog rc WHERE rc.key = r)
  AND NOT EXISTS (
    SELECT 1 FROM public.role_permissions rp WHERE rp.role = r AND rp.permission = 'club.settings'
  );

DELETE FROM public.role_permissions
WHERE role IN ('officiatus_1', 'officiatus_2')
  AND permission IN ('system.settings', 'system.modules', 'system.email',
                     'system.integrations', 'system.maintenance', 'site.layout_edit');

-- Vereinseinstellungen: Vorstand mit club.settings oder Technik mit system.settings.
DROP POLICY IF EXISTS "System admins change club settings" ON public.app_settings;
CREATE POLICY "System admins change club settings" ON public.app_settings
  FOR UPDATE TO authenticated
  USING (public.has_permission(auth.uid(), 'system.settings') OR public.has_permission(auth.uid(), 'club.settings'))
  WITH CHECK (public.has_permission(auth.uid(), 'system.settings') OR public.has_permission(auth.uid(), 'club.settings'));

DROP POLICY IF EXISTS application_fields_manage ON public.application_fields;
CREATE POLICY application_fields_manage ON public.application_fields
  FOR ALL TO authenticated
  USING (public.has_permission(auth.uid(), 'system.settings') OR public.has_permission(auth.uid(), 'club.settings'))
  WITH CHECK (public.has_permission(auth.uid(), 'system.settings') OR public.has_permission(auth.uid(), 'club.settings'));

DROP POLICY IF EXISTS profile_fields_manage ON public.profile_fields;
CREATE POLICY profile_fields_manage ON public.profile_fields
  FOR ALL TO authenticated
  USING (public.has_permission(auth.uid(), 'system.settings') OR public.has_permission(auth.uid(), 'club.settings'))
  WITH CHECK (public.has_permission(auth.uid(), 'system.settings') OR public.has_permission(auth.uid(), 'club.settings'));

DROP POLICY IF EXISTS mail_templates_read ON public.mail_templates;
CREATE POLICY mail_templates_read ON public.mail_templates
  FOR SELECT TO authenticated
  USING (public.has_permission(auth.uid(), 'system.settings') OR public.has_permission(auth.uid(), 'club.settings'));

DROP POLICY IF EXISTS mail_templates_update ON public.mail_templates;
CREATE POLICY mail_templates_update ON public.mail_templates
  FOR UPDATE TO authenticated
  USING (public.has_permission(auth.uid(), 'system.settings') OR public.has_permission(auth.uid(), 'club.settings'))
  WITH CHECK (public.has_permission(auth.uid(), 'system.settings') OR public.has_permission(auth.uid(), 'club.settings'));

DROP POLICY IF EXISTS onboarding_help_manage ON public.onboarding_help;
CREATE POLICY onboarding_help_manage ON public.onboarding_help
  FOR ALL TO authenticated
  USING (public.has_permission(auth.uid(), 'system.settings') OR public.has_permission(auth.uid(), 'club.settings'))
  WITH CHECK (public.has_permission(auth.uid(), 'system.settings') OR public.has_permission(auth.uid(), 'club.settings'));

DROP POLICY IF EXISTS onboarding_steps_manage ON public.onboarding_steps;
CREATE POLICY onboarding_steps_manage ON public.onboarding_steps
  FOR ALL TO authenticated
  USING (public.has_permission(auth.uid(), 'system.settings') OR public.has_permission(auth.uid(), 'club.settings'))
  WITH CHECK (public.has_permission(auth.uid(), 'system.settings') OR public.has_permission(auth.uid(), 'club.settings'));

DROP POLICY IF EXISTS pdf_texts_update ON public.pdf_texts;
CREATE POLICY pdf_texts_update ON public.pdf_texts
  FOR UPDATE TO authenticated
  USING (public.has_permission(auth.uid(), 'system.settings') OR public.has_permission(auth.uid(), 'club.settings'))
  WITH CHECK (public.has_permission(auth.uid(), 'system.settings') OR public.has_permission(auth.uid(), 'club.settings'));

-- Die Satzung wählt man im Aufnahmeantrag aus – also Vereinssache.
CREATE OR REPLACE FUNCTION public.statutes_options()
 RETURNS TABLE(id uuid, title text, created_at timestamp with time zone)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT d.id, d.title, d.created_at
  FROM public.documents d
  JOIN public.app_settings s ON s.statutes_category = d.category
  WHERE s.id
    AND (public.has_permission(auth.uid(), 'system.settings') OR public.has_permission(auth.uid(), 'club.settings'))
  ORDER BY d.created_at DESC;
$function$;

-- Die Oberfläche muss Vereins- und Zusatzrollen unterscheiden: Eine Auswahl
-- „Rolle“ darf nur Vereinsrollen anbieten, die Zusatzrollen sind Schalter.
DROP FUNCTION IF EXISTS public.get_role_catalog();
CREATE FUNCTION public.get_role_catalog()
 RETURNS TABLE(key text, label text, is_addon boolean)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT key, label, is_addon FROM public.role_catalog ORDER BY sort_order
$function$;
REVOKE ALL ON FUNCTION public.get_role_catalog() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_role_catalog() TO authenticated;

DROP FUNCTION IF EXISTS public.role_status();
CREATE FUNCTION public.role_status()
 RETURNS TABLE(key text, label text, description text, sort_order integer, is_board boolean, is_leadership boolean, public_listed boolean, is_system boolean, is_default boolean, max_holders integer, member_count integer, permission_count integer, is_addon boolean)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT rc.key, rc.label, rc.description, rc.sort_order, rc.is_board, rc.is_leadership,
         rc.public_listed, rc.is_system,
         rc.key = (SELECT s.default_role FROM public.app_settings s WHERE s.id),
         rc.max_holders,
         (SELECT count(*)::int FROM public.user_roles ur WHERE ur.role = rc.key),
         (SELECT count(*)::int FROM public.role_permissions rp WHERE rp.role = rc.key AND rp.granted),
         rc.is_addon
  FROM public.role_catalog rc
  WHERE public.has_permission(auth.uid(), 'roles.manage')
  ORDER BY rc.sort_order, rc.label;
$function$;
REVOKE ALL ON FUNCTION public.role_status() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.role_status() TO authenticated;
