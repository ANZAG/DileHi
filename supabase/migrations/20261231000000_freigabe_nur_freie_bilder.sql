-- Freigabelinks der Wissensbibliothek: Wer einen Link erstellt, wählt, ob Gäste
-- alle Bilder sehen oder nur die mit dem Rechtsstatus „frei“.

alter table public.library_shares add column free_images_only boolean not null default false;
grant insert (free_images_only) on table public.library_shares to authenticated;

drop function public.library_share_images(text);

-- Die Bilder, die Gäste sehen: alle, die im freigegebenen Teil vorkommen, auf
-- Wunsch nur freie. Steht im Rechtevermerk einer Tafel oder Quelle „nachfragen“
-- oder „nicht für Gäste“, bleiben ihre Bilder in jedem Fall beim Verein.
create function public.library_share_images(_band text, _free_only boolean)
returns setof text
language sql
stable
set search_path to 'public'
as $$
  with tafeln as (
    select p.id, p.presentation_id,
           coalesce(p.rights ~* 'nachfragen|nicht für gäste', false) or (_free_only and p.rights_status <> 'free') as gesperrt,
           case when p.file like '%/%' then p.file else p.presentation_id || '/' || p.file end as pfad
    from public.library_plates p
  ),
  quellen as (
    select q.id,
           coalesce(q.rights ~* 'nachfragen|nicht für gäste', false) or (_free_only and q.rights_status <> 'free') as gesperrt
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
  alle as (
    select pfad, gesperrt from fundstellen
    union all
    select pfad, gesperrt from tafeln where _band is null or presentation_id = _band
    union all
    select d.image, false from public.library_presentations d where _band is null or d.id = _band
  )
  select a.pfad from alle a
  where a.pfad is not null
  group by a.pfad
  having not bool_or(a.gesperrt)
     and not exists (select 1 from tafeln t where t.gesperrt and t.pfad = a.pfad)
$$;

revoke all on function public.library_share_images(text, boolean) from public, anon, authenticated;
grant execute on function public.library_share_images(text, boolean) to service_role;

create or replace function public.library_share_read(_token text, _part text, _filter text default null)
returns jsonb
language plpgsql
stable
security definer
set search_path to 'public'
as $$
declare
  freigabe public.library_shares := public.library_share_valid(_token);
  band text := freigabe.presentation_id;
  ergebnis jsonb;
begin
  if freigabe.id is null then
    raise exception 'Dieser Freigabelink gilt nicht mehr.';
  end if;

  case _part
    when 'presentations' then
      select jsonb_agg(to_jsonb(d) || jsonb_build_object('body', public.library_without_work_notes(d.body))
                       order by d.sort_order, d.id) into ergebnis
      from public.library_presentations d where band is null or d.id = band;

    when 'pages' then
      select jsonb_agg(to_jsonb(s) order by s.sort_order, s.title, s.slug) into ergebnis
      from public.library_pages s;

    when 'cards' then
      select jsonb_agg(to_jsonb(c) - 'body' order by c.id) into ergebnis
      from public.library_cards c
      where (band is null or c.presentation_id = band) and (_filter is null or c.presentation_id = _filter);

    when 'topics' then
      select jsonb_agg(to_jsonb(t) || jsonb_build_object('body', public.library_without_worklist(t.body))
                       order by t.chapter, t.sort_order, t.title, t.id) into ergebnis
      from public.library_topics t where band is null or t.presentation_id = band;

    when 'card' then
      select jsonb_build_object(
               'karte', to_jsonb(c),
               'fundstellen', coalesce((select jsonb_agg(to_jsonb(f) order by f.position)
                                        from public.library_findings f where f.card_id = c.id), '[]'))
      into ergebnis
      from public.library_cards c where c.id = _filter and (band is null or c.presentation_id = band);
      return coalesce(ergebnis, '{"karte": null, "fundstellen": []}');

    when 'sources' then
      -- „original“ nennt den Ablageort beim Verein, die beiden Kennungen
      -- führen in die Quellensammlung.
      select jsonb_agg(to_jsonb(q) || '{"original": null, "collection_source_id": null, "public_source_id": null}'
                       order by q.title, q.id) into ergebnis
      from public.library_sources q
      where band is null or q.id in (select public.library_cited_sources(band));

    when 'plates' then
      select jsonb_agg(to_jsonb(p) order by p.id) into ergebnis
      from public.library_plates p where band is null or p.presentation_id = band;

    when 'references' then
      select jsonb_agg(jsonb_build_object(
               'card_id', f.card_id, 'source_id', f.source_id, 'plate_id', f.plate_id,
               'page', f.page, 'pointer_image', f.pointer_image, 'page_image', f.page_image) order by f.id) into ergebnis
      from public.library_findings f
      join public.library_cards c on c.id = f.card_id
      where band is null or c.presentation_id = band;

    when 'images' then
      select jsonb_agg(jsonb_build_object('path', b.path, 'width', b.width, 'height', b.height) order by b.path) into ergebnis
      from public.library_images b
      where b.path in (select public.library_share_images(band, freigabe.free_images_only));

    when 'search' then
      select jsonb_agg(to_jsonb(t) order by t.nr) into ergebnis
      from public.library_search_in(_filter, band)
           with ordinality as t(kind, id, presentation_id, title, summary, rank, nr);

    else
      raise exception 'Diesen Teil der Bibliothek gibt es nicht: %', _part;
  end case;

  return coalesce(ergebnis, '[]');
end;
$$;

create or replace function public.library_share_files(_token text, _paths text[])
returns table (path text, item_id text)
language plpgsql
stable
security definer
set search_path to 'public'
as $$
declare
  freigabe public.library_shares := public.library_share_valid(_token);
begin
  if freigabe.id is null then return; end if;
  return query
    select b.path, b.item_id
    from public.library_images b
    where b.path = any (_paths)
      and b.path in (select public.library_share_images(freigabe.presentation_id, freigabe.free_images_only));
end;
$$;
