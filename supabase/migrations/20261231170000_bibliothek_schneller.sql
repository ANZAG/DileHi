-- Damit die Wissensbibliothek schnell antwortet:
--
-- 1. Der Suchtext jedes Eintrags liegt fertig in library_search_docs; Auslöser
--    halten ihn aktuell. Den Text aller Einträge bei jeder Suche zu zerlegen
--    dauert mehrere Hundert Millisekunden.
-- 2. library_version nennt den Stand jeder Liste, damit der Browser nur neu
--    lädt, wenn sich etwas geändert hat.
-- 3. library_settings merkt sich das Laufwerk in SharePoint. Es zu ermitteln
--    kostet die Edge Function zwei Anfragen, vor jedem Bild.

-- ── Suche ────────────────────────────────────────────────────────────────────

create table public.library_search_docs (
  kind text not null check (kind in ('topic', 'card', 'source', 'plate')),
  id text not null,
  doc tsvector not null,
  title_fold text not null default '',
  keywords_fold text[] not null default '{}',
  text_fold text not null default '',
  primary key (kind, id)
);
comment on table public.library_search_docs is
  'Suchtext je Eintrag der Bibliothek, aus den Einträgen berechnet (library_index). Lässt sich jederzeit neu aufbauen.';

alter table public.library_search_docs enable row level security;
create policy "Library: read" on public.library_search_docs
  for select to authenticated using ((select public.library_reader(auth.uid())));
revoke all on public.library_search_docs from public, anon, authenticated;
grant select on public.library_search_docs to authenticated;
grant all on public.library_search_docs to service_role;

-- Berechnet den Suchtext der genannten Einträge neu, ohne Angabe den aller.
-- Eine Karte findet man auch über den Wortlaut ihrer Fundstellen und die Titel
-- der Quellen und Tafeln, auf die sie sich stützt.
create function public.library_index(_kind text, _ids text[] default null)
returns void
language sql
security definer
set search_path to 'public'
as $$
  insert into public.library_search_docs as d (kind, id, doc, title_fold, keywords_fold, text_fold)
  select 'topic', t.id,
         setweight(to_tsvector('german', t.title), 'A')
         || setweight(to_tsvector('german', array_to_string(t.keywords, ' ')), 'A')
         || setweight(to_tsvector('german', coalesce(t.body, '')), 'C'),
         public.library_fold_lower(t.title),
         array(select public.library_fold_lower(k) from unnest(t.keywords) k),
         public.library_fold_lower(t.title || ' ' || array_to_string(t.keywords, ' ') || ' ' || coalesce(t.body, ''))
  from public.library_topics t
  where _kind = 'topic' and (_ids is null or t.id = any (_ids))
  union all
  select 'card', c.id,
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
              where f.card_id = c.id), '')), 'B'),
         '', '{}',
         public.library_fold_lower(c.statement || ' ' || array_to_string(c.keywords, ' '))
  from public.library_cards c
  where _kind = 'card' and (_ids is null or c.id = any (_ids))
  union all
  select 'source', s.id,
         setweight(to_tsvector('german', s.title), 'A')
         || setweight(to_tsvector('german', concat_ws(' ', s.kind, s.place_publisher, s.year, s.note,
                                                      s.evaluated, s.level, s.body)), 'C'),
         '', '{}',
         public.library_fold_lower(s.title)
  from public.library_sources s
  where _kind = 'source' and (_ids is null or s.id = any (_ids))
  union all
  select 'plate', p.id,
         setweight(to_tsvector('german', p.title), 'A')
         || setweight(to_tsvector('german', concat_ws(' ', p.object, p.dating, p.readable, p.not_readable,
                                                      p.unit, p.body)), 'B'),
         '', '{}',
         public.library_fold_lower(concat_ws(' ', p.title, p.readable, p.object))
  from public.library_plates p
  where _kind = 'plate' and (_ids is null or p.id = any (_ids))
  on conflict (kind, id) do update set
    doc = excluded.doc, title_fold = excluded.title_fold,
    keywords_fold = excluded.keywords_fold, text_fold = excluded.text_fold
$$;
revoke all on function public.library_index(text, text[]) from public, anon, authenticated;
grant execute on function public.library_index(text, text[]) to service_role;

