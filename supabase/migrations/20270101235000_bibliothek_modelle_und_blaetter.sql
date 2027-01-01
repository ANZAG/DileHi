-- Ausgearbeitete Kapitel tragen zusätzlich Modelle zum Drehen („modelle“) und
-- Zeichenblätter („blaetter“), das Bild der Titelseite („titelbild“), Linien, die
-- beim Scrollen entstehen („linien“), und Karten fürs Handy („handybilder“).
-- Ihre Bilder und Modelle erfasst library_chapter_images() schon, denn sie
-- liest alle Angaben.
comment on column public.library_chapters.data is 'figur, auslage, liste, modelle, blaetter, titelbild, linien, handybilder aus den Kopfdaten; nur_intern = Bildpfade, die Gäste nie sehen';

create or replace function public.library_import_chapter(_d jsonb, _text text)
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
      'modelle', _d->'modelle', 'blaetter', _d->'blaetter',
      'titelbild', _d->'titelbild', 'linien', _d->'linien', 'handybilder', _d->'handybilder',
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

-- Ein Kapitel darf ein Modell aus einem anderen Band zeigen. Ist dessen Tafel
-- für Gäste gesperrt, bleibt es auch im Freigabelink dieses Bandes gesperrt.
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
$$;
