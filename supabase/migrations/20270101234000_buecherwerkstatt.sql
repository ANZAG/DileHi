-- Bücherwerkstatt: Mitglieder beantragen ein Buch oder ein 3D-Objekt für die
-- Wissensbibliothek, jemand mit dem Recht library.requests gibt es frei, es
-- entsteht, das Mitglied prüft es, ein zweites liest gegen, dann steht es im Regal.
--
--   library_requests            der Antrag und sein Stand
--   library_request_files       mitgegebene Dateien, im privaten Speicher library-requests
--   library_request_questions   Rückfragen aus der Werkstatt
--   library_request_books       Bücher, an die nur ein Mensch herankommt
--   library_request_notes       Anmerkungen beim Prüfen und Gegenlesen
--   library_request_move()      der einzige Weg, den Stand zu ändern
--   library_hidden()            Bände und Tafeln, die jemand noch nicht sehen darf
--
-- Ob ein Band schon zu sehen ist, entscheidet sein Antrag und nicht die Datei:
-- Veröffentlichen sollen Mitglieder können, ohne in SharePoint zu schreiben.

insert into public.permission_catalog (key, label, category, sort_order) values
  ('library.requests', 'Bücherwünsche freigeben', 'Inhalte', 7)
on conflict (key) do nothing;
insert into public.role_permissions (role, permission, granted)
select key, 'library.requests', true from public.role_catalog where key = 'websiteadmin'
on conflict (role, permission) do nothing;

-- ── Tabellen ────────────────────────────────────────────────────────────────

create table public.library_requests (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('book', 'model')),
  requested_by uuid default auth.uid() references public.profiles(id) on delete set null,
  status text not null default 'draft' check (status in (
    'draft', 'requested', 'postponed', 'declined', 'waiting', 'building', 'review', 'revising', 'second_reading', 'approved', 'published')),
  title text not null default '' check (length(title) <= 90),
  question text not null default '' check (length(question) <= 4000),
  -- Der Schlüssel einer Kategorie aus der Quellensammlung oder „other“.
  period text check (length(period) <= 60),
  source_ids uuid[] not null default '{}' check (cardinality(source_ids) <= 200),
  wanted_sources text[] not null default '{}' check (length(array_to_string(wanted_sources, '')) <= 10000),
  links text[] not null default '{}' check (length(array_to_string(links, '')) <= 20000),
  models text[] not null default '{}' check (length(array_to_string(models, '')) <= 5000),
  note text not null default '' check (length(note) <= 4000),
  measures text not null default '' check (length(measures) <= 300),
  belongs_to text not null default '' check (length(belongs_to) <= 200),
  step smallint not null default 0 check (step between 0 and 9),
  assessment text check (length(assessment) <= 4000),
  decision_note text check (length(decision_note) <= 2000),
  -- Ohne Fremdschlüssel: Der Kurzname steht fest, bevor es den Band gibt. Sonst
  -- wäre er zwischen Einlesen und Zuordnen für alle zu sehen.
  presentation_id text unique check (presentation_id ~ '^[A-Z][A-Z0-9]{1,9}$'),
  plate_id text unique check (plate_id ~ '^[A-Z][A-Z0-9]*-T[0-9]+$'),
  second_reader uuid references public.profiles(id) on delete set null,
  passed smallint[] not null default '{}',
  second_passed smallint[] not null default '{}',
  dates jsonb not null default '{}'::jsonb,
  worked_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
comment on table public.library_requests is 'Anträge der Bücherwerkstatt. Den Stand ändert nur library_request_move().';
comment on column public.library_requests.dates is 'Wann der Antrag in welchen Stand kam.';
comment on column public.library_requests.worked_at is 'Wann zuletzt ein Lauf der Werkstatt daran gearbeitet hat; leer, wenn keiner mehr daran sitzt.';
comment on column public.library_requests.passed is 'Kapitel, die der Antragsteller für gut befunden hat; second_passed dasselbe vom Gegenleser.';
create index library_requests_requested_by_idx on public.library_requests (requested_by);
create index library_requests_second_reader_idx on public.library_requests (second_reader) where second_reader is not null;

create table public.library_request_notes (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null references public.library_requests(id) on delete cascade,
  chapter smallint check (chapter between 0 and 10),
  -- Der Wortlaut statt einer Nummer: Beim Überarbeiten verschieben sich die Absätze.
  passage text check (length(passage) <= 500),
  body text not null check (length(trim(body)) between 1 and 4000),
  author uuid default auth.uid() references public.profiles(id) on delete set null,
  reply text check (length(reply) <= 2000),
  replied_at timestamptz,
  created_at timestamptz not null default now()
);
create index library_request_notes_request_idx on public.library_request_notes (request_id);

