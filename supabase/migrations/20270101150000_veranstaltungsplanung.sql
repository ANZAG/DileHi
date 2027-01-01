-- Planung einer Veranstaltung: Aufgaben, Zuständige, Packliste, Essensplan,
-- Einkauf und Essensgeld.
--
-- Jeder Eintrag ist eine eigene Zeile. In den Einstellungen des Formulars
-- überschriebe, wer zuletzt speichert, was andere gleichzeitig eingetragen haben.
--
-- Nur Ergänzungen: Leitung, Programm und Lagerplan bleiben in den Einstellungen
-- des Formulars.

create table public.event_plan_items (
  event_id uuid not null references public.events(id) on delete cascade,
  -- owner: wer sich um einen Punkt kümmert; figure: einzelne Angaben wie
  -- geschätzte Leute oder Preise; shopping: Stand eines Postens aus dem
  -- Essensplan, shopping_extra: selbst eingetragener Posten; deposit, settlement
  -- und expense gehören zum gemeinsamen Essensgeld.
  kind text not null check (kind in (
    'owner', 'task', 'point', 'packing', 'meal', 'shopping_extra', 'shopping', 'figure', 'deposit', 'settlement', 'expense')),
  item_id text not null check (length(item_id) between 1 and 200),
  assigned_to uuid references public.profiles(id) on delete set null,
  data jsonb not null default '{}'::jsonb check (jsonb_typeof(data) = 'object' and length(data::text) <= 20000),
  position bigint generated always as identity,
  created_by uuid references public.profiles(id) on delete set null,
  updated_at timestamptz not null default now(),
  primary key (event_id, kind, item_id)
);

comment on table public.event_plan_items is
  'Planung einer Veranstaltung, ein Eintrag je Zeile. Was in data steht, hängt von kind ab.';

create index event_plan_items_assigned_idx on public.event_plan_items (assigned_to) where assigned_to is not null;
create index event_plan_items_kind_idx on public.event_plan_items (kind, event_id);
create index event_plan_items_receipt_idx on public.event_plan_items ((data ->> 'beleg')) where kind = 'expense';

-- ── Wer wofür zuständig ist ────────────────────────────────────────────────

-- Leitung und Vorstand dürfen an der Planung alles.
create function public.leads_event_planning(_user_id uuid, _event_id uuid)
returns boolean
language sql stable security definer set search_path to 'public' as $$
  select public.is_member(_user_id) and (
    public.has_leadership_role(_user_id)
    or public.has_permission(_user_id, 'events.moderate')
    or exists (select 1 from public.events e where e.id = _event_id and e.created_by = _user_id)
    or exists (select 1 from public.event_forms f where f.event_id = _event_id and f.settings ->> 'event_lead_id' = _user_id::text)
  )
$$;

create function public.owns_event_plan_point(_user_id uuid, _event_id uuid, _points text[])
returns boolean
language sql stable security definer set search_path to 'public' as $$
  select public.is_member(_user_id) and exists (
    select 1 from public.event_plan_items i
    where i.event_id = _event_id and i.kind = 'owner' and i.item_id = any (_points) and i.assigned_to = _user_id
  )
$$;

create function public.cooks_for_event(_user_id uuid, _event_id uuid)
returns boolean
language sql stable security definer set search_path to 'public' as $$
  select public.owns_event_plan_point(_user_id, _event_id, '{kueche}') or public.leads_event_planning(_user_id, _event_id)
$$;

-- Wer die Auslagen einer Veranstaltung verantwortet: die Leitung und die Küche.
-- Der Vorstand gehört nicht dazu; er sieht Auslagen über das Recht der Kasse.
create function public.answers_for_event(_user_id uuid, _event_id uuid)
returns boolean
language sql stable security definer set search_path to 'public' as $$
  select public.owns_event_plan_point(_user_id, _event_id, '{kueche}')
    or (public.is_member(_user_id) and exists (
      select 1 from public.events e
      where e.id = _event_id
        and _user_id::text = coalesce(
          (select nullif(f.settings ->> 'event_lead_id', '') from public.event_forms f
            where f.event_id = e.id and nullif(f.settings ->> 'event_lead_id', '') is not null limit 1),
          e.created_by::text)
    ))
