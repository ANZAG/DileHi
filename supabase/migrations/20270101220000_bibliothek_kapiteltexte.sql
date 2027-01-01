-- Wissensbibliothek: ausgearbeitete Kapitel.
--
-- Eine Darstellung hat je Kapitel bisher nur eine kurze Einleitung. Ein
-- ausgearbeitetes Kapitel erzählt selbst: mit Bildern im Text, Zeitleisten,
-- einer Figur zum Anziehen und einer Auslage. Es liegt als eigene Datei im
-- Ordner (kapitel/<Kürzel>/<Kürzel>-kapitel-<nr>.md) und hat einen eigenen
-- Stand: Ein Entwurf ist nur für Pflegende zu sehen, auch in der Datenbank.
--
--   library_chapters            die Kapitel; Kapitel 0 ist der Einstieg in den Band
--   library_import_chapter()    liest eine Datei ein
--   library_import_batch()      verteilt: Kapitel dorthin, alles andere wie bisher
--   library_chapter_images()    welche Bilder ein Kapitel zeigt
--   library_share_read()        Teil `chapters` für Gäste
--   library_share_images()      Bilder freigegebener Kapitel
--
-- Standard: docs/wissensbibliothek-standard.md, Abschnitt „Ausgearbeitete Kapitel“.

create table public.library_chapters (
  id text primary key check (id ~ '^[A-Z][A-Z0-9]{1,9}-kapitel-([0-9]|10)$'),
  presentation_id text not null references public.library_presentations(id) on update cascade on delete cascade,
  chapter smallint not null check (chapter between 0 and 10),
  status text not null default 'draft' check (status in ('draft', 'ready')),
  rights text,
  rights_status text not null check (rights_status in ('free', 'internal', 'open')),
  body text,
  data jsonb not null default '{}'::jsonb,
  as_of date not null,
  updated_at timestamptz not null default now(),
  unique (presentation_id, chapter)
);

comment on table public.library_chapters is 'Ausgearbeitete Kapitel der Darstellungen (Ordner kapitel/)';
comment on column public.library_chapters.chapter is '0 = Einstieg in den Band, 1..10 = Kapitel';
comment on column public.library_chapters.data is 'figur, auslage, liste aus den Kopfdaten; nur_intern = Bildpfade, die Gäste nie sehen';

create trigger library_track after insert or update or delete on public.library_chapters
  for each row execute function public.library_track();
create trigger library_touch before update on public.library_chapters
  for each row execute function public.update_updated_at();

alter table public.library_chapters enable row level security;
create policy "Library: read" on public.library_chapters for select to authenticated
  using (status = 'ready' and (select public.library_reader(auth.uid())));
create policy "Library: manage" on public.library_chapters for all to authenticated
  using ((select public.has_permission(auth.uid(), 'library.manage')))
  with check ((select public.has_permission(auth.uid(), 'library.manage')));
revoke all on public.library_chapters from anon;
grant select, insert, update, delete on public.library_chapters to authenticated;
grant all on public.library_chapters to service_role;

-- ── Einlesen ────────────────────────────────────────────────────────────────

create function public.library_import_chapter(_d jsonb, _text text)
returns text
language plpgsql
set search_path to 'public'
as $$
declare
  _id text := trim(_d->>'id');
  _stand text := coalesce(_d->>'status', 'entwurf');
  _rechte text := public.library_value('rechte_status', _d->>'rechte_status');
