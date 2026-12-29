-- Auslagen bleiben als Nachweis der Kasse, wenn ein Mitglied gelöscht wird.
--
-- Was der Verein erstattet hat, gehört zu seiner Buchführung und muss
-- aufbewahrt werden. Die Person dahinter muss es nicht: Mit dem Profil
-- verschwindet die Zuordnung, dazu die Notizen. Betrag, Datum, Zweck und Beleg
-- bleiben und sind nur noch für die Kasse lesbar.

alter table public.expense_claims alter column user_id drop not null;
alter table public.expense_claims drop constraint if exists expense_claims_user_id_fkey;
alter table public.expense_claims
  add constraint expense_claims_user_id_fkey
  foreign key (user_id) references public.profiles(id) on delete set null;

create or replace function public.expense_claims_guard()
returns trigger
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  _verwalter boolean := public.has_permission(auth.uid(), 'expenses.manage');
begin
  new.updated_at := now();

  -- Ohne Person bleibt nur der Nachweis: Freitexte nennen oft doch wieder jemanden.
  if new.user_id is null then
    if auth.uid() is not null and (tg_op = 'INSERT' or old.user_id is not null) then
      raise exception 'Eine Auslage gehört immer zu einem Mitglied.';
    end if;
    new.note := null;
    new.decision_note := null;
  end if;

  -- Ohne Anmeldung laufen nur Einspielungen und Wartung.
  if auth.uid() is not null and not _verwalter then
    if tg_op = 'INSERT' then
      new.user_id := auth.uid();
      new.status := 'submitted';
      new.decision_note := null;
      new.decided_by := null;
      new.decided_at := null;
      new.paid_at := null;
    else
      if old.status <> 'submitted' then
        raise exception 'Eine geprüfte Auslage lässt sich nicht mehr ändern.';
      end if;
      if new.status is distinct from old.status then
        raise exception 'Prüfen und Erstatten übernimmt die Kasse.';
      end if;
      new.decision_note := old.decision_note;
      new.decided_by := old.decided_by;
      new.decided_at := old.decided_at;
      new.paid_at := old.paid_at;
    end if;
  end if;

  if tg_op = 'UPDATE' and new.status is distinct from old.status then
    if new.status in ('approved', 'rejected') then
      new.decided_at := now();
      new.decided_by := coalesce(auth.uid(), new.decided_by);
    elsif new.status = 'paid' then
      new.paid_at := now();
      if new.decided_at is null then
        new.decided_at := now();
        new.decided_by := coalesce(auth.uid(), new.decided_by);
      end if;
    elsif new.status = 'submitted' then
      new.decided_at := null;
      new.decided_by := null;
      new.paid_at := null;
    end if;
  end if;

  return new;
end;
$$;

create or replace function public.expense_claims_notify()
returns trigger
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  _name text;
  _betrag text := replace(to_char(new.amount, 'FM999999990.00'), '.', ',') || ' €';
begin
  if new.user_id is null or not public.module_enabled('expense_claims') then
    return new;
  end if;

  if tg_op = 'INSERT' then
    select coalesce(nullif(btrim(display_name), ''), 'Ein Mitglied') into _name
      from public.profiles where id = new.user_id;
    insert into public.notifications (user_id, actor_id, type, title, body, link, entity_type, entity_id)
    select distinct ur.user_id, new.user_id, 'expense_submitted',
           coalesce(_name, 'Ein Mitglied') || ' hat eine Auslage eingereicht',
           new.title || ' · ' || _betrag,
           '/intern/auslagen', 'expense_claim', new.id
      from public.user_roles ur
      join public.profiles p on p.id = ur.user_id and coalesce(p.is_active, true)
     where public.has_permission(ur.user_id, 'expenses.manage')
       and ur.user_id <> new.user_id;
  elsif new.status is distinct from old.status and new.status in ('approved', 'rejected', 'paid') then
    insert into public.notifications (user_id, actor_id, type, title, body, link, entity_type, entity_id)
    values (
      new.user_id, auth.uid(), 'expense_' || new.status,
      case new.status when 'approved' then 'Auslage genehmigt' when 'rejected' then 'Auslage abgelehnt' else 'Auslage erstattet' end,
      new.title || ' · ' || _betrag || coalesce(' – ' || new.decision_note, ''),
      '/intern/auslagen', 'expense_claim', new.id
    );
  end if;

  return new;
end;
$$;

revoke all on function public.expense_claims_guard() from public, anon, authenticated;
revoke all on function public.expense_claims_notify() from public, anon, authenticated;