$$;

-- Zu welchem Punkt eine Aufgabe gehört. Die üblichen Aufgaben tragen ihn schon
-- in der Kennung.
create function public.event_plan_area(_item_id text, _data jsonb)
returns text
language sql immutable set search_path to 'public' as $$
  select coalesce(
    _data ->> 'bereich',
    substring(_item_id from '^frist-(.+)$'),
    substring(_item_id from '^(fest-.+)-[0-9]+$'))
$$;

create function public.may_change_event_plan_item(_user_id uuid, _event_id uuid, _kind text, _item_id text, _data jsonb)
returns boolean
language sql stable security definer set search_path to 'public' as $$
  select public.leads_event_planning(_user_id, _event_id)
    or case
      when _kind in ('meal', 'shopping_extra', 'shopping', 'deposit', 'settlement', 'expense')
        or (_kind = 'figure' and _item_id = 'geld')
        or (_kind = 'owner' and _item_id like 'kueche-%')
        or (_kind = 'task' and public.event_plan_area(_item_id, _data) in ('kueche', 'kueche-plan', 'kueche-einkauf', 'kueche-kasse'))
        then public.owns_event_plan_point(_user_id, _event_id, '{kueche}')
      when _kind = 'packing'
        then public.owns_event_plan_point(_user_id, _event_id, '{packen,packen-liste}')
      else false
    end
$$;

revoke execute on function public.leads_event_planning(uuid, uuid), public.owns_event_plan_point(uuid, uuid, text[]),
  public.cooks_for_event(uuid, uuid), public.answers_for_event(uuid, uuid), public.event_plan_area(text, jsonb),
  public.may_change_event_plan_item(uuid, uuid, text, text, jsonb) from public, anon;
grant execute on function public.leads_event_planning(uuid, uuid), public.owns_event_plan_point(uuid, uuid, text[]),
  public.cooks_for_event(uuid, uuid), public.answers_for_event(uuid, uuid), public.event_plan_area(text, jsonb),
  public.may_change_event_plan_item(uuid, uuid, text, text, jsonb) to authenticated, service_role;

create function public.event_plan_items_guard()
returns trigger
language plpgsql security definer set search_path to 'public' as $$
begin
  new.updated_at := now();
  if tg_op = 'INSERT' then
    -- Der Speicher gibt einen Beleg nur frei, wenn er von hier stammt.
    new.created_by := coalesce(auth.uid(), new.created_by);
    return new;
  end if;
  if auth.uid() is not null then
    new.created_by := old.created_by;
  end if;
  -- Mit dem Konto verschwindet auch der Name neben der Einzahlung.
  if new.kind = 'deposit' and new.assigned_to is null and old.assigned_to is not null then
    new.data := new.data - 'name';
  end if;
  return new;
end;
$$;
revoke execute on function public.event_plan_items_guard() from public, anon, authenticated;
create trigger event_plan_items_guard before insert or update on public.event_plan_items
  for each row execute function public.event_plan_items_guard();

alter table public.event_plan_items enable row level security;

-- Wer wie viel eingezahlt oder ausgelegt hat, geht nur die Küche und die Leitung
-- etwas an. Alle anderen bekommen die Summen über event_food_summary.
create policy "Members read the plan, money only as responsible" on public.event_plan_items
  for select to authenticated
  using (
    (select public.is_member(auth.uid()))
    and (kind not in ('deposit', 'settlement', 'expense') or public.cooks_for_event((select auth.uid()), event_id))
  );
create policy "Responsible members add plan items" on public.event_plan_items
  for insert to authenticated
  with check (public.may_change_event_plan_item((select auth.uid()), event_id, kind, item_id, data));
create policy "Responsible members change plan items" on public.event_plan_items
  for update to authenticated
  using (public.may_change_event_plan_item((select auth.uid()), event_id, kind, item_id, data))
  with check (public.may_change_event_plan_item((select auth.uid()), event_id, kind, item_id, data));
create policy "Responsible members remove plan items" on public.event_plan_items
  for delete to authenticated
  using (public.may_change_event_plan_item((select auth.uid()), event_id, kind, item_id, data));

grant select, insert, update, delete on public.event_plan_items to authenticated;
grant all on public.event_plan_items to service_role;