begin
  if _id is null or _id !~ '^[A-Z][A-Z0-9]{1,9}-kapitel-([0-9]|10)$' then
    raise exception 'Kapitel „%“: Die id lautet <Kürzel>-kapitel-<Nummer>, mit 0 für den Einstieg.', coalesce(_id, '');
  end if;
  if split_part(_id, '-', 1) is distinct from _d->>'darstellung' or split_part(_id, '-', 3) is distinct from _d->>'kapitel' then
    raise exception 'Kapitel %: darstellung und kapitel passen nicht zur id.', _id;
  end if;
  if not exists (select 1 from public.library_presentations where id = _d->>'darstellung') then
    raise exception 'Kapitel %: Die Darstellung % gibt es nicht.', _id, _d->>'darstellung';
  end if;
  if _stand not in ('entwurf', 'bereit') then
    raise exception 'Kapitel %: status ist „entwurf“ oder „bereit“, nicht „%“.', _id, _stand;
  end if;
  if _rechte is null then
    raise exception 'Kapitel %: rechte_status fehlt oder ist unbekannt (frei, intern oder offen).', _id;
  end if;
  if _d->>'stand' is null then
    raise exception 'Kapitel %: stand fehlt (Datum, JJJJ-MM-TT).', _id;
  end if;

  insert into public.library_chapters as k
    (id, presentation_id, chapter, status, rights, rights_status, body, data, as_of)
  values (
    _id, _d->>'darstellung', (_d->>'kapitel')::smallint, case _stand when 'bereit' then 'ready' else 'draft' end,
    _d->>'rechte', _rechte, nullif(trim(coalesce(_text, '')), ''),
    jsonb_strip_nulls(jsonb_build_object(
      'figur', _d->'figur', 'auslage', _d->'auslage', 'liste', _d->'liste',
      'nur_intern', case when _d ? 'nur_intern' then to_jsonb(public.library_list(_d->'nur_intern')) end)),
    (_d->>'stand')::date
  )
  on conflict (id) do update set
    status = excluded.status, rights = excluded.rights, rights_status = excluded.rights_status,
    body = excluded.body, data = excluded.data, as_of = excluded.as_of
  where (k.status, k.rights, k.rights_status, k.body, k.data, k.as_of)
        is distinct from (excluded.status, excluded.rights, excluded.rights_status, excluded.body, excluded.data, excluded.as_of);
  return _id;
end;
$$;
revoke all on function public.library_import_chapter(jsonb, text) from public, anon;
grant execute on function public.library_import_chapter(jsonb, text) to authenticated, service_role;

create or replace function public.library_import_batch(_entries jsonb)
returns jsonb
language plpgsql
set search_path to 'public'
as $$
declare
  _e jsonb;
  _abgelehnt jsonb := '[]'::jsonb;
begin
  for _e in select value from jsonb_array_elements(_entries) with ordinality order by ordinality loop
    begin
      if _e->>'art' = 'kapitel' then
        perform public.library_import_chapter(_e->'daten', _e->>'text');
      else
        perform public.library_import(_e->>'art', _e->'daten', _e->>'text');
      end if;
    exception when others then
      _abgelehnt := _abgelehnt || jsonb_build_object('datei', _e->>'datei', 'meldung', sqlerrm);
    end;
  end loop;
  return _abgelehnt;
end;
$$;

-- ── Freigabe für Gäste ──────────────────────────────────────────────────────

-- Jeder Bildpfad, der im Text oder in den Angaben zu Figur und Auslage steht.
create function public.library_chapter_images(_text text, _data jsonb)
returns setof text
language sql
immutable
set search_path to 'public'
as $$
  select distinct m[1]
  from regexp_matches(coalesce(_text, '') || ' ' || (coalesce(_data, '{}') - 'nur_intern')::text,
                      '([A-Za-z0-9][A-Za-z0-9-]*/[A-Za-z0-9][A-Za-z0-9_.-]*\.(?:jpe?g|png|webp|gif|glb))', 'gi') as m
$$;
revoke all on function public.library_chapter_images(text, jsonb) from public, anon, authenticated;
grant execute on function public.library_chapter_images(text, jsonb) to service_role;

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
$$;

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

    when 'chapters' then
      -- Die Liste der gesperrten Bilder verriete, was es außerdem gibt.
      select jsonb_agg((to_jsonb(k) - 'rights' - 'rights_status') || jsonb_build_object('data', k.data - 'nur_intern')
                       order by k.presentation_id, k.chapter) into ergebnis
      from public.library_chapters k
      where k.status = 'ready' and not coalesce(k.rights ~* 'nicht für gäste', false)
        and (band is null or k.presentation_id = band);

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

-- ── Stand der Liste ─────────────────────────────────────────────────────────

insert into public.library_list_versions (list, source_table, version)
values ('chapters', 'library_chapters', pg_current_xact_id()::text);
create trigger library_list_changed after insert or update or delete on public.library_chapters
  for each row execute function public.library_list_changed();
