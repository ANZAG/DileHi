-- Versammlungen: Eröffnen, Schließen und Protokoll; dazu die Stimme, die ein
-- Mitglied selbst weitergibt.
--
-- Nur Ergänzungen: Bestehende Abstimmungen, Einladungen und Termine bleiben
-- unverändert.

-- Kandidaten einer Personenwahl stehen oft erst in der Versammlung fest. Die
-- Wahl ist deshalb auch ohne Kandidaten vollständig vorbereitet.
alter table public.elections add column is_person_vote boolean not null default false;

-- Zu welcher Versammlung ein Thema und eine Einladung gehören. Der Titel
-- genügt dafür nicht: Eine Mitgliederversammlung gibt es jedes Jahr.
alter table public.election_groups add column event_id uuid references public.events(id) on delete set null;
create unique index election_groups_event_id_key on public.election_groups (event_id) where event_id is not null;
alter table public.announcements add column event_id uuid references public.events(id) on delete set null;
create index announcements_event_id_idx on public.announcements (event_id) where event_id is not null;

-- ── Verlauf und Protokoll ──────────────────────────────────────────────────

create table public.assemblies (
  event_id uuid primary key references public.events(id) on delete cascade,
  opened_at timestamptz not null default now(),
  closed_at timestamptz,
  minute_taker uuid references public.profiles(id) on delete set null,
  signed_at timestamptz,
  -- Der Name bleibt auch dann im Protokoll, wenn es das Konto nicht mehr gibt.
  signed_name text,
  -- Das Protokoll im Wortlaut der Unterschrift. Was später an Stimmrechten
  -- oder Abstimmungen geändert wird, ändert es nicht mehr.
  record jsonb,
  created_at timestamptz not null default now(),
  constraint assemblies_closed_after_opened check (closed_at is null or closed_at >= opened_at),
  constraint assemblies_signed_complete check (
    (signed_at is null) = (record is null) and (signed_at is null or closed_at is not null)
  )
);

comment on table public.assemblies is
  'Eröffnete Versammlungen. Geschrieben wird nur über die Funktionen assembly_*.';

-- Was der Protokollant zu einem Punkt der Tagesordnung schreibt.
create table public.assembly_notes (
  event_id uuid not null references public.assemblies(event_id) on delete cascade,
  item text not null check (length(item) between 1 and 500),
  body text not null,
  updated_at timestamptz not null default now(),
  primary key (event_id, item)
);

alter table public.assemblies enable row level security;
alter table public.assembly_notes enable row level security;

create policy "Members can view assemblies" on public.assemblies
  for select to authenticated using ((select public.is_member(auth.uid())));

-- Solange das Protokoll nicht unterschrieben ist, liest es nur, wer es schreibt.
create policy "Minute taker reads notes" on public.assembly_notes
  for select to authenticated
  using (exists (
    select 1 from public.assemblies a
    where a.event_id = assembly_notes.event_id and a.minute_taker = (select auth.uid())
  ));
create policy "Minute taker adds notes" on public.assembly_notes
  for insert to authenticated
  with check (exists (
    select 1 from public.assemblies a
    where a.event_id = assembly_notes.event_id and a.minute_taker = (select auth.uid()) and a.signed_at is null
  ));
create policy "Minute taker changes notes" on public.assembly_notes
  for update to authenticated
  using (exists (
    select 1 from public.assemblies a
    where a.event_id = assembly_notes.event_id and a.minute_taker = (select auth.uid()) and a.signed_at is null
  ));

revoke all on public.assemblies, public.assembly_notes from anon, authenticated;
grant select on public.assemblies to authenticated;
grant select, insert, update on public.assembly_notes to authenticated;
grant select, insert, update, delete on public.assemblies, public.assembly_notes to service_role;

create function public.assembly_open(_event_id uuid)
returns void
language plpgsql security definer set search_path to 'public'
as $$
begin
  if not public.has_permission(auth.uid(), 'elections.manage') then
    raise exception 'Nur der Vorstand eröffnet eine Versammlung.';
  end if;
  insert into public.assemblies (event_id) values (_event_id) on conflict (event_id) do nothing;
