-- Die Schnittstelle weist jedes UPDATE ohne WHERE ab, auch in Auslösern. Deshalb
-- scheiterten Beginnen, Veröffentlichen und der Wechsel des Gegenlesers.
create or replace function public.library_visibility_changed()
returns trigger
language plpgsql security definer set search_path to 'public' as $$
declare
  _vorgang text := pg_current_xact_id()::text;
begin
  if (num_nonnulls(new.presentation_id, new.plate_id) > 0 and (new.status = 'published') <> (old.status = 'published'))
    or (new.presentation_id, new.plate_id, new.second_reader) is distinct from (old.presentation_id, old.plate_id, old.second_reader) then
    update public.library_list_versions set version = _vorgang where version <> _vorgang;
  end if;
  return null;
end;
$$;

-- Der Zeilenschutz lässt den Suchindex nicht zu: Erst müsste jede Seite auf das
-- Leserecht geprüft sein, und das dauert länger, als eine Abfrage laufen darf.
-- Deshalb prüft die Suche die Mitgliedschaft selbst, einmal je Aufruf.
create or replace function public.source_text_search(_q text, _max integer default 60)
returns table (source_id uuid, title text, epoch text, folder_id uuid, page integer, snippet text, rank real)
language sql stable security definer set search_path to 'public' as $$
  with q as (select public.source_text_query(_q) as tq where public.is_member(auth.uid())),
  zuordnung as (
    select s.id, s.title, s.epoch, s.folder_id, coalesce(s.drive_item_id, s.file_path) as file_key
      from public.sources s
  )
  select z.id, z.title, z.epoch, z.folder_id, p.page,
         ts_headline('german', public.source_text_fold(p.body), q.tq,
                     'StartSel=⟦, StopSel=⟧, MaxWords=30, MinWords=12, MaxFragments=2, FragmentDelimiter=" … "'),
         ts_rank(p.doc, q.tq)
    from q
    join public.source_pages p on p.doc @@ q.tq
    join zuordnung z on z.file_key = p.file_key
   order by 7 desc, z.title, p.page
   limit greatest(1, least(coalesce(_max, 60), 200))
$$;
revoke all on function public.source_text_search(text, integer) from public, anon;
grant execute on function public.source_text_search(text, integer) to authenticated, service_role;
