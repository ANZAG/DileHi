-- Ausgearbeitete Kapitel tragen zusätzlich Spielanleitungen („spiele“): Schritte
-- zum Zusehen, Rätsel und Druckblätter. Aus den Regeln im Programm und diesen
-- Angaben entstehen Brett, Partie und Ausdruck.
comment on column public.library_chapters.data is 'figur, auslage, liste, modelle, blaetter, titelbild, linien, handybilder, spiele aus den Kopfdaten; nur_intern = Bildpfade, die Gäste nie sehen';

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
      'spiele', _d->'spiele',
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