end;
$$;

create function public.assembly_set_closed(_event_id uuid, _closed boolean)
returns void
language plpgsql security definer set search_path to 'public'
as $$
begin
  if not public.has_permission(auth.uid(), 'elections.manage') then
    raise exception 'Nur der Vorstand schließt eine Versammlung.';
  end if;
  if _closed and exists (
    select 1 from public.elections e join public.election_groups g on g.id = e.group_id
    where g.event_id = _event_id and e.status = 'active'
  ) then
    raise exception 'Eine Abstimmung läuft noch. Bitte schließ sie zuerst.';
  end if;
  update public.assemblies
     set closed_at = case when _closed then coalesce(closed_at, now()) end
   where event_id = _event_id and signed_at is null;
  if not found then
    raise exception 'Das Protokoll ist schon unterschrieben.';
  end if;
  -- Mit der Versammlung ist auch ihr Thema abgeschlossen: An den Stimmrechten
  -- lässt sich danach nichts mehr ändern.
  update public.election_groups
     set status = case when _closed then 'closed' else 'open' end, closed_at = case when _closed then now() end
   where event_id = _event_id;
end;
$$;

create function public.assembly_set_minute_taker(_event_id uuid, _user_id uuid default null)
returns void
language plpgsql security definer set search_path to 'public'
as $$
begin
  if not public.has_permission(auth.uid(), 'elections.manage') then
    raise exception 'Nur der Vorstand trägt den Protokollanten ein.';
  end if;
  if _user_id is not null and not public.is_member(_user_id) then
    raise exception 'Das Protokoll schreibt ein Mitglied.';
  end if;
  update public.assemblies set minute_taker = _user_id
   where event_id = _event_id and signed_at is null;
  if not found then
    raise exception 'Das Protokoll ist schon unterschrieben.';
  end if;
  if _user_id is not null and _user_id is distinct from auth.uid() then
    insert into public.notifications (user_id, actor_id, type, title, body, link, entity_type, entity_id)
    select _user_id, auth.uid(), 'assembly', 'Du schreibst das Protokoll', e.title,
           '/intern/versammlungen?protokoll=' || e.id, 'event', e.id
      from public.events e where e.id = _event_id;
  end if;
end;
$$;

-- Der Knopf wird in der Versammlung leicht zu spät gedrückt; die Uhrzeit im
-- Protokoll muss trotzdem stimmen.
create function public.assembly_correct_times(_event_id uuid, _opened_at timestamptz, _closed_at timestamptz default null)
returns void
language plpgsql security definer set search_path to 'public'
as $$
begin
  if _closed_at < _opened_at then
    raise exception 'Das Ende liegt vor dem Beginn.';
  end if;
  update public.assemblies
     set opened_at = _opened_at, closed_at = case when closed_at is not null then coalesce(_closed_at, closed_at) end
   where event_id = _event_id and minute_taker = auth.uid() and signed_at is null;
  if not found then
    raise exception 'Die Zeiten ändert nur, wer das Protokoll schreibt, und nur vor der Unterschrift.';
  end if;
end;
$$;

-- Mit _record unterschreiben, ohne noch einmal öffnen.
create function public.assembly_sign(_event_id uuid, _record jsonb default null)
returns void
language plpgsql security definer set search_path to 'public'
as $$
begin
  if _record is not null and (jsonb_typeof(_record) <> 'object' or jsonb_typeof(_record->'items') is distinct from 'array') then
    raise exception 'Das Protokoll ist unvollständig.';
  end if;
  update public.assemblies
     set signed_at = case when _record is not null then now() end,
         signed_name = case when _record is not null then (select p.display_name from public.profiles p where p.id = auth.uid()) end,
         record = _record
   where event_id = _event_id and minute_taker = auth.uid() and closed_at is not null;
  if not found then
    raise exception 'Unterschreiben kann nur, wer das Protokoll schreibt, und erst nach dem Ende der Versammlung.';
  end if;
end;
$$;

