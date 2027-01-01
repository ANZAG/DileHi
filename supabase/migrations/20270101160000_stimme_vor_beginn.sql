-- Die eigene Stimme wandert nur, solange keine Abstimmung des Themas begonnen hat.
--
-- Abstimmungen lassen sich auch starten, ohne die Versammlung zu eröffnen. Wer
-- dann schon abgestimmt hat und die Stimme danach weitergibt, oder sie nach der
-- Abgabe durch den Vertreter zurückholt, hätte zweimal gezählt.

create or replace function public.transfer_own_vote(_group_id uuid, _to uuid default null)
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

  -- Die Sperre hält den Start einer Abstimmung auf, bis die Übertragung fertig ist.
  perform 1 from public.elections e where e.group_id = _group_id for share;
  if exists (select 1 from public.elections e where e.group_id = _group_id and e.status <> 'draft') then
    raise exception 'Eine Abstimmung hat schon begonnen. Vertretungen trägt jetzt der Vorstand ein.';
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
