-- Der Entwurf einer Seite steht in einer eigenen Tabelle: Eine veröffentlichte
-- Zeile in site_pages liest jeder Besucher ganz, mit allen Spalten.
create table public.site_page_drafts (
  page_id uuid primary key references public.site_pages(id) on delete cascade,
  content jsonb not null
);
alter table public.site_page_drafts enable row level security;
revoke all on public.site_page_drafts from anon, authenticated;
grant select, insert, update, delete on public.site_page_drafts to authenticated, service_role;

create policy "Edit drafts" on public.site_page_drafts
  for all to authenticated
  using (public.has_permission(auth.uid(), 'site.content_edit') or public.has_permission(auth.uid(), 'site.layout_edit'))
  with check (public.has_permission(auth.uid(), 'site.content_edit') or public.has_permission(auth.uid(), 'site.layout_edit'));

insert into public.site_page_drafts (page_id, content)
select id, draft_content from public.site_pages
where draft_content is not null and draft_content is distinct from content;

create or replace function public.site_pages_keep_version()
returns trigger
language plpgsql security definer set search_path to 'public' as $$
begin
  if tg_op = 'DELETE' then
    insert into public.site_page_versions (page_id, slug, title, content, kind, valid_from)
    values (
      old.id, old.slug, old.title,
      -- Der Entwurf ist der neueste Stand; ohne ihn das Veröffentlichte.
      coalesce(
        (select d.content from public.site_page_drafts d where d.page_id = old.id),
        old.content,
        '{"content":[],"root":{}}'::jsonb
      ),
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
$$;

-- Vor dem Löschen: Danach ist der Entwurf schon mitgelöscht.
drop trigger site_pages_keep_version_del on public.site_pages;
create trigger site_pages_keep_version_del
  before delete on public.site_pages
  for each row execute function public.site_pages_keep_version();

create or replace function public.restore_deleted_page(_version_id uuid)
returns uuid
language plpgsql security definer set search_path to 'public' as $$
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

  insert into public.site_pages (id, slug, title, content, is_published)
  values (_v.page_id, _slug, _v.title, null, false);
  insert into public.site_page_drafts (page_id, content) values (_v.page_id, _v.content);

  delete from public.site_page_versions where id = _v.id;
  return _v.page_id;
end;
$$;

alter table public.site_pages drop column draft_content;
