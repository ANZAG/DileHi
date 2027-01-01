-- Zeichen, Schriftzug und Claim für Kopf und Fuß des Mitgliederbereichs.
--
-- Die neue Kopfleiste zeigt ein kleines Wappen und daneben den gezeichneten
-- Vereinsnamen, die Fußzeile den Claim. Logo und Untertitel passen dafür nicht:
-- Beide stehen zugleich auf der öffentlichen Website, in E-Mails, auf dem
-- Aufnahmeantrag und in Suchergebnissen und sollen sich dort nicht ändern.
--
-- Leer gilt jeweils das Bisherige: Logo, Name als Text, Untertitel.
--
-- Wiederholbar: Spalten nur, wenn sie fehlen; eingetragene Werte bleiben stehen.

ALTER TABLE public.app_settings
  ADD COLUMN IF NOT EXISTS emblem_path text,
  ADD COLUMN IF NOT EXISTS wordmark_path text,
  ADD COLUMN IF NOT EXISTS org_claim text;

COMMENT ON COLUMN public.app_settings.emblem_path IS
  'Kleines Zeichen für die Kopfleiste. Pfad in der Ablage „gallery“ oder, mit führendem Schrägstrich, auf der Website. Leer: das Logo.';
COMMENT ON COLUMN public.app_settings.wordmark_path IS
  'Der Vereinsname als gezeichneter Schriftzug. Pfad wie bei emblem_path. Leer: die Kurzform als Text.';
COMMENT ON COLUMN public.app_settings.org_claim IS
  'Claim in der Fußzeile des Mitgliederbereichs. Leer: der Untertitel.';

-- Die Rückgabe ändert sich, deshalb DROP und CREATE statt CREATE OR REPLACE.
DROP FUNCTION IF EXISTS public.public_branding();

CREATE FUNCTION public.public_branding()
 RETURNS TABLE(org_form text, setup_done_at timestamp with time zone, org_name text, org_short_name text, org_tagline text, org_claim text, org_street text, org_zip text, org_city text, org_country text, org_email text, org_phone text, logo_path text, emblem_path text, wordmark_path text, favicon_path text, logo_in_header boolean, color_primary text, color_dark text, color_surface text, color_muted text, color_accent_text text, seo_description text, seo_image_path text, website_url text, font_headings text, font_body text, board_members text, register_court text, register_number text, vat_id text, privacy_contact text, privacy_officer text, hosting_provider text, hosting_address text, footer_navigation_label text, footer_legal_label text, statutes_link boolean)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT org_form, setup_done_at, org_name, org_short_name, org_tagline, org_claim,
         org_street, org_zip, org_city, org_country, org_email, org_phone,
         logo_path, emblem_path, wordmark_path, favicon_path, logo_in_header, color_primary, color_dark,
         color_surface, color_muted, color_accent_text, seo_description, seo_image_path, website_url,
         font_headings, font_body,
         board_members, register_court, register_number, vat_id,
         privacy_contact, privacy_officer, hosting_provider, hosting_address,
         footer_navigation_label, footer_legal_label, statutes_link
  FROM public.app_settings
  WHERE id;
$function$;

REVOKE ALL ON FUNCTION public.public_branding() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.public_branding() TO anon, authenticated, service_role;

-- Die Dateien unter /vereinszeichen/ gehören zu diesem einen Verein. Jede andere
-- Installation behält ihr Logo und ihren Namen.
UPDATE public.app_settings
SET emblem_path   = coalesce(emblem_path, '/vereinszeichen/wappen.svg'),
    wordmark_path = coalesce(wordmark_path, '/vereinszeichen/schriftzug.svg'),
    org_claim     = coalesce(org_claim, 'Gelebte Geschichte aus Nassau')
WHERE id AND org_short_name = 'Diu lebendec Histôrje';

INSERT INTO public.site_images (slot, label, page, storage_path, alt_text)
SELECT 'mitgliederbereich', 'Hintergrund der Startseite', 'Mitgliederbereich', '/vereinszeichen/lager.webp', ''
FROM public.app_settings
WHERE id AND org_short_name = 'Diu lebendec Histôrje'
ON CONFLICT (slot) DO NOTHING;

INSERT INTO public.site_images (slot, label, page, storage_path, alt_text, breite, hoehe, fassungen)
SELECT 'fusszeile', 'Foto hinter der Fußzeile', 'Mitgliederbereich', g.storage_path,
       'Vereinsmitglieder um 1300 im Kreis zwischen weißen Zelten', g.breite, g.hoehe, g.fassungen
FROM public.gallery_images g
WHERE g.storage_path = 'mittelalter/hore.jpg'
LIMIT 1
ON CONFLICT (slot) DO NOTHING;