-- ── Mithelfen ohne Zuständigkeit ───────────────────────────────────────────

-- Nimmt eine freie Aufgabe an oder gibt die eigene wieder ab.
create function public.claim_event_plan_item(_event_id uuid, _kind text, _item_id text, _claim boolean)
returns void
language plpgsql security definer set search_path to 'public' as $$
declare
  _ich uuid := auth.uid();
  _wer uuid;
begin
  if not public.is_member(_ich) then
    raise exception 'Nur Mitglieder können mithelfen.';
  end if;
  if _kind not in ('task', 'packing', 'shopping') then
    raise exception 'Das lässt sich nicht übernehmen.';
  end if;
  -- Übliche Aufgaben und Posten vom Einkaufszettel stehen erst in der Tabelle,
  -- wenn jemand etwas daran ändert.
  if _claim and (_kind = 'shopping' or (_kind = 'task' and public.event_plan_area(_item_id, '{}'::jsonb) is not null)) then
    insert into public.event_plan_items (event_id, kind, item_id) values (_event_id, _kind, _item_id)
    on conflict do nothing;
  end if;
  select assigned_to into _wer from public.event_plan_items
    where event_id = _event_id and kind = _kind and item_id = _item_id for update;
  if not found then
    raise exception 'Diesen Eintrag gibt es nicht mehr.';
  end if;
  if _wer is not null and _wer <> _ich then
    raise exception 'Das hat schon jemand übernommen.';
  end if;
  update public.event_plan_items set assigned_to = case when _claim then _ich end
    where event_id = _event_id and kind = _kind and item_id = _item_id;
end;
$$;

-- Setzt oder nimmt einen Haken: an der eigenen Aufgabe und, wer angemeldet ist,
-- an jedem Stück der Packliste, weil beim Packen alle mit anfassen.
create function public.tick_event_plan_item(_event_id uuid, _kind text, _item_id text, _field text, _value jsonb)
returns void
language plpgsql security definer set search_path to 'public' as $$
declare
  _ich uuid := auth.uid();
  _wer uuid;
begin
  if not public.is_member(_ich) then
    raise exception 'Nur Mitglieder können mithelfen.';
  end if;
  if not ((_kind = 'task' and _field = 'fertig') or (_kind = 'packing' and _field in ('eingepackt', 'zurueck')) or (_kind = 'shopping' and _field = 'da'))
     or jsonb_typeof(coalesce(_value, 'null')) not in ('boolean', 'number', 'null') then
    raise exception 'Das lässt sich nicht abhaken.';
  end if;
  select assigned_to into _wer from public.event_plan_items
    where event_id = _event_id and kind = _kind and item_id = _item_id for update;
  if not found then
    raise exception 'Diesen Eintrag gibt es nicht mehr.';
  end if;
  if _wer is distinct from _ich and not (_kind = 'packing' and exists (
    select 1 from public.event_form_responses r join public.event_forms f on f.id = r.form_id
    where f.event_id = _event_id and r.user_id = _ich)) then
    raise exception 'Abhaken kann das, wer es übernommen hat.';
  end if;
  update public.event_plan_items
    set data = case when coalesce(_value, 'null') in ('null', 'false') then data - _field else data || jsonb_build_object(_field, _value) end
    where event_id = _event_id and kind = _kind and item_id = _item_id;
end;
$$;

-- ── Was alle wissen dürfen ─────────────────────────────────────────────────

-- Wofür das angemeldete Mitglied bei einer Veranstaltung zuständig ist.
create function public.event_plan_access(_event_id uuid)
returns jsonb
language sql stable security definer set search_path to 'public' as $$
  select jsonb_build_object(
    'leads', public.leads_event_planning(auth.uid(), _event_id),
    'cooks', public.cooks_for_event(auth.uid(), _event_id),
    'packs', public.leads_event_planning(auth.uid(), _event_id)
      or public.owns_event_plan_point(auth.uid(), _event_id, '{packen,packen-liste}'),
    'answers', public.answers_for_event(auth.uid(), _event_id))
$$;