create table public.library_request_files (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null references public.library_requests(id) on delete cascade,
  note_id uuid references public.library_request_notes(id) on delete cascade,
  path text not null unique,
  name text not null check (length(name) between 1 and 300),
  size bigint not null check (size >= 0),
  is_image boolean not null default false,
  origin text check (origin in ('own', 'other', 'unknown')),
  people text check (people in ('none', 'agreed', 'open')),
  created_by uuid default auth.uid() references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);
comment on column public.library_request_files.origin is 'Woher ein Bild stammt: selbst aufgenommen, fremd, unbekannt.';
comment on column public.library_request_files.people is 'Ob jemand zu erkennen ist und zugestimmt hat.';
create index library_request_files_request_idx on public.library_request_files (request_id);
create index library_request_files_note_idx on public.library_request_files (note_id) where note_id is not null;

create table public.library_request_questions (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null references public.library_requests(id) on delete cascade,
  question text not null check (length(trim(question)) between 1 and 2000),
  answer text check (length(trim(answer)) between 1 and 4000),
  asked_at timestamptz not null default now(),
  answered_at timestamptz
);
create index library_request_questions_request_idx on public.library_request_questions (request_id);

create table public.library_request_books (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null references public.library_requests(id) on delete cascade,
  title text not null check (length(trim(title)) between 1 and 300),
  reason text not null default '' check (length(reason) <= 1000),
  taken_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);
create index library_request_books_request_idx on public.library_request_books (request_id);

-- ── Wer was darf ────────────────────────────────────────────────────────────

create function public.sees_library_request(_user_id uuid, _request_id uuid)
returns boolean
language sql stable security definer set search_path to 'public' as $$
  select public.library_reader(_user_id) and exists (
    select 1 from public.library_requests r
    where r.id = _request_id
      and (_user_id in (r.requested_by, r.second_reader)
        or (r.status <> 'draft' and public.has_permission(_user_id, 'library.requests')))
  )
$$;

-- Wer gerade prüft: im Stand „review“ der Antragsteller, beim Gegenlesen das
-- zweite Mitglied. Ist das Konto des Antragstellers gelöscht, springt die Freigabe ein.
create function public.reviews_library_request(_user_id uuid, _request_id uuid)
returns boolean
language sql stable security definer set search_path to 'public' as $$
  select exists (
    select 1 from public.library_requests r
    where r.id = _request_id and case r.status
      when 'review' then r.requested_by = _user_id or (r.requested_by is null and public.has_permission(_user_id, 'library.requests'))
      when 'second_reading' then r.second_reader = _user_id
      else false end
  )
$$;

create function public.edits_library_request(_user_id uuid, _request_id uuid)
returns boolean
language sql stable security definer set search_path to 'public' as $$
  select exists (
    select 1 from public.library_requests r
    where r.id = _request_id and r.requested_by = _user_id and r.status in ('draft', 'requested')
  )
$$;

-- Claude arbeitet mit der Anmeldung eines Mitglieds. Entscheiden, Prüfen und
-- Veröffentlichen sollen trotzdem nur Menschen.
create function public.called_by_application()
returns boolean
language sql stable set search_path to '' as $$
  select auth.jwt() ->> 'client_id' is not null
$$;

-- Bände und Tafeln, deren Antrag noch nicht veröffentlicht ist, soweit das
-- Mitglied nicht beteiligt ist. Ohne Kennung (Gäste) alle.
create function public.library_hidden(_user_id uuid)
returns text[]
language sql stable security definer set search_path to 'public' as $$
  select coalesce(array_agg(verborgen), '{}')
  from public.library_requests r
  cross join lateral unnest(array_remove(array[r.presentation_id, r.plate_id], null)) as verborgen
  where r.status <> 'published'
    and not coalesce(_user_id in (r.requested_by, r.second_reader), false)
    and not coalesce(public.has_permission(_user_id, 'library.requests') or public.has_permission(_user_id, 'library.manage'), false)
$$;

revoke execute on function public.sees_library_request(uuid, uuid), public.reviews_library_request(uuid, uuid),
  public.edits_library_request(uuid, uuid), public.called_by_application(), public.library_hidden(uuid) from public, anon;
grant execute on function public.sees_library_request(uuid, uuid), public.reviews_library_request(uuid, uuid),
  public.edits_library_request(uuid, uuid), public.called_by_application(), public.library_hidden(uuid) to authenticated, service_role;

alter table public.library_requests enable row level security;
alter table public.library_request_files enable row level security;
alter table public.library_request_questions enable row level security;
alter table public.library_request_books enable row level security;
alter table public.library_request_notes enable row level security;

create policy "Library requests: read as involved" on public.library_requests for select to authenticated
  using ((select public.library_reader(auth.uid())) and (
    requested_by = (select auth.uid()) or second_reader = (select auth.uid())
    or (status <> 'draft' and (select public.has_permission(auth.uid(), 'library.requests')))));
