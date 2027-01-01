-- Mitgliedsanträge zur Debatte stellen: Der Antrag bekommt ein Gespräch im
-- Forum und eine Abstimmung, die nach sieben Tagen endet.

alter table public.membership_applications
  add column election_id uuid references public.elections(id) on delete set null,
  add column thread_id uuid references public.forum_threads(id) on delete set null;

-- Ende einer befristeten Abstimmung. Ohne Angabe endet sie, wenn sie geschlossen wird.
alter table public.elections add column ends_at timestamptz;

create or replace function public.can_vote(_election_id uuid, _user_id uuid)
returns boolean
language sql stable security definer set search_path to 'public'
as $$
  select public.is_member(_user_id)
    and exists (
      select 1 from public.elections e
      where e.id = _election_id and e.status = 'active' and (e.ends_at is null or e.ends_at > now())
    )
    -- Wer andere vertritt, hat mehrere Stimmen und darf sie nacheinander abgeben.
    and (select count(*) from public.votes v where v.election_id = _election_id and v.voter_id = _user_id)
        < coalesce((
            select gm.vote_count
            from public.elections e
            join public.group_members gm on gm.group_id = e.group_id and gm.user_id = _user_id
            where e.id = _election_id
          ), 1)
$$;

create function public.open_application_debate(_application_id uuid, _introduction text default null)
returns void
language plpgsql security definer set search_path to 'public'
as $$
declare
  _sammelthema constant text := 'Aufnahme neuer Mitglieder';
  _ich uuid := auth.uid();
  _antrag public.membership_applications;
  _name text;
  _titel text;
  _vorstellung text := nullif(trim(coalesce(_introduction, '')), '');
  _rubrik uuid;
  _gespraech uuid;
  _gruppe uuid;
  _wahl uuid;
begin
  if not (public.has_permission(_ich, 'members.manage') and public.has_permission(_ich, 'elections.manage')) then
    raise exception 'Zur Debatte stellt Anträge nur, wer Mitglieder und Abstimmungen verwaltet.';
  end if;
  select * into _antrag from public.membership_applications where id = _application_id for update;
  if _antrag.id is null or _antrag.status <> 'pending' then
    raise exception 'Über diesen Antrag ist schon entschieden.';
  end if;
  if _antrag.election_id is not null then
    raise exception 'Dieser Antrag steht schon zur Debatte.';
  end if;
  _name := trim(_antrag.first_name || ' ' || _antrag.last_name);
  _titel := 'Aufnahme: ' || _name;

  select c.id into _rubrik from public.forum_categories c
   where not c.only_auto_threads and not c.is_event_room and c.status = 'aktiv'
   order by (c.slug = 'ankuendigungen') desc, c.sort_order limit 1;
  if _rubrik is not null then
    insert into public.forum_threads (category_id, title, slug, created_by)
    values (_rubrik, _titel,
            left(trim(both '-' from regexp_replace(
              translate(replace(lower(_titel), 'ß', 'ss'), 'äöüéèáàó', 'aoueeaao'), '[^a-z0-9]+', '-', 'g')), 80),
            _ich)
    returning id into _gespraech;
    -- Die Vorstellung ist reiner Text; im Forum steht HTML.
    insert into public.forum_posts (thread_id, created_by, body)
    values (_gespraech, _ich,
      coalesce('<p>' || replace(replace(replace(replace(_vorstellung, '&', '&amp;'), '<', '&lt;'), '>', '&gt;'), E'\n', '<br>') || '</p>', '')
      || '<p>Fragen und Bedenken gehören hierher. Abgestimmt wird unter „Abstimmungen“, sieben Tage lang.</p>');
  end if;

  select g.id into _gruppe from public.election_groups g
   where g.title = _sammelthema and g.status <> 'closed' order by g.created_at desc limit 1;
  if _gruppe is null then
    insert into public.election_groups (title, votes_per_member, created_by) values (_sammelthema, 1, _ich)
    returning id into _gruppe;
  end if;
  -- Seit der letzten Abstimmung können Mitglieder dazugekommen sein.
  insert into public.group_members (group_id, user_id, vote_count)
  select _gruppe, m.user_id, 1 from public.get_member_ids() m
  on conflict (group_id, user_id) do nothing;

  insert into public.elections (title, description, group_id, created_by, ends_at)
  values (_name || ' aufnehmen?', 'Alle Mitglieder stimmen sieben Tage lang ab, die einfache Mehrheit entscheidet.',
          _gruppe, _ich, now() + interval '7 days')
  returning id into _wahl;
  -- Ein Zeitstempel je Antwort hält die Reihenfolge fest.
  insert into public.candidates (election_id, name, created_at)
  select _wahl, a.name, now() + a.platz * interval '1 millisecond'
  from unnest(array['Ja', 'Nein', 'Enthaltung']) with ordinality as a(name, platz);
  update public.elections set status = 'active' where id = _wahl;

  update public.membership_applications set election_id = _wahl, thread_id = _gespraech where id = _application_id;

  insert into public.notifications (user_id, actor_id, type, title, body, link, entity_type, entity_id)
  select m.user_id, _ich, 'election', _name || ' möchte Mitglied werden', 'Du kannst sieben Tage lang abstimmen.',
         '/intern/abstimmungen', 'election', _wahl
  from public.get_member_ids() m where m.user_id <> _ich;
end;
$$;

-- Auszählen: Die Abstimmung endet, und mit der letzten auch das Sammelthema.
create function public.close_application_debate(_application_id uuid)
returns void
language plpgsql security definer set search_path to 'public'
as $$
declare
  _wahl uuid;
  _gruppe uuid;
begin
  if not (public.has_permission(auth.uid(), 'members.manage') and public.has_permission(auth.uid(), 'elections.manage')) then
    raise exception 'Auszählen kann nur, wer Mitglieder und Abstimmungen verwaltet.';
  end if;
  select a.election_id into _wahl from public.membership_applications a where a.id = _application_id;
  update public.elections set status = 'closed', closed_at = now()
   where id = _wahl and status = 'active' returning group_id into _gruppe;
  if _gruppe is null then
    raise exception 'Zu diesem Antrag läuft keine Abstimmung.';
  end if;
  update public.election_groups g set status = 'closed', closed_at = now()
   where g.id = _gruppe
     and not exists (select 1 from public.elections e where e.group_id = g.id and e.status <> 'closed');
end;
$$;

revoke execute on function public.open_application_debate(uuid, text), public.close_application_debate(uuid) from public, anon;
grant execute on function public.open_application_debate(uuid, text), public.close_application_debate(uuid) to authenticated, service_role;
