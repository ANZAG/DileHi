-- Freigabelinks der Wissensbibliothek: Wer den Link hat, liest ohne Konto mit.
--
-- Ein Link gilt für die ganze Bibliothek oder für eine Darstellung, auf Wunsch
-- bis zu einem Zeitpunkt. Gäste bekommen kein Recht an den Tabellen. Sie lesen
-- nur über library_share_read(), das bei jedem Aufruf den Link prüft und
-- weglässt, was nur die Pflegenden angeht. Die Quellensammlung (sources) kommt
-- hier nicht vor.

create table public.library_shares (
  id uuid primary key default gen_random_uuid(),
  -- Lesbar abgelegt, damit sich ein Link später noch einmal kopieren lässt.
  token text not null unique default encode(extensions.gen_random_bytes(16), 'hex'),
  label text check (length(label) <= 120),
  -- Ohne Darstellung gilt der Link für die ganze Bibliothek.
  presentation_id text references public.library_presentations(id) on update cascade on delete cascade,
  expires_at timestamptz,
  created_by uuid default auth.uid() references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  last_opened_at timestamptz
);

create index library_shares_presentation_id_idx on public.library_shares (presentation_id);
create index library_shares_created_by_idx on public.library_shares (created_by);

alter table public.library_shares enable row level security;

create policy "Perm: library.manage see shares" on public.library_shares
  for select to authenticated
  using ((select public.has_permission(auth.uid(), 'library.manage')));

create policy "Perm: library.manage add shares" on public.library_shares
  for insert to authenticated
  with check ((select public.has_permission(auth.uid(), 'library.manage')) and created_by = (select auth.uid()));

create policy "Perm: library.manage end shares" on public.library_shares
  for delete to authenticated
  using ((select public.has_permission(auth.uid(), 'library.manage')));

revoke all on table public.library_shares from anon, authenticated;
grant select, delete on table public.library_shares to authenticated;
-- Den Schlüssel würfelt die Datenbank; ein selbst gewählter wäre zu erraten.
grant insert (label, presentation_id, expires_at) on table public.library_shares to authenticated;
grant all on table public.library_shares to service_role;

-- ── Was ein Link zeigt ──────────────────────────────────────────────────────

-- Die Freigabe zu einem Schlüssel; leer, wenn er nicht (mehr) gilt.
create function public.library_share_valid(_token text)
returns public.library_shares
language sql
stable
security definer
set search_path to 'public'
as $$
  select s from public.library_shares s
  where s.token = _token
    and (s.expires_at is null or s.expires_at > now())
    and public.module_enabled('library')
$$;

-- Die Quellen, auf die sich die Karten einer Darstellung stützen.
create function public.library_cited_sources(_band text)
returns setof text
language sql
stable
set search_path to 'public'
as $$
  select distinct f.source_id
  from public.library_findings f
  join public.library_cards c on c.id = f.card_id
  where f.source_id is not null and c.presentation_id = _band
$$;

-- Die Bilder, die Gäste sehen: alle, die im freigegebenen Teil vorkommen.
-- Steht im Rechtevermerk einer Tafel oder Quelle „nachfragen“ oder „nicht für
-- Gäste“, bleiben ihre Bilder beim Verein.
create function public.library_share_images(_band text)
returns setof text
language sql
stable
set search_path to 'public'
as $$
  with tafeln as (
    select p.id, p.presentation_id, p.rights ~* 'nachfragen|nicht für gäste' as gesperrt,
           case when p.file like '%/%' then p.file else p.presentation_id || '/' || p.file end as pfad
    from public.library_plates p
  ),
  fundstellen as (
    select b.pfad, coalesce(t.gesperrt, false) or coalesce(s.rights ~* 'nachfragen|nicht für gäste', false) as gesperrt
    from public.library_findings f
    join public.library_cards c on c.id = f.card_id
    left join tafeln t on t.id = f.plate_id
    left join public.library_sources s on s.id = f.source_id
    cross join lateral (values (f.pointer_image), (f.page_image)) as b(pfad)
    where _band is null or c.presentation_id = _band
  ),
  alle as (
    select pfad, gesperrt from fundstellen
    union all
    select pfad, coalesce(gesperrt, false) from tafeln where _band is null or presentation_id = _band
    union all
    select d.image, false from public.library_presentations d where _band is null or d.id = _band
  )
  select a.pfad from alle a
  where a.pfad is not null
  group by a.pfad
  having not bool_or(a.gesperrt)
     and not exists (select 1 from tafeln t where t.gesperrt and t.pfad = a.pfad)
$$;

-- Die Arbeitsliste einer Themenseite ist für die Pflegenden; im Ordner steht
-- sie im selben Text.
create function public.library_without_worklist(_body text)
returns text
language sql
immutable
set search_path to 'public'
as $$
  select string_agg(t.teil, E'\n' order by t.nr)
  from regexp_split_to_table(_body, '\n(?=##\s)') with ordinality as t(teil, nr)
  where t.teil !~* '^\s*##\s+arbeitsliste\s*(\n|$)'