create policy "Library requests: start own" on public.library_requests for insert to authenticated
  with check ((select public.library_reader(auth.uid())) and requested_by = (select auth.uid()));
create policy "Library requests: change own until approved" on public.library_requests for update to authenticated
  using (requested_by = (select auth.uid()) and status in ('draft', 'requested'))
  with check (requested_by = (select auth.uid()) and status in ('draft', 'requested'));
create policy "Library requests: withdraw own until approved" on public.library_requests for delete to authenticated
  using (requested_by = (select auth.uid()) and status in ('draft', 'requested'));

-- Wer gegenliest, sieht nur Dateien an Anmerkungen; die übrigen sind für die Werkstatt.
create policy "Library requests: read files" on public.library_request_files for select to authenticated
  using (public.sees_library_request((select auth.uid()), request_id)
    and (note_id is not null or not exists (
      select 1 from public.library_requests r where r.id = request_id and r.second_reader = (select auth.uid())
        and r.requested_by is distinct from (select auth.uid()))
      or (select public.has_permission(auth.uid(), 'library.requests'))));
create policy "Library requests: add files" on public.library_request_files for insert to authenticated
  with check (created_by = (select auth.uid())
    and path like (select auth.uid())::text || '/' || request_id::text || '/%'
    and case when note_id is null then public.edits_library_request((select auth.uid()), request_id)
      else public.reviews_library_request((select auth.uid()), request_id)
        and exists (select 1 from public.library_request_notes n where n.id = note_id and n.request_id = library_request_files.request_id) end);
create policy "Library requests: change own files" on public.library_request_files for update to authenticated
  using (created_by = (select auth.uid()) and public.edits_library_request((select auth.uid()), request_id))
  with check (created_by = (select auth.uid()) and public.edits_library_request((select auth.uid()), request_id));
create policy "Library requests: remove own files" on public.library_request_files for delete to authenticated
  using (created_by = (select auth.uid()) and public.edits_library_request((select auth.uid()), request_id));

create policy "Library requests: read questions" on public.library_request_questions for select to authenticated
  using (public.sees_library_request((select auth.uid()), request_id));
create policy "Library requests: read books" on public.library_request_books for select to authenticated
  using (public.sees_library_request((select auth.uid()), request_id));

create policy "Library requests: read notes" on public.library_request_notes for select to authenticated
  using (public.sees_library_request((select auth.uid()), request_id));
create policy "Library requests: write notes" on public.library_request_notes for insert to authenticated
  with check (author = (select auth.uid()) and public.reviews_library_request((select auth.uid()), request_id));
create policy "Library requests: remove own open notes" on public.library_request_notes for delete to authenticated
  using (author = (select auth.uid()) and reply is null and public.reviews_library_request((select auth.uid()), request_id));

-- Spaltenweise: Stand, Einschätzung, Kurzname und Antworten setzen nur die Funktionen unten.
revoke all on public.library_requests, public.library_request_files, public.library_request_questions,
  public.library_request_books, public.library_request_notes from public, anon, authenticated;
grant select, delete on public.library_requests to authenticated;
grant insert (kind) on public.library_requests to authenticated;
grant update (title, question, period, source_ids, wanted_sources, links, models, note, measures, belongs_to, step)
  on public.library_requests to authenticated;
grant select, delete on public.library_request_files, public.library_request_notes to authenticated;
grant insert (request_id, note_id, path, name, size, is_image, origin, people) on public.library_request_files to authenticated;
grant update (origin, people) on public.library_request_files to authenticated;
grant insert (request_id, chapter, passage, body) on public.library_request_notes to authenticated;
grant select on public.library_request_questions, public.library_request_books to authenticated;
grant all on public.library_requests, public.library_request_files, public.library_request_questions,
  public.library_request_books, public.library_request_notes to service_role;

-- ── Dateien ─────────────────────────────────────────────────────────────────

-- Pfad: <Mitglied>/<Antrag>/<Kennung>_<Dateiname>
insert into storage.buckets (id, name, public, file_size_limit) values
  ('library-requests', 'library-requests', false, 52428800)
on conflict (id) do nothing;

create policy "Library requests: read involved files" on storage.objects for select to authenticated
  using (bucket_id = 'library-requests' and (
    (storage.foldername(name))[1] = (select auth.uid())::text
    or exists (select 1 from public.library_request_files f where f.path = objects.name)));
