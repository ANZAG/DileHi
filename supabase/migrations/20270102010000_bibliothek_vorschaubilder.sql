-- Vorschaubilder der Bibliothek in der eigenen Ablage.
--
-- Die Bilder liegen in SharePoint, und jede Adresse dort kostet eine Anfrage
-- bei Microsoft. Zum Blättern genügen kleine Kopien; die ganze Datei holt erst,
-- wer ein Bild öffnet. Angelegt werden sie von der GitHub-Action
-- „Vorschaubilder der Bibliothek“ über die Edge Function vorschau-werkstatt.
--
-- Ablage und Tabelle stehen nur dem Server offen: Ob jemand ein Bild sehen
-- darf, entscheidet library_images, und library-files gibt danach befristete
-- Adressen heraus.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('library-previews', 'library-previews', false, 2097152, '{image/webp}')
on conflict (id) do nothing;

create table public.library_image_previews (
  path text primary key references public.library_images(path) on delete cascade on update cascade,
  item_id text not null,
  etag text,
  file text,
  size integer,
  error text,
  made_at timestamptz not null default now(),
  address text,
  address_until timestamptz,
  check ((file is null) = (error is not null))
);
comment on table public.library_image_previews is 'Vorschaubilder in der Ablage library-previews; nur für den Server';
comment on column public.library_image_previews.etag is 'Stand der Datei in SharePoint, aus dem das Vorschaubild entstand';
comment on column public.library_image_previews.error is 'Warum sich die Datei nicht umrechnen liess';
comment on column public.library_image_previews.address is
  'Zuletzt ausgestellte Adresse. Sie wird wiederverwendet: Nur unter derselben Adresse behält der Browser ein Bild.';

alter table public.library_image_previews enable row level security;
revoke all on public.library_image_previews from public, anon, authenticated;
grant all on public.library_image_previews to service_role;

-- Nur Vorschaubilder, die zur heutigen Datei gehören: Ein ersetztes Bild darf
-- nicht mit der Vorschau des alten erscheinen.
create function public.library_previews_current(_paths text[])
returns table (path text, file text, address text, address_until timestamptz)
language sql stable set search_path to 'public' as $$
  select v.path, v.file, v.address, v.address_until
  from public.library_image_previews v
  join public.library_images b on b.path = v.path and b.item_id = v.item_id and b.etag is not distinct from v.etag
  where v.path = any (_paths) and v.file is not null
$$;

-- Der Dateiname hängt am Stand der Datei: Ein neues Bild bekommt eine neue
-- Adresse und kommt nicht aus dem Zwischenspeicher des Browsers.
create function public.library_previews_missing(_limit integer default null)
returns table (path text, item_id text, etag text, file text)
language sql stable set search_path to 'public' as $$
  select b.path, b.item_id, b.etag,
         split_part(b.path, '/', 1) || '/' || md5(concat_ws('|', b.path, b.item_id, b.etag)) || '.webp'
  from public.library_images b
  left join public.library_image_previews v on v.path = b.path
  where b.path !~* '\.glb$'
    and (v.path is null or v.item_id <> b.item_id or v.etag is distinct from b.etag
      or (v.file is null and v.made_at < now() - interval '1 day'))
  order by b.path
  limit _limit
$$;

-- Eine Stunde Frist: So lange kann ein Lauf ein Bild hochgeladen, aber noch
-- nicht vermerkt haben.
create function public.library_previews_surplus()
returns setof text
language sql stable set search_path to 'public' as $$
  select o.name from storage.objects o
  where o.bucket_id = 'library-previews' and o.created_at < now() - interval '1 hour'
    and not exists (select 1 from public.library_image_previews v where v.file = o.name)
$$;

revoke all on function public.library_previews_current(text[]), public.library_previews_missing(integer),
  public.library_previews_surplus() from public, anon, authenticated;
grant execute on function public.library_previews_current(text[]), public.library_previews_missing(integer),
  public.library_previews_surplus() to service_role;
