-- Jede Beitragszahlung einzeln, mit dem Tag des Eingangs und dem Tag des
-- Eintrags. Ein Irrtum wird storniert, nicht gelöscht.
--
-- Der Jahresbeitrag in contributions bleibt die Zusammenfassung daraus. Wird
-- er weiterhin direkt geändert, zieht ein Trigger die Zahlungen nach, damit
-- beide dasselbe sagen.

create table public.contribution_payments (
  id uuid primary key default gen_random_uuid(),
  -- Ohne Person bleibt die Zahlung als Nachweis der Kasse, wie bei den Auslagen.
  user_id uuid references public.profiles(id) on delete set null,
  year integer not null check (year between 1900 and 2200),
  amount numeric(10,2) not null check (amount > 0),
  paid_at date not null,
  note text,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  voided_at timestamptz,
  voided_by uuid references public.profiles(id) on delete set null
);
create index contribution_payments_user_year_idx on public.contribution_payments (user_id, year);
create index contribution_payments_year_idx on public.contribution_payments (year);

alter table public.contribution_payments enable row level security;
create policy "Own payments or contributions.manage" on public.contribution_payments
  for select to authenticated
  using (user_id = (select auth.uid()) or (select public.has_permission(auth.uid(), 'contributions.manage')));

revoke all on public.contribution_payments from anon, authenticated;
grant select on public.contribution_payments to authenticated;
grant select, insert, update, delete on public.contribution_payments to service_role;

create function public.contribution_payments_without_person()
returns trigger
language plpgsql security definer set search_path to 'public'
as $$
begin
  -- Freitexte nennen oft doch wieder jemanden.
  if new.user_id is null then
    new.note := null;
  end if;
  return new;
end;
$$;
create trigger contribution_payments_without_person before update of user_id on public.contribution_payments
  for each row execute function public.contribution_payments_without_person();

-- Der Satz eines Jahres für ein Mitglied; ohne eigenen Satz der Mitgliedsart der erste des Jahres.
create function public.contribution_rate_of(_user_id uuid, _year integer)
returns numeric
language sql stable security definer set search_path to 'public'
as $$
  select r.amount
  from public.contribution_rates r
  where r.year = _year
  order by (r.category = coalesce((select p.membership_type from public.profiles p where p.id = _user_id), 'aktiv')) desc, r.category
  limit 1
$$;

-- Schreibt Stand, Summe und letzten Eingang in den Jahresbeitrag.
create function public.contribution_from_payments(_user_id uuid, _year integer)
returns void
language plpgsql security definer set search_path to 'public'
as $$
declare
  _summe numeric(10,2);
  _zuletzt date;
  _stand text;
begin
  select coalesce(sum(z.amount), 0), max(z.paid_at) into _summe, _zuletzt
  from public.contribution_payments z
  where z.user_id = _user_id and z.year = _year and z.voided_at is null;
  _stand := case
    when _summe = 0 then 'offen'
    when _summe < coalesce(public.contribution_rate_of(_user_id, _year), 0) then 'teilzahlung'
    else 'bezahlt' end;

  -- Damit der Trigger auf contributions diese Änderung nicht zurückspielt.
  perform set_config('app.contribution_from_payments', 'on', true);
  insert into public.contributions (user_id, year, status, amount, paid_at, updated_by)
  values (_user_id, _year, _stand, nullif(_summe, 0), _zuletzt, auth.uid())
  on conflict (user_id, year) do update
    set status = excluded.status, amount = excluded.amount, paid_at = excluded.paid_at,
        updated_by = excluded.updated_by, updated_at = now();
  perform set_config('app.contribution_from_payments', 'off', true);
end;
$$;

create function public.record_contribution_payment(
  _user_id uuid, _year integer, _amount numeric, _paid_at date, _note text default null
)
returns void
language plpgsql security definer set search_path to 'public'
as $$
begin
  if not public.has_permission(auth.uid(), 'contributions.manage') then
    raise exception 'Zahlungen trägt nur ein, wer die Kasse führt.';
  end if;
  if coalesce(_amount, 0) <= 0 then
    raise exception 'Der Betrag muss größer als null sein.';
  end if;
  if _paid_at is null or _paid_at > current_date + 1 then
    raise exception 'Der Tag des Eingangs liegt in der Zukunft.';
  end if;
  perform pg_advisory_xact_lock(hashtext('contribution:' || _user_id || ':' || _year));
  insert into public.contribution_payments (user_id, year, amount, paid_at, note, created_by)
  values (_user_id, _year, _amount, _paid_at, nullif(trim(coalesce(_note, '')), ''), auth.uid());
  perform public.contribution_from_payments(_user_id, _year);