$$;

-- Dasselbe für Absätze „**Arbeitsliste:** …“ in der Einleitung eines Kapitels.
create function public.library_without_work_notes(_body text)
returns text
language sql
immutable
set search_path to 'public'
as $$
  select string_agg(t.teil, E'\n\n' order by t.nr)
  from regexp_split_to_table(_body, '\n\s*\n') with ordinality as t(teil, nr)
  where t.teil !~* '^\s*\*\*arbeitsliste:?\*\*'
$$;

-- ── Suche ───────────────────────────────────────────────────────────────────
--
-- Auf Wunsch nur in einer Darstellung. Eingegrenzt wird vor der
-- Obergrenze von 60 Treffern; danach fehlten Treffer aus dem eigenen Band.

create function public.library_search_in(_q text, _band text)
returns table (kind text, id text, presentation_id text, title text, summary text, rank real)
language sql
stable
set search_path to 'public'
as $$
  with q as (
    select public.library_query(_q) as tq,
           case when length(public.library_fold_lower(_q)) >= 3 then public.library_fold_lower(_q) else '' end as ganz,
           array(select public.library_fold_lower(w)
                   from regexp_split_to_table(coalesce(_q, ''), '[\s\-–/,;]+') w
                  where length(public.library_fold_lower(w)) >= 4) as woerter,
           case when trim(coalesce(_q, '')) ~ '^[A-Za-z0-9-]{2,}$' and trim(_q) ~ '[0-9]'
                then upper(trim(_q)) end as kennung
  ),
  themen as (
    select t.id, t.presentation_id, t.title, t.summary,
           setweight(to_tsvector('german', t.title), 'A')
           || setweight(to_tsvector('german', array_to_string(t.keywords, ' ')), 'A')
           || setweight(to_tsvector('german', coalesce(t.body, '')), 'C') as doc,
           public.library_fold_lower(t.title) as f_titel,
           array(select public.library_fold_lower(k) from unnest(t.keywords) k) as f_begriffe,
           public.library_fold_lower(t.title || ' ' || array_to_string(t.keywords, ' ') || ' ' || coalesce(t.body, '')) as f_alles
    from public.library_topics t
    where _band is null or t.presentation_id = _band
  ),
  karten as (
    select c.id, c.presentation_id, c.statement,
           setweight(to_tsvector('german', c.statement), 'A')
           || setweight(to_tsvector('german', array_to_string(c.keywords, ' ')), 'A')
           || setweight(to_tsvector('german', coalesce(c.grade_note, '') || ' ' || coalesce(c.valid_for, '')
                                              || ' ' || coalesce(c.level, '')), 'C')
           || setweight(to_tsvector('german', coalesce(c.body, '')), 'C')
           || setweight(to_tsvector('german', coalesce((
                select string_agg(concat_ws(' ', f.quote, f.quote_note, s.title, p.title), ' ')
                from public.library_findings f
                left join public.library_sources s on s.id = f.source_id
                left join public.library_plates p on p.id = f.plate_id
                where f.card_id = c.id), '')), 'B') as doc,
           public.library_fold_lower(c.statement || ' ' || array_to_string(c.keywords, ' ')) as f_alles
    from public.library_cards c
    where _band is null or c.presentation_id = _band
  ),
  quellen as (
    select s.id, s.title,
           setweight(to_tsvector('german', s.title), 'A')
           || setweight(to_tsvector('german', concat_ws(' ', s.kind, s.place_publisher, s.year, s.note,
                                                        s.evaluated, s.level, s.body)), 'C') as doc,
           public.library_fold_lower(s.title) as f_alles
    from public.library_sources s
    where _band is null or s.id in (select public.library_cited_sources(_band))
  ),
  tafeln as (
    select p.id, p.presentation_id, p.title,
           setweight(to_tsvector('german', p.title), 'A')
           || setweight(to_tsvector('german', concat_ws(' ', p.object, p.dating, p.readable, p.not_readable,
                                                        p.unit, p.body)), 'B') as doc,
           public.library_fold_lower(concat_ws(' ', p.title, p.readable, p.object)) as f_alles
    from public.library_plates p
    where _band is null or p.presentation_id = _band
  ),
  treffer as (
    select 'topic'::text as kind, t.id, t.presentation_id, t.title, t.summary,
           (case when q.ganz <> '' and q.ganz = any (t.f_begriffe) then 1000
                 when q.ganz <> '' and exists (select 1 from unnest(t.f_begriffe) b where b like '%' || q.ganz || '%') then 800
                 when q.ganz <> '' and t.f_titel like '%' || q.ganz || '%' then 500
                 else 0 end
            + coalesce(ts_rank(t.doc, q.tq), 0) * 10)::real as rank,
           false as kennung
    from themen t, q
    where (q.tq is not null and t.doc @@ q.tq)
       or (q.ganz <> '' and exists (select 1 from unnest(t.f_begriffe) b where b like '%' || q.ganz || '%'))
       or (q.ganz <> '' and t.f_titel like '%' || q.ganz || '%')
       or (cardinality(q.woerter) > 0
           and not exists (select 1 from unnest(q.woerter) w where t.f_alles not like '%' || w || '%'))
    union all
    select 'card', k.id, k.presentation_id, k.statement, null,
           (coalesce(ts_rank(k.doc, q.tq), 0)
            + case when q.ganz <> '' and k.f_alles like '%' || q.ganz || '%' then 0.5 else 0 end)::real,
           q.kennung is not null and k.id like '%' || q.kennung || '%'
    from karten k, q
    where (q.tq is not null and k.doc @@ q.tq)
       or (q.kennung is not null and k.id like '%' || q.kennung || '%')
       or (length(q.ganz) >= 4 and k.f_alles like '%' || q.ganz || '%')
    union all
    select 'plate', t.id, t.presentation_id, t.title, null,
           (coalesce(ts_rank(t.doc, q.tq), 0)
            + case when q.ganz <> '' and t.f_alles like '%' || q.ganz || '%' then 0.5 else 0 end)::real,
           q.kennung is not null and t.id like '%' || q.kennung || '%'
    from tafeln t, q
    where (q.tq is not null and t.doc @@ q.tq)
       or (q.kennung is not null and t.id like '%' || q.kennung || '%')
       or (length(q.ganz) >= 4 and t.f_alles like '%' || q.ganz || '%')
    union all
    select 'source', s.id, null, s.title, null,
           (coalesce(ts_rank(s.doc, q.tq), 0)
            + case when q.ganz <> '' and s.f_alles like '%' || q.ganz || '%' then 0.5 else 0 end)::real,
           q.kennung is not null and upper(s.id) = q.kennung
    from quellen s, q
    where (q.tq is not null and s.doc @@ q.tq)
       or (q.kennung is not null and upper(s.id) = q.kennung)
       or (length(q.ganz) >= 4 and s.f_alles like '%' || q.ganz || '%')
  )
  select kind, id, presentation_id, title, summary, rank
  from treffer
  order by kennung desc, (kind = 'topic') desc, rank desc, id
  limit 60
