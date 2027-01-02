-- Zwei Fassungen der öffentlichen Website, zwischen denen die Verwaltung umschaltet.
--
-- Die Seiten der Fassung, die Besucher gerade nicht sehen, liegen unter einer
-- Vorsilbe in site_pages: `neu/…`, solange die neue vorbereitet wird, `bisher/…`,
-- sobald sie gilt. Umgeschaltet wird mit switch_website_design(); dabei wechseln
-- nur Adressen und Sichtbarkeit, kein Inhalt geht verloren.

alter table public.app_settings
  add column if not exists website_design text not null default 'bisher';
alter table public.app_settings
  add constraint app_settings_website_design_check check (website_design in ('bisher', 'neu'));
comment on column public.app_settings.website_design is
  'Welche Fassung der öffentlichen Website gilt. Umschalten nur mit switch_website_design(), sonst passen Gestaltung und Seiten nicht zusammen.';

alter table public.site_pages add column if not exists design text;
alter table public.site_pages
  add constraint site_pages_design_check check (design in ('bisher', 'neu')),
  add constraint site_pages_shelved_hidden_check check (slug !~ '^(neu|bisher)/' or not is_published);
comment on column public.site_pages.design is
  'Zu welcher Fassung der Website die Seite gehört. Leer: zu beiden.';

alter table public.site_images add column if not exists design text;
alter table public.site_images
  add constraint site_images_design_check check (design = 'neu');
comment on column public.site_images.design is
  '„neu“: Bild der neuen Website, für Besucher erst zu sehen, wenn sie gilt. Leer: immer.';

-- Als eigene Funktion, weil Besucher app_settings nicht lesen dürfen.
create function public.website_design() returns text
 language sql stable security definer set search_path to 'public'
as $$ select website_design from public.app_settings where id $$;
revoke all on function public.website_design() from public;
grant execute on function public.website_design() to anon, authenticated, service_role;

drop policy "Anyone can view site_images" on public.site_images;
create policy "View site_images" on public.site_images for select
  using (
    design is null
    or (select public.website_design()) = 'neu'
    or (select public.has_permission(auth.uid(), 'site.content_edit'))
    or (select public.has_permission(auth.uid(), 'site.layout_edit'))
    or (select public.has_permission(auth.uid(), 'site_images.manage'))
  );

-- Der Bucket ist öffentlich: Wer die Adresse einer Datei kennt, kann sie laden.
-- Auflisten lässt sich der Ordner der neuen Website deshalb nur mit Recht.
drop policy "Public gallery view" on storage.objects;
create policy "Public gallery view" on storage.objects for select
  using (
    bucket_id = 'gallery'
    and (
      name not like 'neu-%'
      or (select public.has_permission(auth.uid(), 'gallery.manage'))
      or (select public.has_permission(auth.uid(), 'site_images.manage'))
    )
  );

/*
 * Schaltet die öffentliche Website auf die andere Fassung um.
 *
 * Seiten ohne Gegenstück in der neuen Fassung (Impressum, Datenschutz) bleiben,
 * wie sie sind. Gibt zurück, wie viele Seiten jetzt neu unter ihrer Adresse stehen.
 */
create function public.switch_website_design(_design text) returns integer
 language plpgsql security definer set search_path to 'public'
as $$
declare
  _jetzt text;
  _anzahl integer;