end;
$$;

create function public.void_contribution_payment(_payment_id uuid)
returns void
language plpgsql security definer set search_path to 'public'
as $$
declare
  _z public.contribution_payments;
begin
  if not public.has_permission(auth.uid(), 'contributions.manage') then
    raise exception 'Zahlungen storniert nur, wer die Kasse führt.';
  end if;
  update public.contribution_payments set voided_at = now(), voided_by = auth.uid()
   where id = _payment_id and voided_at is null and user_id is not null returning * into _z;
  if _z.id is null then
    raise exception 'Diese Zahlung ist schon storniert.';
  end if;
  perform public.contribution_from_payments(_z.user_id, _z.year);
end;
$$;

create function public.contributions_to_payments()
returns trigger
language plpgsql security definer set search_path to 'public'
as $$
declare
  _soll numeric(10,2);
  _ist numeric(10,2);
  _tag date := coalesce(new.paid_at, current_date);
  _wer uuid;
begin
  if current_setting('app.contribution_from_payments', true) = 'on'
     or not exists (select 1 from public.profiles p where p.id = new.user_id) then
    return null;
  end if;
  select p.id into _wer from public.profiles p where p.id = coalesce(new.updated_by, auth.uid());
  -- „Bezahlt“ ohne Betrag heißt: der Satz des Jahres.
  _soll := case when new.status in ('bezahlt', 'teilzahlung')
    then coalesce(new.amount, public.contribution_rate_of(new.user_id, new.year), 0) else 0 end;
  select coalesce(sum(z.amount), 0) into _ist from public.contribution_payments z
   where z.user_id = new.user_id and z.year = new.year and z.voided_at is null;

  if _soll < _ist then
    update public.contribution_payments set voided_at = now(), voided_by = _wer
     where user_id = new.user_id and year = new.year and voided_at is null;
    _ist := 0;
  end if;
  if _soll > _ist then
    insert into public.contribution_payments (user_id, year, amount, paid_at, created_by)
    values (new.user_id, new.year, _soll - _ist, _tag, _wer);
  elsif _soll > 0 and (select count(*) from public.contribution_payments z
                        where z.user_id = new.user_id and z.year = new.year and z.voided_at is null) = 1 then
    update public.contribution_payments set paid_at = _tag
     where user_id = new.user_id and year = new.year and voided_at is null and paid_at <> _tag;
  end if;
  return null;
end;
$$;
create trigger contributions_to_payments after insert or update of status, amount, paid_at on public.contributions
  for each row execute function public.contributions_to_payments();

-- Was schon bezahlt ist, bekommt seine Zahlung auf demselben Weg.
insert into public.contribution_payments (user_id, year, amount, paid_at, created_by, created_at)
select c.user_id, c.year, coalesce(c.amount, public.contribution_rate_of(c.user_id, c.year)),
       coalesce(c.paid_at, c.updated_at::date), b.id, c.updated_at
from public.contributions c
join public.profiles p on p.id = c.user_id
left join public.profiles b on b.id = c.updated_by
where c.status in ('bezahlt', 'teilzahlung')
  and coalesce(c.amount, public.contribution_rate_of(c.user_id, c.year), 0) > 0;

revoke execute on function
  public.contribution_payments_without_person(),
  public.contribution_rate_of(uuid, integer),
  public.contribution_from_payments(uuid, integer),
  public.contributions_to_payments()
from public, anon, authenticated;
revoke execute on function
  public.record_contribution_payment(uuid, integer, numeric, date, text),
  public.void_contribution_payment(uuid)
from public, anon;
grant execute on function
  public.record_contribution_payment(uuid, integer, numeric, date, text),
  public.void_contribution_payment(uuid)
to authenticated, service_role;