create policy "Library requests: upload into own folder" on storage.objects for insert to authenticated
  with check (bucket_id = 'library-requests' and (select public.library_reader(auth.uid()))
    and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "Library requests: delete from own folder" on storage.objects for delete to authenticated
  using (bucket_id = 'library-requests' and (storage.foldername(name))[1] = (select auth.uid())::text);

-- ── Ablauf ──────────────────────────────────────────────────────────────────

create function public.library_requests_stamp()
returns trigger
language plpgsql set search_path to 'public' as $$
begin
  new.updated_at := now();
  if tg_op = 'INSERT' or new.status <> old.status then
    new.dates := new.dates || jsonb_build_object(new.status, now());
  end if;
  return new;
end;
$$;
create trigger library_requests_stamp before insert or update on public.library_requests
  for each row execute function public.library_requests_stamp();

-- Ein Kapitel mit neuer Anmerkung passt nicht mehr, auch nicht für den, der es vorher gelesen hat.
create function public.library_request_note_added()
returns trigger
language plpgsql security definer set search_path to 'public' as $$
begin
  update public.library_requests
    set passed = array_remove(passed, new.chapter), second_passed = array_remove(second_passed, new.chapter)
    where id = new.request_id and new.chapter is not null;
  return null;
end;
$$;
create trigger library_request_note_added after insert on public.library_request_notes
  for each row execute function public.library_request_note_added();

-- Die Geräte merken sich Listen, bis deren Stand sich ändert. Wird ein Band
-- sichtbar, ändert sich an seinen Zeilen nichts, wohl aber daran, wer sie bekommt.
create function public.library_visibility_changed()
returns trigger
language plpgsql security definer set search_path to 'public' as $$
begin
  if (num_nonnulls(new.presentation_id, new.plate_id) > 0 and (new.status = 'published') <> (old.status = 'published'))
    or (new.presentation_id, new.plate_id, new.second_reader) is distinct from (old.presentation_id, old.plate_id, old.second_reader) then
    update public.library_list_versions set version = pg_current_xact_id()::text;
  end if;
  return null;
end;
$$;
create trigger library_visibility_changed after update on public.library_requests
  for each row execute function public.library_visibility_changed();

create function public.library_request_tell(_to uuid[], _type text, _title text, _body text, _request_id uuid)
returns void
language sql security definer set search_path to 'public' as $$
  insert into public.notifications (user_id, actor_id, type, title, body, link, entity_type, entity_id)
  select distinct p.id, auth.uid(), _type, _title, _body, '/intern/bibliothek/werkstatt/' || _request_id, 'library_request', _request_id
  from public.profiles p
  where p.id = any (_to) and coalesce(p.is_active, true)
    -- Was Claude tut, geschieht mit dem Konto eines Mitglieds; auch das soll davon erfahren.
    and (p.id is distinct from auth.uid() or public.called_by_application())
$$;

create function public.library_request_chapters(_presentation_id text)
returns smallint[]
language sql stable security definer set search_path to 'public' as $$
  select coalesce(array_agg(k.chapter order by k.chapter), '{}') from public.library_chapters k
  where k.presentation_id = _presentation_id and k.status = 'ready'
$$;

create function public.library_request_move(_id uuid, _to text, _note text default null, _reader uuid default null)
returns void
language plpgsql security definer set search_path to 'public' as $$
declare
  _ich uuid := auth.uid();
  _r public.library_requests;
  _leitet boolean := public.has_permission(_ich, 'library.requests');
  _eigen boolean;
  _weg text;
  _darf boolean;
  _offen integer;
  _notiz text := nullif(trim(coalesce(_note, '')), '');
  _name text;
  _was text;
begin
  select * into _r from public.library_requests where id = _id for update;
  if not found or not public.sees_library_request(_ich, _id) then
    raise exception 'Diesen Antrag gibt es nicht.';
  end if;
  _eigen := _r.requested_by = _ich or (_r.requested_by is null and _leitet);
  _weg := _r.status || '>' || _to;
  _darf := case
    when _weg in ('draft>requested', 'review>revising', 'second_reading>review', 'approved>published')
      or (_r.kind = 'book' and _weg = 'review>second_reading') or (_r.kind = 'model' and _weg = 'review>published') then _eigen
    when _weg in ('second_reading>revising', 'second_reading>approved') then _r.second_reader = _ich
    when _weg in ('requested>waiting', 'requested>postponed', 'requested>declined', 'postponed>waiting', 'postponed>declined',
      'waiting>postponed', 'waiting>building', 'building>review', 'revising>review') then _leitet
    end;
  if _darf is null then
    raise exception 'Von hier geht es so nicht weiter. Lade die Seite neu.';
  end if;
  if not coalesce(_darf, false) then
    raise exception 'Das darfst du bei diesem Antrag nicht.';
  end if;
  if public.called_by_application() and _weg not in ('waiting>building', 'building>review', 'revising>review') then
    raise exception 'Das entscheidet ein Mensch im Mitgliederbereich.';
  end if;

  select count(*) into _offen from public.library_request_notes where request_id = _id and reply is null;
  if _to = 'requested' and trim(_r.title) = '' then
    raise exception 'Es fehlt noch, worum es gehen soll.';
  elsif _to in ('postponed', 'declined') and _notiz is null then
    raise exception 'Schreib einen Satz dazu, warum.';
  elsif _to = 'building' and _r.kind = 'book' and exists (
    select 1 from public.library_requests where kind = 'book' and status in ('building', 'revising') and id <> _id) then
    raise exception 'Es ist schon ein Buch in Arbeit. Wir bauen eines nach dem anderen.';
  elsif _weg = 'building>review' and (case _r.kind
    when 'book' then cardinality(public.library_request_chapters(_r.presentation_id)) = 0
    else not exists (select 1 from public.library_plates where id = _r.plate_id) end) then
    raise exception 'In der Bibliothek liegt dazu noch nichts zum Prüfen.';
  elsif _weg = 'revising>review' and _offen > 0 then
    raise exception 'Es sind noch % Anmerkungen ohne Antwort.', _offen;
  elsif _to = 'revising' then
    if _notiz is not null then
      insert into public.library_request_notes (request_id, body, author) values (_id, _notiz, _ich);
    elsif _offen = 0 then
      raise exception 'Es gibt keine Anmerkung zum Abschicken.';
    end if;
  elsif _to in ('second_reading', 'approved', 'published') and _offen > 0 then
    raise exception 'Erst müssen die offenen Anmerkungen abgeschickt oder gelöscht sein.';
  end if;
  if _to in ('second_reading', 'approved') and not (
    public.library_request_chapters(_r.presentation_id) <@ case _to when 'approved' then _r.second_passed else _r.passed end) then
    raise exception 'Es sind noch nicht alle Kapitel gelesen.';
  end if;
  if _to = 'second_reading' and (_reader is null or _reader = _ich or _reader is not distinct from _r.requested_by
    or not public.library_reader(_reader)
    or not exists (select 1 from public.profiles where id = _reader and coalesce(is_active, true))) then
    raise exception 'Wähle ein anderes Mitglied zum Gegenlesen.';
  end if;

  update public.library_requests set
    status = _to,
    step = 0,
    worked_at = null,
    decision_note = case when _to in ('postponed', 'declined') then _notiz when _to = 'waiting' then null else decision_note end,
    -- Wer neu gegenliest, beginnt von vorn.
    second_passed = case when _to = 'second_reading' and _reader is distinct from second_reader then '{}' else second_passed end,
    second_reader = case when _to = 'second_reading' then _reader else second_reader end
  where id = _id;

  select coalesce(nullif(trim(display_name), ''), 'Ein Mitglied') into _name from public.profiles where id = _ich;
  _was := case _r.kind when 'book' then 'Dein Buch' else 'Dein 3D-Objekt' end;
  case _to
    when 'requested' then
      perform public.library_request_tell(array(
        select ur.user_id from public.user_roles ur where public.has_permission(ur.user_id, 'library.requests')),
        'library_requested', _name || case _r.kind when 'book' then ' beantragt ein Buch' else ' wünscht sich ein 3D-Objekt' end, _r.title, _id);
    when 'waiting' then
      perform public.library_request_tell(array[_r.requested_by], 'library_decided', _was || ' ist freigegeben', _r.title, _id);
    when 'postponed' then
      perform public.library_request_tell(array[_r.requested_by], 'library_decided', _was || ' ist zurückgestellt', _r.title || ': ' || _notiz, _id);
    when 'declined' then
      perform public.library_request_tell(array[_r.requested_by], 'library_decided', 'Dein Antrag ist nicht angenommen', _r.title || ': ' || _notiz, _id);
    when 'review' then
      if _r.status <> 'second_reading' then
        perform public.library_request_tell(array[_r.requested_by], 'library_review',
          _was || case _r.status when 'revising' then ' ist überarbeitet' else ' ist zum Prüfen da' end, _r.title, _id);
      end if;
    when 'second_reading' then
      perform public.library_request_tell(array[_reader], 'library_second_reading', _name || ' bittet dich ums Gegenlesen', _r.title, _id);
    when 'approved' then
      perform public.library_request_tell(array[_r.requested_by], 'library_approved', _name || ' gibt dein Buch frei', _r.title, _id);
    else null;
  end case;
end;
$$;

-- Merkt ein Kapitel als gelesen oder nimmt das zurück.
create function public.library_request_pass(_id uuid, _chapter smallint, _passes boolean)
returns void
language plpgsql security definer set search_path to 'public' as $$
begin
  if public.called_by_application() or not public.reviews_library_request(auth.uid(), _id) then
    raise exception 'Das Buch liegt gerade nicht bei dir zum Lesen.';
  end if;
  if _passes and exists (select 1 from public.library_request_notes where request_id = _id and chapter = _chapter and reply is null) then
    raise exception 'Zu diesem Kapitel gibt es noch eine offene Anmerkung.';
  end if;
  update public.library_requests set
    passed = case when status = 'review' then array_remove(passed, _chapter) || case when _passes then array[_chapter] else '{}' end else passed end,
    second_passed = case when status = 'second_reading' then array_remove(second_passed, _chapter) || case when _passes then array[_chapter] else '{}' end else second_passed end
  where id = _id;
end;
$$;

create function public.library_request_answer(_question_id uuid, _answer text)
returns void
language plpgsql security definer set search_path to 'public' as $$
begin
  update public.library_request_questions q set answer = trim(_answer), answered_at = now()
  from public.library_requests r
  where q.id = _question_id and r.id = q.request_id and r.requested_by = auth.uid() and q.answer is null;
  if not found then
    raise exception 'Diese Frage ist schon beantwortet oder nicht an dich gerichtet.';
  end if;
end;
$$;

-- Ein Buch zu besorgen übernimmt der Antragsteller oder gibt es wieder ab.
create function public.library_request_take_book(_book_id uuid, _take boolean)
returns void
language plpgsql security definer set search_path to 'public' as $$
begin
  update public.library_request_books b set taken_by = case when _take then auth.uid() end
  from public.library_requests r
  where b.id = _book_id and r.id = b.request_id and r.requested_by = auth.uid();
  if not found then
    raise exception 'Dieses Buch gehört nicht zu deinem Antrag.';
  end if;
end;
$$;

-- ── Werkstatt ───────────────────────────────────────────────────────────────

create function public.library_request_require_workshop(_id uuid, _stages text[])
returns public.library_requests
language plpgsql stable security definer set search_path to 'public' as $$
declare
  _r public.library_requests;
begin
  if not public.has_permission(auth.uid(), 'library.requests') then
    raise exception 'Dafür braucht es das Recht „Bücherwünsche freigeben“.';
  end if;
  select * into _r from public.library_requests where id = _id and status <> 'draft';
  if not found then
    raise exception 'Diesen Antrag gibt es nicht.';
  end if;
  if _r.status <> all (_stages) then
    raise exception 'Das geht im Stand „%“ nicht.', _r.status;
  end if;
  return _r;
end;
$$;

create function public.library_request_assess(_id uuid, _text text)
returns void
language plpgsql security definer set search_path to 'public' as $$
begin
  perform public.library_request_require_workshop(_id, '{requested,postponed,waiting}');
  update public.library_requests set assessment = nullif(trim(_text), '') where id = _id;
end;
$$;

create function public.library_request_ask(_id uuid, _question text)
returns void
language plpgsql security definer set search_path to 'public' as $$
declare
  _r public.library_requests := public.library_request_require_workshop(_id, '{requested,waiting,building,revising}');
begin
  if (select count(*) from public.library_request_questions where request_id = _id and answer is null) >= 3 then
    raise exception 'Drei Fragen sind noch offen. Warte erst auf die Antworten.';
  end if;
  insert into public.library_request_questions (request_id, question) values (_id, trim(_question));
  perform public.library_request_tell(array[_r.requested_by], 'library_question', 'Wir haben eine Frage zu deinem Antrag', _r.title, _id);
end;
$$;

create function public.library_request_need_book(_id uuid, _title text, _reason text)
returns void
language plpgsql security definer set search_path to 'public' as $$
begin
  perform public.library_request_require_workshop(_id, '{requested,waiting,building,revising}');
  insert into public.library_request_books (request_id, title, reason)
  select _id, trim(_title), trim(coalesce(_reason, ''))
  where not exists (select 1 from public.library_request_books where request_id = _id and lower(title) = lower(trim(_title)));
end;
$$;

create function public.library_request_reply(_note_id uuid, _reply text)
returns void
language plpgsql security definer set search_path to 'public' as $$
begin
  perform public.library_request_require_workshop((select request_id from public.library_request_notes where id = _note_id), '{revising}');
  update public.library_request_notes set reply = coalesce(nullif(trim(_reply), ''), 'Eingearbeitet.'), replied_at = now() where id = _note_id;
end;
$$;

-- Jedes Wecken startet einen eigenen Lauf. Daran erkennt er, ob schon einer
-- am selben Buch sitzt.
create function public.library_request_work(_id uuid, _working boolean)
returns void
language plpgsql security definer set search_path to 'public' as $$
begin
  perform public.library_request_require_workshop(_id, '{building,revising}');
  update public.library_requests set worked_at = case when _working then now() end where id = _id;
end;
$$;

-- Hält fest, welcher Band oder welche Tafel zum Antrag gehört. Nur, was es noch
-- nicht gibt: Sonst verschwände ein Band aus dem Regal, den längst alle lesen.
create function public.library_request_link(_id uuid, _target text)
returns void
language plpgsql security definer set search_path to 'public' as $$
declare
  _r public.library_requests := public.library_request_require_workshop(_id, '{waiting,building}');
begin
  if _target in (_r.presentation_id, _r.plate_id) then return; end if;
  if exists (select 1 from public.library_presentations where id = _target) or exists (select 1 from public.library_plates where id = _target) then
    raise exception '„%“ steht schon in der Bibliothek. Nimm eine neue Kennung.', _target;
  end if;
  if coalesce(_r.presentation_id, _r.plate_id) is not null and (
    exists (select 1 from public.library_presentations where id = _r.presentation_id) or exists (select 1 from public.library_plates where id = _r.plate_id)) then
    raise exception 'Zu diesem Antrag ist schon „%“ eingelesen.', coalesce(_r.presentation_id, _r.plate_id);
  end if;
  update public.library_requests set
    presentation_id = case when kind = 'book' then _target end, plate_id = case when kind = 'model' then _target end
  where id = _id;
end;
$$;

-- Was alle Mitglieder über die Anträge wissen dürfen. Fragen, Dateien und
-- Notizen bleiben bei den Beteiligten.
create function public.library_request_list()
returns table (id uuid, kind text, title text, period text, status text, step smallint, requested_by uuid, requester_name text,
  second_reader uuid, reader_name text, presentation_id text, plate_id text, dates jsonb,
  chapters_done integer, chapters_total integer, chapters_passed integer, open_question boolean, involved boolean)
language sql stable security definer set search_path to 'public' as $$
  with ich as (select auth.uid() as id, public.library_reader(auth.uid()) as liest, public.has_permission(auth.uid(), 'library.requests') as leitet)
  select r.id, r.kind, r.title, r.period, r.status, r.step, r.requested_by, a.display_name, r.second_reader, g.display_name,
    case when b.beteiligt or r.status = 'published' then r.presentation_id end,
    case when b.beteiligt or r.status = 'published' then r.plate_id end,
    r.dates, cardinality(k.da),
    greatest(cardinality(k.da), coalesce((select jsonb_array_length(d.chapters) from public.library_presentations d
      where d.id = r.presentation_id and jsonb_typeof(d.chapters) = 'array'), 0), 1),
    cardinality(array(select unnest(k.da) intersect select unnest(r.passed))),
    b.beteiligt and exists (select 1 from public.library_request_questions q where q.request_id = r.id and q.answer is null),
    b.beteiligt
  from ich
  join public.library_requests r on ich.liest
  cross join lateral (select coalesce(ich.id in (r.requested_by, r.second_reader), false) or ich.leitet as beteiligt) b
  cross join lateral (select public.library_request_chapters(r.presentation_id) as da) k
  left join public.profiles a on a.id = r.requested_by
  left join public.profiles g on g.id = r.second_reader
  where r.requested_by = ich.id or (r.status <> 'draft' and (b.beteiligt or r.status <> 'declined'))
  order by r.updated_at desc
$$;

revoke execute on function public.library_requests_stamp(), public.library_request_note_added(), public.library_visibility_changed(),
  public.library_request_tell(uuid[], text, text, text, uuid), public.library_request_chapters(text),
  public.library_request_require_workshop(uuid, text[]) from public, anon, authenticated;
revoke execute on function public.library_request_move(uuid, text, text, uuid), public.library_request_pass(uuid, smallint, boolean),
  public.library_request_answer(uuid, text), public.library_request_take_book(uuid, boolean), public.library_request_assess(uuid, text),
  public.library_request_ask(uuid, text), public.library_request_need_book(uuid, text, text), public.library_request_reply(uuid, text),
  public.library_request_link(uuid, text), public.library_request_work(uuid, boolean), public.library_request_list() from public, anon;
grant execute on function public.library_request_move(uuid, text, text, uuid), public.library_request_pass(uuid, smallint, boolean),
  public.library_request_answer(uuid, text), public.library_request_take_book(uuid, boolean), public.library_request_assess(uuid, text),
  public.library_request_ask(uuid, text), public.library_request_need_book(uuid, text, text), public.library_request_reply(uuid, text),
  public.library_request_link(uuid, text), public.library_request_work(uuid, boolean), public.library_request_list() to authenticated, service_role;

-- ── Unveröffentlichte Bände ─────────────────────────────────────────────────

-- Karten, Themen und Bilder tragen den Kurznamen ihres Bandes vorn in der Kennung.
alter policy "Library: read" on public.library_presentations
  using ((select public.library_reader(auth.uid())) and id <> all ((select public.library_hidden(auth.uid()))::text[]));
alter policy "Library: read" on public.library_cards
  using ((select public.library_reader(auth.uid())) and presentation_id <> all ((select public.library_hidden(auth.uid()))::text[]));
alter policy "Library: read" on public.library_topics
  using ((select public.library_reader(auth.uid())) and presentation_id <> all ((select public.library_hidden(auth.uid()))::text[]));
alter policy "Library: read" on public.library_chapters
  using (status = 'ready' and (select public.library_reader(auth.uid())) and presentation_id <> all ((select public.library_hidden(auth.uid()))::text[]));
alter policy "Library: read" on public.library_plates
  using ((select public.library_reader(auth.uid())) and presentation_id <> all ((select public.library_hidden(auth.uid()))::text[])
    and id <> all ((select public.library_hidden(auth.uid()))::text[]));
alter policy "Library: read" on public.library_findings
  using ((select public.library_reader(auth.uid())) and split_part(card_id, '-', 1) <> all ((select public.library_hidden(auth.uid()))::text[]));
alter policy "Library: read" on public.library_images
  using ((select public.library_reader(auth.uid())) and split_part(path, '/', 1) <> all ((select public.library_hidden(auth.uid()))::text[]));
alter policy "Library: read" on public.library_search_docs
  using ((select public.library_reader(auth.uid())) and (kind = 'source' or (
    split_part(id, '-', 1) <> all ((select public.library_hidden(auth.uid()))::text[]) and id <> all ((select public.library_hidden(auth.uid()))::text[]))));

-- Gäste lesen an den Regeln oben vorbei und bekommen dasselbe Verbot hier.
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
  verborgen text[] := public.library_hidden(null);
begin
  if freigabe.id is null then
    raise exception 'Dieser Freigabelink gilt nicht mehr.';
  end if;

  case _part
    when 'presentations' then
      select jsonb_agg(to_jsonb(d) || jsonb_build_object('body', public.library_without_work_notes(d.body))
                       order by d.sort_order, d.id) into ergebnis
      from public.library_presentations d where (band is null or d.id = band) and d.id <> all (verborgen);

    when 'pages' then
      select jsonb_agg(to_jsonb(s) order by s.sort_order, s.title, s.slug) into ergebnis
      from public.library_pages s;

    when 'cards' then
      select jsonb_agg(to_jsonb(c) - 'body' order by c.id) into ergebnis
      from public.library_cards c
      where (band is null or c.presentation_id = band) and (_filter is null or c.presentation_id = _filter)
        and c.presentation_id <> all (verborgen);

    when 'topics' then
      select jsonb_agg(to_jsonb(t) || jsonb_build_object('body', public.library_without_worklist(t.body))
                       order by t.chapter, t.sort_order, t.title, t.id) into ergebnis
      from public.library_topics t where (band is null or t.presentation_id = band) and t.presentation_id <> all (verborgen);

    when 'chapters' then
      -- Die Liste der gesperrten Bilder verriete, was es außerdem gibt.
      select jsonb_agg((to_jsonb(k) - 'rights' - 'rights_status') || jsonb_build_object('data', k.data - 'nur_intern')
                       order by k.presentation_id, k.chapter) into ergebnis
      from public.library_chapters k
      where k.status = 'ready' and not coalesce(k.rights ~* 'nicht für gäste', false)
        and (band is null or k.presentation_id = band) and k.presentation_id <> all (verborgen);

    when 'card' then
      select jsonb_build_object(
               'karte', to_jsonb(c),
               'fundstellen', coalesce((select jsonb_agg(to_jsonb(f) order by f.position)
                                        from public.library_findings f where f.card_id = c.id), '[]'))
      into ergebnis
      from public.library_cards c where c.id = _filter and (band is null or c.presentation_id = band)
        and c.presentation_id <> all (verborgen);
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
      from public.library_plates p where (band is null or p.presentation_id = band)
        and p.presentation_id <> all (verborgen) and p.id <> all (verborgen);

    when 'references' then
      select jsonb_agg(jsonb_build_object(
               'card_id', f.card_id, 'source_id', f.source_id, 'plate_id', f.plate_id,
               'page', f.page, 'pointer_image', f.pointer_image, 'page_image', f.page_image) order by f.id) into ergebnis
      from public.library_findings f
      join public.library_cards c on c.id = f.card_id
      where (band is null or c.presentation_id = band) and c.presentation_id <> all (verborgen);

    when 'images' then
      select jsonb_agg(jsonb_build_object('path', b.path, 'width', b.width, 'height', b.height) order by b.path) into ergebnis
      from public.library_images b
      where b.path in (select public.library_share_images(band, freigabe.free_images_only))
        and split_part(b.path, '/', 1) <> all (verborgen);

    when 'search' then
      select jsonb_agg(to_jsonb(t) order by t.nr) into ergebnis
      from public.library_search_in(_filter, band)
           with ordinality as t(kind, id, presentation_id, title, summary, rank, nr)
      where t.id <> all (verborgen) and (t.presentation_id is null or t.presentation_id <> all (verborgen));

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
      and b.path in (select public.library_share_images(freigabe.presentation_id, freigabe.free_images_only))
      and split_part(b.path, '/', 1) <> all (public.library_hidden(null));
end;
$$;
