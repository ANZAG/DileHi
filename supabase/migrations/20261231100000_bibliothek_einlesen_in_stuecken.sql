-- Einlesen der Wissensbibliothek in wenigen, kurzen Anfragen – auch am Handy,
-- das eine Seite bei gesperrtem Bildschirm anhält.

-- SharePoint weist ab, wer alle Dateien auf einmal holt. Gemerkt wird deshalb
-- der Text jeder Datei; geholt wird nur, was sich seitdem geändert hat.
create table if not exists public.library_file_texts (
  path text primary key,
  etag text not null,
  content text not null
);
comment on table public.library_file_texts is
  'Texte der Markdown-Dateien im Ordner der Bibliothek, wie sie zuletzt aus SharePoint kamen. Zwischenspeicher der Edge Function library-files; darf jederzeit geleert werden.';

alter table public.library_file_texts enable row level security;
revoke all on public.library_file_texts from public, anon, authenticated;
grant all on public.library_file_texts to service_role;

-- Nimmt mehrere Einträge der Reihe nach entgegen: [{datei, art, daten, text}].
-- Ein abgelehnter Eintrag hält die übrigen nicht auf; zurück kommt für jeden
-- abgelehnten {datei, meldung}. Läuft wie library_import mit den Rechten der
-- aufrufenden Person.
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
      perform public.library_import(_e->>'art', _e->'daten', _e->>'text');
    exception when others then
      _abgelehnt := _abgelehnt || jsonb_build_object('datei', _e->>'datei', 'meldung', sqlerrm);
    end;
  end loop;
  return _abgelehnt;
end;
$$;

revoke all on function public.library_import_batch(jsonb) from public, anon;
grant execute on function public.library_import_batch(jsonb) to authenticated, service_role;