-- Auslöser je Eintrag; das Argument nennt die Art.
create function public.library_index_entry()
returns trigger
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  _art text := tg_argv[0];
begin
  if tg_op <> 'INSERT' and (tg_op = 'DELETE' or old.id <> new.id) then
    delete from public.library_search_docs where kind = _art and id = old.id;
  end if;
  if tg_op = 'DELETE' then return null; end if;

  perform public.library_index(_art, array[new.id]);

  -- Verschachtelt, weil Karten keine Spalte title haben.
  if tg_op = 'UPDATE' and _art in ('source', 'plate') then
    if old.title <> new.title then
      perform public.library_index('card', array(
        select distinct f.card_id from public.library_findings f
        where case _art when 'source' then f.source_id else f.plate_id end = new.id));
    end if;
  end if;
  return null;
end;
$$;
revoke all on function public.library_index_entry() from public, anon, authenticated;

create trigger library_index after insert or update or delete on public.library_topics
  for each row execute function public.library_index_entry('topic');
create trigger library_index after insert or update or delete on public.library_cards
  for each row execute function public.library_index_entry('card');
create trigger library_index after insert or update or delete on public.library_sources
  for each row execute function public.library_index_entry('source');
create trigger library_index after insert or update or delete on public.library_plates
  for each row execute function public.library_index_entry('plate');

-- Fundstellen je Anweisung, nicht je Zeile: Das Einlesen löscht und schreibt
-- alle Fundstellen einer Karte am Stück.
create function public.library_index_findings()
returns trigger
language plpgsql
security definer
set search_path to 'public'
as $$
begin
  perform public.library_index('card', array(select distinct z.card_id from geaendert z));
  return null;
end;
$$;
revoke all on function public.library_index_findings() from public, anon, authenticated;

create trigger library_index_insert after insert on public.library_findings
  referencing new table as geaendert for each statement execute function public.library_index_findings();
create trigger library_index_update after update on public.library_findings
  referencing new table as geaendert for each statement execute function public.library_index_findings();
create trigger library_index_delete after delete on public.library_findings
  referencing old table as geaendert for each statement execute function public.library_index_findings();

select public.library_index(k) from unnest(array['topic', 'card', 'source', 'plate']) k;

create or replace function public.library_search_in(_q text, _band text)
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
  treffer as (
    select 'topic'::text as kind, t.id, t.presentation_id, t.title, t.summary,
           (case when q.ganz <> '' and q.ganz = any (d.keywords_fold) then 1000
                 when q.ganz <> '' and exists (select 1 from unnest(d.keywords_fold) b where b like '%' || q.ganz || '%') then 800
                 when q.ganz <> '' and d.title_fold like '%' || q.ganz || '%' then 500
                 else 0 end
            + coalesce(ts_rank(d.doc, q.tq), 0) * 10)::real as rank,
           false as kennung
    from q, public.library_topics t
    join public.library_search_docs d on d.kind = 'topic' and d.id = t.id
    where (_band is null or t.presentation_id = _band)
      and ((q.tq is not null and d.doc @@ q.tq)
        or (q.ganz <> '' and exists (select 1 from unnest(d.keywords_fold) b where b like '%' || q.ganz || '%'))
        or (q.ganz <> '' and d.title_fold like '%' || q.ganz || '%')
        or (cardinality(q.woerter) > 0
            and not exists (select 1 from unnest(q.woerter) w where d.text_fold not like '%' || w || '%')))
    union all
    select 'card', k.id, k.presentation_id, k.statement, null,
           (coalesce(ts_rank(d.doc, q.tq), 0)
            + case when q.ganz <> '' and d.text_fold like '%' || q.ganz || '%' then 0.5 else 0 end)::real,
           q.kennung is not null and k.id like '%' || q.kennung || '%'
    from q, public.library_cards k
    join public.library_search_docs d on d.kind = 'card' and d.id = k.id
    where (_band is null or k.presentation_id = _band)
      and ((q.tq is not null and d.doc @@ q.tq)
        or (q.kennung is not null and k.id like '%' || q.kennung || '%')
        or (length(q.ganz) >= 4 and d.text_fold like '%' || q.ganz || '%'))
    union all
    select 'plate', p.id, p.presentation_id, p.title, null,
           (coalesce(ts_rank(d.doc, q.tq), 0)
            + case when q.ganz <> '' and d.text_fold like '%' || q.ganz || '%' then 0.5 else 0 end)::real,
           q.kennung is not null and p.id like '%' || q.kennung || '%'
    from q, public.library_plates p
    join public.library_search_docs d on d.kind = 'plate' and d.id = p.id
    where (_band is null or p.presentation_id = _band)
      and ((q.tq is not null and d.doc @@ q.tq)
        or (q.kennung is not null and p.id like '%' || q.kennung || '%')
        or (length(q.ganz) >= 4 and d.text_fold like '%' || q.ganz || '%'))
    union all
    select 'source', s.id, null, s.title, null,
           (coalesce(ts_rank(d.doc, q.tq), 0)
            + case when q.ganz <> '' and d.text_fold like '%' || q.ganz || '%' then 0.5 else 0 end)::real,
           q.kennung is not null and upper(s.id) = q.kennung
    from q, public.library_sources s
    join public.library_search_docs d on d.kind = 'source' and d.id = s.id
    where (_band is null or s.id in (select public.library_cited_sources(_band)))
      and ((q.tq is not null and d.doc @@ q.tq)
        or (q.kennung is not null and upper(s.id) = q.kennung)
        or (length(q.ganz) >= 4 and d.text_fold like '%' || q.ganz || '%'))
  )
  select kind, id, presentation_id, title, summary, rank
  from treffer
  order by kennung desc, (kind = 'topic') desc, rank desc, id
  limit 60