-- Ein Protokoll verschwindet nicht mit dem Termin im Kalender.
create function public.events_keep_minutes()
returns trigger
language plpgsql security definer set search_path to 'public'
as $$
begin
  if exists (select 1 from public.assemblies a where a.event_id = old.id and a.signed_at is not null)
     or exists (select 1 from public.assembly_notes n where n.event_id = old.id) then
    raise exception 'Zu dieser Versammlung gibt es ein Protokoll. Sie lässt sich nicht mehr löschen.';
  end if;
  return old;
end;
$$;
create trigger events_keep_minutes before delete on public.events
  for each row execute function public.events_keep_minutes();

-- ── Die eigene Stimme weitergeben ──────────────────────────────────────────
--
-- Vertretungen trug bisher nur ein, wer Abstimmungen verwaltet. Ein Mitglied
-- darf die eigene Stimme vor dem Beginn selbst übertragen oder zurückholen.

create function public.transfer_own_vote(_group_id uuid, _to uuid default null)
returns void
language plpgsql security definer set search_path to 'public'
as $$
declare
  -- So viele fremde Stimmen darf ein Mitglied höchstens übernehmen.
  _hoechstens constant integer := 3;
  _ich uuid := auth.uid();
  _bisher uuid;
  _termin uuid;
begin
  -- Die Sperre auf dem Thema reiht gleichzeitige Übertragungen auf.
  select g.event_id into _termin from public.election_groups g
   where g.id = _group_id and g.status <> 'closed' for update;
  if not found or not public.is_member(_ich) then
    raise exception 'Hier lässt sich keine Stimme übertragen.';
  end if;
  if _termin is null or exists (select 1 from public.assemblies a where a.event_id = _termin) then
    raise exception 'Die Versammlung hat begonnen. Vertretungen trägt jetzt der Vorstand ein.';
  end if;

  select gm.represented_by into _bisher from public.group_members gm
   where gm.group_id = _group_id and gm.user_id = _ich;
  if not found then
    raise exception 'Du bist hier nicht stimmberechtigt.';
  end if;
  if _bisher is not distinct from _to then
    return;
  end if;

  if _to is not null then
    if exists (select 1 from public.group_members gm where gm.group_id = _group_id and gm.represented_by = _ich) then
      raise exception 'Du stimmst schon für andere ab und kannst deine Stimme deshalb nicht weitergeben.';
    end if;
    if _to = _ich or not exists (
      select 1 from public.group_members gm where gm.group_id = _group_id and gm.user_id = _to and gm.vote_count > 0
    ) then
      raise exception 'Dieses Mitglied kann deine Stimme nicht übernehmen.';
    end if;
    if (select count(*) from public.group_members gm where gm.group_id = _group_id and gm.represented_by = _to) >= _hoechstens then
      raise exception 'Dieses Mitglied kann keine weitere Stimme übernehmen. Bitte wähle jemand anderen.';
    end if;
    update public.group_members set vote_count = vote_count + 1 where group_id = _group_id and user_id = _to;
  end if;
  if _bisher is not null then
    update public.group_members set vote_count = greatest(1, vote_count - 1) where group_id = _group_id and user_id = _bisher;
  end if;
  update public.group_members
     set represented_by = _to, vote_count = case when _to is null then 1 else 0 end
   where group_id = _group_id and user_id = _ich;
end;
$$;

revoke execute on function
  public.assembly_open(uuid),
  public.assembly_set_closed(uuid, boolean),
  public.assembly_set_minute_taker(uuid, uuid),
  public.assembly_correct_times(uuid, timestamptz, timestamptz),
  public.assembly_sign(uuid, jsonb),
  public.transfer_own_vote(uuid, uuid)
from public, anon;
grant execute on function
  public.assembly_open(uuid),
  public.assembly_set_closed(uuid, boolean),
  public.assembly_set_minute_taker(uuid, uuid),
  public.assembly_correct_times(uuid, timestamptz, timestamptz),
  public.assembly_sign(uuid, jsonb),
  public.transfer_own_vote(uuid, uuid)
to authenticated, service_role;
revoke execute on function public.events_keep_minutes() from public, anon, authenticated;
