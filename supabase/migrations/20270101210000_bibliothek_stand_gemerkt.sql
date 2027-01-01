-- Der Stand jeder Liste steht fertig in einer Tabelle, Auslöser schreiben ihn
-- fort. Ihn bei jeder Frage aus allen Zeilen zu berechnen dauert nach einer
-- Pause eine halbe bis eine Sekunde, und so lange warten geänderte Listen.

create table public.library_list_versions (
  list text primary key,
  source_table text not null unique,
  version text not null
);
comment on table public.library_list_versions is
  'Je Liste der Bibliothek der Vorgang, der sie zuletzt geändert hat. Nur Auslöser schreiben hier (library_list_changed).';

alter table public.library_list_versions enable row level security;
create policy "Library: read" on public.library_list_versions
  for select to authenticated using ((select public.library_reader(auth.uid())));
revoke all on public.library_list_versions from public, anon, authenticated;
grant select on public.library_list_versions to authenticated;
grant all on public.library_list_versions to service_role;

-- Nur die erste geänderte Zeile eines Vorgangs schreibt: Beim Einlesen sind es
-- Hunderte auf einmal.
create function public.library_list_changed()
returns trigger
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  _vorgang text := pg_current_xact_id()::text;
begin
  update public.library_list_versions set version = _vorgang
  where source_table = tg_table_name and version <> _vorgang;
  return null;
end;
$$;
revoke all on function public.library_list_changed() from public, anon, authenticated;

-- Die Namen sind die der Teile in library_share_read.
insert into public.library_list_versions (list, source_table, version)
select list, source_table, pg_current_xact_id()::text
from (values ('presentations', 'library_presentations'), ('pages', 'library_pages'), ('cards', 'library_cards'),
             ('topics', 'library_topics'), ('references', 'library_findings'), ('sources', 'library_sources'),
             ('plates', 'library_plates'), ('images', 'library_images')) as v(list, source_table);

do $$
declare
  _tabelle text;
begin
  for _tabelle in select source_table from public.library_list_versions loop
    execute format('create trigger library_list_changed after insert or update or delete on public.%I
                      for each row execute function public.library_list_changed()', _tabelle);
  end loop;
end $$;

-- Die Zahl der Spalten gehört zum Stand: Kommt eine hinzu, passt eine gemerkte
-- Liste nicht mehr. Läuft mit den Rechten der aufrufenden Person; wer nichts
-- lesen darf, bekommt ein leeres Objekt.
create or replace function public.library_version()
returns jsonb
language sql
stable
set search_path to 'public'
as $$
  select coalesce(jsonb_object_agg(v.list, v.version || '-' || (
           select count(*) from pg_attribute a
           where a.attrelid = ('public.' || v.source_table)::regclass and a.attnum > 0 and not a.attisdropped)), '{}'::jsonb)
  from public.library_list_versions v
$$;