$$;

-- ── Stand der Bibliothek ─────────────────────────────────────────────────────

-- Je Liste ein Kennzeichen, das sich ändert, sobald sich eine ihrer Zeilen oder
-- Spalten ändert. `xmin` ist die Nummer des Vorgangs, der eine Zeile zuletzt
-- geschrieben hat; die Summe erfasst anders als das Maximum auch Vorgänge, die
-- sich überholen. Die Namen sind die der Teile in library_share_read.
-- Läuft mit den Rechten der aufrufenden Person: Wer nichts lesen darf, bekommt
-- den Stand einer leeren Bibliothek.
create function public.library_version()
returns jsonb
language sql
stable
set search_path to 'public'
as $$
  select jsonb_object_agg(z.teil, concat_ws('-', z.anzahl, z.vorgaenge, (
           select count(*) from pg_attribute a
           where a.attrelid = z.tabelle and a.attnum > 0 and not a.attisdropped)))
  from (
    select 'presentations' as teil, 'public.library_presentations'::regclass as tabelle, count(*) as anzahl, sum(xmin::text::bigint) as vorgaenge from public.library_presentations
    union all
    select 'pages', 'public.library_pages'::regclass, count(*), sum(xmin::text::bigint) from public.library_pages
    union all
    select 'cards', 'public.library_cards'::regclass, count(*), sum(xmin::text::bigint) from public.library_cards
    union all
    select 'topics', 'public.library_topics'::regclass, count(*), sum(xmin::text::bigint) from public.library_topics
    union all
    select 'references', 'public.library_findings'::regclass, count(*), sum(xmin::text::bigint) from public.library_findings
    union all
    select 'sources', 'public.library_sources'::regclass, count(*), sum(xmin::text::bigint) from public.library_sources
    union all
    select 'plates', 'public.library_plates'::regclass, count(*), sum(xmin::text::bigint) from public.library_plates
    union all
    select 'images', 'public.library_images'::regclass, count(*), sum(xmin::text::bigint) from public.library_images
  ) z
$$;
revoke all on function public.library_version() from public, anon;
grant execute on function public.library_version() to authenticated, service_role;

-- ── Laufwerk in SharePoint ───────────────────────────────────────────────────

alter table public.library_settings
  add column drive_id text,
  add column drive_site_url text;
comment on column public.library_settings.drive_id is
  'Kennung der Dokumentbibliothek in SharePoint, von der Edge Function library-files ermittelt. Gilt nur, solange drive_site_url gleich site_url ist.';