$$;

create or replace function public.library_search(_q text)
returns table (kind text, id text, presentation_id text, title text, summary text, rank real)
language sql
stable
set search_path to 'public'
as $$
  select * from public.library_search_in(_q, null)
$$;

-- ── Lesen über den Link ─────────────────────────────────────────────────────

-- Öffnet einen Link: wofür und bis wann er gilt. Keine Zeile: gilt nicht (mehr).
create function public.library_share_open(_token text)
returns table (presentation_id text, expires_at timestamptz)
language sql
security definer
set search_path to 'public'
as $$
  update public.library_shares s
  set last_opened_at = now()
  where s.id = (public.library_share_valid(_token)).id
  returning s.presentation_id, s.expires_at
$$;

create function public.library_share_read(_token text, _part text, _filter text default null)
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
      where b.path in (select public.library_share_images(band));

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

-- Für die Edge Function library-files: welche Datei in SharePoint zu einem
-- Bildpfad gehört. Die Kennungen selbst bekommt der Browser nicht.
create function public.library_share_files(_token text, _paths text[])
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
      and b.path in (select public.library_share_images(freigabe.presentation_id));
end;
$$;

-- ── Wer die Funktionen aufrufen darf ────────────────────────────────────────

revoke all on function public.library_share_valid(text) from public, anon, authenticated;
revoke all on function public.library_share_images(text) from public, anon, authenticated;
revoke all on function public.library_without_worklist(text) from public, anon, authenticated;
revoke all on function public.library_without_work_notes(text) from public, anon, authenticated;
revoke all on function public.library_share_files(text, text[]) from public, anon, authenticated;
grant execute on function public.library_share_valid(text) to service_role;
grant execute on function public.library_share_images(text) to service_role;
grant execute on function public.library_without_worklist(text) to service_role;
grant execute on function public.library_without_work_notes(text) to service_role;
grant execute on function public.library_share_files(text, text[]) to service_role;

revoke all on function public.library_cited_sources(text) from public, anon;
grant execute on function public.library_cited_sources(text) to authenticated, service_role;
revoke all on function public.library_search_in(text, text) from public, anon;
grant execute on function public.library_search_in(text, text) to authenticated, service_role;
revoke all on function public.library_search(text) from public, anon;
grant execute on function public.library_search(text) to authenticated, service_role;

revoke all on function public.library_share_open(text) from public;
grant execute on function public.library_share_open(text) to anon, authenticated, service_role;
revoke all on function public.library_share_read(text, text, text) from public;
grant execute on function public.library_share_read(text, text, text) to anon, authenticated, service_role;