begin
  if not public.has_permission(auth.uid(), 'site.layout_edit') then
    raise exception 'Keine Berechtigung, die Website umzuschalten' using errcode = '42501';
  end if;
  if _design is null or _design not in ('bisher', 'neu') then
    raise exception 'Unbekannte Fassung der Website';
  end if;

  -- Die Sperre hält zwei gleichzeitige Klicks auseinander.
  select website_design into _jetzt from public.app_settings where id for update;
  if _jetzt = _design then
    return 0;
  end if;

  if _design = 'neu' then
    if not exists (
      select 1 from public.site_pages
      where slug = 'neu/startseite' and jsonb_array_length(coalesce(content -> 'content', '[]')) > 0
    ) then
      raise exception 'Die neue Website hat noch keine Startseite';
    end if;

    update public.site_pages alt
    set slug = 'bisher/' || alt.slug, design = 'bisher', is_published = false,
        -- War sie schon vorher nicht online, soll sie es nach dem Zurückschalten auch nicht sein.
        published_at = case when alt.is_published then coalesce(alt.published_at, now()) end
    from public.site_pages neu
    where neu.slug = 'neu/' || alt.slug
      and jsonb_array_length(coalesce(neu.content -> 'content', '[]')) > 0;

    update public.site_pages
    set slug = substr(slug, 5), design = 'neu', is_published = true, published_at = now()
    where slug like 'neu/%' and jsonb_array_length(coalesce(content -> 'content', '[]')) > 0;
    get diagnostics _anzahl = row_count;
  else
    update public.site_pages
    set slug = 'neu/' || slug, is_published = false
    where design = 'neu' and slug not like 'neu/%';

    update public.site_pages
    set slug = substr(slug, 8), is_published = published_at is not null
    where slug like 'bisher/%';
    get diagnostics _anzahl = row_count;
  end if;

  -- Menüpunkte, die auf eine Seite statt auf eine Adresse zeigen, ziehen mit.
  update public.site_menu m
  set page_id = jetzt.id
  from public.site_pages weg
  join public.site_pages jetzt on jetzt.slug = regexp_replace(weg.slug, '^(neu|bisher)/', '')
  where m.page_id = weg.id and weg.slug ~ '^(neu|bisher)/';

  update public.app_settings set website_design = _design where id;
  return _anzahl;
end;
$$;
revoke all on function public.switch_website_design(text) from public, anon;
grant execute on function public.switch_website_design(text) to authenticated, service_role;

-- Womit verglichen wird, wenn eine Seite nach einer Änderung neu übersetzt wird:
-- Texte, deren Deutsch gleich geblieben ist, behalten ihre Übersetzung samt Korrekturen.
alter table public.site_page_translations add column if not exists source jsonb;
comment on column public.site_page_translations.source is
  'Die deutschen Texte, aus denen diese Fassung entstand, je Schlüssel (seitentexte.mjs).';

-- Der Claim steht in der Fußzeile der neuen Website und wird deshalb übersetzt.
alter table public.site_text_translations drop constraint site_text_translations_ref_check;
alter table public.site_text_translations add constraint site_text_translations_ref_check check (
  kind <> 'settings' or ref in ('org_tagline', 'org_claim', 'seo_description', 'footer_navigation_label', 'footer_legal_label')
);

create or replace function public.app_settings_mark_translations_stale() returns trigger
 language plpgsql security definer set search_path to 'public'
as $$
begin
  update public.site_text_translations t set is_stale = true
  where t.kind = 'settings' and not t.is_stale
    and (
      (t.ref = 'org_tagline' and new.org_tagline is distinct from old.org_tagline)
      or (t.ref = 'org_claim' and new.org_claim is distinct from old.org_claim)
      or (t.ref = 'seo_description' and new.seo_description is distinct from old.seo_description)
      or (t.ref = 'footer_navigation_label' and new.footer_navigation_label is distinct from old.footer_navigation_label)
      or (t.ref = 'footer_legal_label' and new.footer_legal_label is distinct from old.footer_legal_label)
    );
  return null;
end;
$$;

-- Die Rückgabe ändert sich, deshalb DROP und CREATE statt CREATE OR REPLACE.
drop function if exists public.public_branding();
CREATE FUNCTION public.public_branding()
 RETURNS TABLE(org_form text, setup_done_at timestamp with time zone, org_name text, org_short_name text, org_tagline text, org_claim text, org_street text, org_zip text, org_city text, org_country text, org_email text, org_phone text, logo_path text, emblem_path text, wordmark_path text, favicon_path text, logo_in_header boolean, color_primary text, color_dark text, color_surface text, color_muted text, color_accent_text text, seo_description text, seo_image_path text, website_url text, font_headings text, font_body text, board_members text, register_court text, register_number text, vat_id text, privacy_contact text, privacy_officer text, hosting_provider text, hosting_address text, footer_navigation_label text, footer_legal_label text, statutes_link boolean, website_design text)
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
         footer_navigation_label, footer_legal_label, statutes_link, website_design
  FROM public.app_settings
  WHERE id;
$function$;

REVOKE ALL ON FUNCTION public.public_branding() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.public_branding() TO anon, authenticated, service_role;