-- Die Anmeldungen für alle, die sie nicht verwalten. Die Küche erfährt Namen,
-- Tage, Essen und Helferdienste; alle anderen nur, wie viele an welchem Tag da
-- sind, und die eigene Anmeldung.
create function public.event_plan_responses(_event_id uuid)
returns jsonb
language sql stable security definer set search_path to 'public' as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', r.id, 'form_id', r.form_id, 'created_at', r.created_at,
    'user_id', case when z.ganz then r.user_id end,
    'respondent_name', case when z.ganz then r.respondent_name else '' end,
    'answers', coalesce((
      select jsonb_agg(jsonb_build_object('id', a.id, 'response_id', a.response_id, 'field_id', a.field_id, 'value', a.value))
      from public.event_form_answers a join public.event_form_fields ff on ff.id = a.field_id
      where a.response_id = r.id
        and (r.user_id = auth.uid() or ff.type = 'attendance_days' or (z.kueche and ff.settings ->> 'role' in (
          'catering.diet', 'catering.allergies', 'helper.tasks', 'helper.kitchen', 'helper.shopping')))
    ), '[]'::jsonb)
  ) order by r.created_at), '[]'::jsonb)
  from public.event_forms f
  join public.event_form_responses r on r.form_id = f.id
  cross join lateral (
    select k.kueche, k.kueche or r.user_id is not distinct from auth.uid() as ganz
    from (select public.cooks_for_event(auth.uid(), _event_id) as kueche) k
  ) z
  where f.event_id = _event_id and public.is_member(auth.uid())
$$;

-- Das gemeinsame Essensgeld ohne Namen: Summen, Ausgaben und der eigene Anteil.
create function public.event_food_summary(_event_id uuid)
returns jsonb
language sql stable security definer set search_path to 'public' as $$
  select jsonb_build_object(
    'eingezahlt', coalesce(sum((i.data ->> 'betrag')::numeric) filter (where i.kind = 'deposit'), 0),
    'zahler', count(*) filter (where i.kind = 'deposit'),
    'meine', coalesce(jsonb_agg(jsonb_build_object('kind', i.kind, 'item_id', i.item_id, 'betrag', i.data -> 'betrag'))
      filter (where i.kind in ('deposit', 'settlement') and r.id is not null), '[]'::jsonb),
    'ausgaben', coalesce(jsonb_agg(jsonb_build_object(
        'id', i.item_id, 'was', i.data -> 'was', 'betrag', i.data -> 'betrag', 'am', i.data -> 'am',
        'wer', case when i.assigned_to = auth.uid() then i.assigned_to end) order by i.position)
      filter (where i.kind = 'expense'), '[]'::jsonb))
  from public.event_plan_items i
  left join public.event_form_responses r on r.id::text = i.item_id and r.user_id = auth.uid()
  where i.event_id = _event_id and public.is_member(auth.uid())
$$;

-- Veranstaltungen, deren Auslagen das angemeldete Mitglied verantwortet.
create function public.my_responsible_events()
returns setof uuid
language sql stable security definer set search_path to 'public' as $$
  select e.id from public.events e where public.answers_for_event(auth.uid(), e.id)
$$;

revoke execute on function public.claim_event_plan_item(uuid, text, text, boolean), public.tick_event_plan_item(uuid, text, text, text, jsonb),
  public.event_plan_access(uuid), public.event_plan_responses(uuid), public.event_food_summary(uuid), public.my_responsible_events() from public, anon;
grant execute on function public.claim_event_plan_item(uuid, text, text, boolean), public.tick_event_plan_item(uuid, text, text, text, jsonb),
  public.event_plan_access(uuid), public.event_plan_responses(uuid), public.event_food_summary(uuid), public.my_responsible_events() to authenticated, service_role;

-- ── Die Leitung darf auch das Formular ─────────────────────────────────────

create or replace function public.may_moderate_event_form(_user_id uuid, _form_id uuid)
returns boolean
language sql stable security definer set search_path to 'public' as $$
  select public.has_leadership_role(_user_id)
      or public.has_permission(_user_id, 'events.moderate')
      or exists (select 1 from public.event_forms f where f.id = _form_id and public.leads_event_planning(_user_id, f.event_id))
$$;

