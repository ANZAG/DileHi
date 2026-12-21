-- Frühere Fassungen und gelöschte Seiten des Baukastens.
--
-- „Veröffentlichen“ überschreibt den bisherigen Inhalt, „Löschen“ entfernt
-- die Zeile. Damit sich beides ohne die nächtliche Sicherung rückgängig
-- machen lässt, landet der abgelöste Inhalt hier, ebenso eine gelöschte
-- Seite. Zurückgeholt wird immer als Entwurf; online geht dabei nichts, ohne
-- dass jemand wieder „Veröffentlichen“ drückt.
--
-- Menüpunkte und Übersetzungen hängen per Fremdschlüssel an der Seite und
-- gehen beim Löschen verloren; sie kommen nicht mit zurück.
--
-- page_id ist bewusst kein Fremdschlüssel: Die Fassungen sollen das Löschen
-- der Seite überleben.

create table public.site_page_versions (
  id uuid primary key default gen_random_uuid(),
  page_id uuid not null,
  slug text not null,
  title text not null,
  content jsonb not null,
  kind text not null default 'published' check (kind in ('published', 'deleted')),
  -- Seit wann diese Fassung online war; bei gelöschten Seiten der Zeitpunkt
  -- der letzten Änderung.
  valid_from timestamptz not null,
  -- clock_timestamp, damit mehrere Änderungen in einer Transaktion (etwa
  -- einer Migration) sich noch ordnen lassen; now() wäre für alle gleich.
  created_at timestamptz not null default clock_timestamp(),
  created_by uuid default auth.uid()
);

create index site_page_versions_page_idx on public.site_page_versions (page_id, created_at desc);

comment on table public.site_page_versions is
  'Abgelöste Inhalte und gelöschte Seiten aus site_pages, zum Zurückholen als Entwurf.';

alter table public.site_page_versions enable row level security;

create policy "Fassungen sehen" on public.site_page_versions
  for select to authenticated
  using (public.has_permission(auth.uid(), 'site.content_edit')
      or public.has_permission(auth.uid(), 'site.layout_edit'));

-- Geschrieben wird nur über die Trigger und restore_deleted_page.
revoke all on table public.site_page_versions from anon, authenticated;
grant select on table public.site_page_versions to authenticated;
grant all on table public.site_page_versions to service_role;

create or replace function public.site_pages_keep_version()
 returns trigger
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
begin
  if tg_op = 'DELETE' then
    insert into public.site_page_versions (page_id, slug, title, content, kind, valid_from)
    values (
      old.id, old.slug, old.title,
      -- Der Entwurf ist der neueste Stand; ohne ihn das Veröffentlichte.
      coalesce(old.draft_content, old.content, '{"content":[],"root":{}}'::jsonb),
      'deleted', old.updated_at
    );
    return old;
  end if;

  if old.content is not null and new.content is distinct from old.content then
    insert into public.site_page_versions (page_id, slug, title, content, kind, valid_from)
    values (old.id, old.slug, old.title, old.content, 'published',
            coalesce(old.published_at, old.updated_at));

    -- Zwanzig Fassungen je Seite reichen, um einen Fehler zu bemerken; mehr
    -- würde die tägliche Sicherung nur aufblähen.
    delete from public.site_page_versions
    where page_id = old.id and kind = 'published'
      and id not in (
        select id from public.site_page_versions
        where page_id = old.id and kind = 'published'
        order by created_at desc
        limit 20
      );
  end if;
  return new;
end;
$function$;

create trigger site_pages_keep_version_upd
  after update on public.site_pages
  for each row execute function public.site_pages_keep_version();

create trigger site_pages_keep_version_del
  after delete on public.site_pages
  for each row execute function public.site_pages_keep_version();

revoke all on function public.site_pages_keep_version() from public, anon, authenticated;

-- Legt eine gelöschte Seite als unveröffentlichten Entwurf wieder an, mit
-- derselben Kennung, damit ihre früheren Fassungen wieder dazugehören.
create or replace function public.restore_deleted_page(_version_id uuid)
 returns uuid
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
declare
  _v public.site_page_versions;
  _slug text;
begin
  if not public.has_permission(auth.uid(), 'site.layout_edit') then
    raise exception 'Keine Berechtigung, Seiten wiederherzustellen';
  end if;

  select * into _v from public.site_page_versions where id = _version_id and kind = 'deleted';
  if _v.id is null then
    raise exception 'Diese gelöschte Seite gibt es nicht mehr';
  end if;
  if exists (select 1 from public.site_pages where id = _v.page_id) then
    raise exception 'Die Seite ist bereits wieder da';
  end if;

  -- Hat inzwischen eine andere Seite die Adresse, bekommt die alte eine neue.
  _slug := _v.slug;
  if exists (select 1 from public.site_pages where slug = _slug) then
    _slug := _v.slug || '-alt';
  end if;

  insert into public.site_pages (id, slug, title, content, draft_content, is_published)
  values (_v.page_id, _slug, _v.title, null, _v.content, false);

  delete from public.site_page_versions where id = _v.id;
  return _v.page_id;
end;
$function$;

revoke all on function public.restore_deleted_page(uuid) from public, anon;
grant execute on function public.restore_deleted_page(uuid) to authenticated;
