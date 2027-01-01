-- Ein einzelnes 3D-Objekt ist eine Tafel in einem Band, den längst alle lesen.
-- Ausgeblendet werden müssen darum auch seine Dateien: bilder/ZEB/T45.jpg und
-- bilder/ZEB/T45_m1.glb gehören zur Tafel ZEB-T45.
create function public.library_image_hidden(_path text, _hidden text[])
returns boolean
language sql immutable set search_path to 'public' as $$
  select split_part(_path, '/', 1) = any (_hidden)
    or coalesce(split_part(_path, '/', 1) || '-' || substring(split_part(_path, '/', 2) from '^(T[0-9]+)[._]') = any (_hidden), false)
$$;
revoke execute on function public.library_image_hidden(text, text[]) from public, anon;
grant execute on function public.library_image_hidden(text, text[]) to authenticated, service_role;

alter policy "Library: read" on public.library_images
  using ((select public.library_reader(auth.uid())) and not public.library_image_hidden(path, (select public.library_hidden(auth.uid()))));

create or replace function public.library_share_images(_band text, _free_only boolean)
returns setof text
language sql
stable
set search_path to 'public'
as $$
  with tafeln as (
    select p.id, p.presentation_id, p.models,
           coalesce(p.rights ~* 'nicht für gäste', false) or (_free_only and p.rights_status <> 'free') as gesperrt,
           case when p.file like '%/%' then p.file else p.presentation_id || '/' || p.file end as pfad
    from public.library_plates p
  ),
  quellen as (
    select q.id,
           coalesce(q.rights ~* 'nicht für gäste', false) or (_free_only and q.rights_status <> 'free') as gesperrt
    from public.library_sources q
  ),
  fundstellen as (
    -- Ohne Tafel und Quelle ist die Herkunft unbekannt, also auch nicht frei.
    select b.pfad,
           coalesce(t.gesperrt, false) or coalesce(q.gesperrt, false)
             or (_free_only and t.id is null and q.id is null) as gesperrt
    from public.library_findings f
    join public.library_cards c on c.id = f.card_id
    left join tafeln t on t.id = f.plate_id
    left join quellen q on q.id = f.source_id
    cross join lateral (values (f.pointer_image), (f.page_image)) as b(pfad)
    where _band is null or c.presentation_id = _band
  ),
  modelle as (
    select t.presentation_id, t.gesperrt, t.presentation_id || '/' || (m->>'datei') as pfad
    from tafeln t cross join lateral jsonb_array_elements(t.models) m
  ),
  kapitel as (
    -- Ein gesperrtes Kapitel gibt nichts frei, sperrt aber auch kein Bild, das
    -- anderswo zu sehen sein darf.
    select pfad, coalesce(k.data->'nur_intern' ? pfad, false) as gesperrt
    from public.library_chapters k cross join lateral public.library_chapter_images(k.body, k.data) as pfad
    where (_band is null or k.presentation_id = _band)
      and k.status = 'ready' and not coalesce(k.rights ~* 'nicht für gäste', false)
      and not (_free_only and k.rights_status <> 'free')
  ),
  alle as (
    select pfad, gesperrt from fundstellen
    union all
    select pfad, gesperrt from kapitel
    union all
    select pfad, gesperrt from tafeln where _band is null or presentation_id = _band
    union all
    select pfad, gesperrt from modelle where _band is null or presentation_id = _band
    union all
    select d.image, false from public.library_presentations d where _band is null or d.id = _band
  )
  select a.pfad from alle a
  where a.pfad is not null
  group by a.pfad
  having not bool_or(a.gesperrt)
     and not exists (select 1 from tafeln t where t.gesperrt and t.pfad = a.pfad)
     and not exists (select 1 from modelle m where m.gesperrt and m.pfad = a.pfad)
     and not public.library_image_hidden(a.pfad, public.library_hidden(null))
$$;