-- Wer ein Formular anlegt, bestimmt darin die Leitung, und die sieht Anmeldungen
-- und Auslagen. Für fremde Termine legt deshalb nur der Vorstand eines an, und
-- ein Formular angelegt zu haben reicht nicht, um es zu ändern: Sonst ließe es
-- sich an einen fremden Termin hängen und dort die Leitung bestimmen.
drop policy "Creator can insert forms" on public.event_forms;
drop policy "Creator or moderator can update forms" on public.event_forms;
create policy "Event leads create forms" on public.event_forms
  for insert to authenticated
  with check (created_by = (select auth.uid()) and public.leads_event_planning((select auth.uid()), event_id));
create policy "Event leads change forms" on public.event_forms
  for update to authenticated
  using (public.leads_event_planning((select auth.uid()), event_id))
  with check (public.leads_event_planning((select auth.uid()), event_id));
create policy "Event leads change fields" on public.event_form_fields
  for all to authenticated
  using (public.may_moderate_event_form((select auth.uid()), form_id))
  with check (public.may_moderate_event_form((select auth.uid()), form_id));

create or replace function public.update_form_settings(_form_id uuid, _patch jsonb)
returns jsonb
language plpgsql security definer set search_path to 'public' as $$
declare
  _event_id uuid;
  _result jsonb;
begin
  if jsonb_typeof(_patch) is distinct from 'object' then
    raise exception 'Einstellungen müssen ein JSON-Objekt sein';
  end if;

  select event_id into _event_id from public.event_forms where id = _form_id;
  if not found then
    raise exception 'Formular nicht gefunden';
  end if;

  -- Dieselbe Bedingung wie die Policy auf event_forms.
  if not public.leads_event_planning(auth.uid(), _event_id) then
    raise exception 'Keine Berechtigung, dieses Formular zu ändern';
  end if;

  -- Verhindert, dass zwei gleichzeitige Änderungen einander überholen.
  perform pg_advisory_xact_lock(hashtext(_form_id::text));

  update public.event_forms
  set settings = coalesce(settings, '{}'::jsonb) || _patch, updated_at = now()
  where id = _form_id
  returning settings into _result;

  return _result;
end;
$$;

-- ── Auslagen für die Verantwortlichen ──────────────────────────────────────

create policy "Responsible members read claims of their event" on public.expense_claims
  for select to authenticated
  using (event_id is not null and public.answers_for_event((select auth.uid()), event_id));

-- Der Pfad muss zur Person gehören, die ihn eingetragen hat. Sonst könnte
-- jemand den Beleg eines anderen an eine eigene Veranstaltung hängen und lesen.
create policy "Receipts: read as responsible for the event" on storage.objects
  for select to authenticated
  using (
    bucket_id = 'receipts' and (
      exists (
        select 1 from public.expense_claims c
        where c.receipt_path = name and c.event_id is not null
          and c.user_id::text = (storage.foldername(name))[1]
          and public.answers_for_event((select auth.uid()), c.event_id))
      or exists (
        select 1 from public.event_plan_items i
        where i.kind = 'expense' and i.data ->> 'beleg' = name
          and i.created_by::text = (storage.foldername(name))[1]
          and public.cooks_for_event((select auth.uid()), i.event_id)))
  );
create policy "Receipts: delete from the food budget as responsible" on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'receipts' and exists (
      select 1 from public.event_plan_items i
      where i.kind = 'expense' and i.data ->> 'beleg' = name
        and i.created_by::text = (storage.foldername(name))[1]
        and public.cooks_for_event((select auth.uid()), i.event_id))
  );

-- ── Übernahme ──────────────────────────────────────────────────────────────

-- Die Küche stand bisher als freier Text im Formular. Übernommen wird, wo er
-- genau ein Mitglied meint; sonst zeigt die Planung weiter den Text.
insert into public.event_plan_items (event_id, kind, item_id, assigned_to)
select distinct on (f.event_id) f.event_id, 'owner', 'kueche', p.id
from public.event_forms f
join public.profiles p on lower(btrim(p.display_name)) = lower(btrim(f.settings ->> 'kitchen_lead'))
where f.event_id is not null and btrim(f.settings ->> 'kitchen_lead') <> ''
  and (select count(*) from public.profiles q where lower(btrim(q.display_name)) = lower(btrim(f.settings ->> 'kitchen_lead'))) = 1
on conflict do nothing;
