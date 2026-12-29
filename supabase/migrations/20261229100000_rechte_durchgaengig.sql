-- Was die Rechteverwaltung zeigt, gilt auch in der Datenbank – ohne Umwege
-- über eine direkte Abfrage und ohne Knöpfe, hinter denen nichts geschieht.

-- ── Rollen und Rechte ───────────────────────────────────────────────────────

-- Rechte vergibt, wer das Recht dazu hat; lesen darf sie auch die Leitung.
drop policy "Leaders can insert permissions" on public.role_permissions;
drop policy "Leaders can update permissions" on public.role_permissions;
drop policy "Leaders can delete permissions" on public.role_permissions;
drop policy "Leaders can view permissions" on public.role_permissions;
create policy "Perm: roles.manage view permissions" on public.role_permissions
  for select to authenticated
  using (public.has_leadership_role(auth.uid()) or public.has_permission(auth.uid(), 'roles.manage'));
create policy "Perm: roles.manage insert permissions" on public.role_permissions
  for insert to authenticated with check (public.has_permission(auth.uid(), 'roles.manage'));
create policy "Perm: roles.manage update permissions" on public.role_permissions
  for update to authenticated
  using (public.has_permission(auth.uid(), 'roles.manage'))
  with check (public.has_permission(auth.uid(), 'roles.manage'));
create policy "Perm: roles.manage delete permissions" on public.role_permissions
  for delete to authenticated using (public.has_permission(auth.uid(), 'roles.manage'));

-- Ohne roles.manage lässt sich nur eine Rolle vergeben oder entziehen, die
-- nicht mehr darf als man selbst. Sonst reichte members.manage, um sich
-- selbst alle Rechte zu geben.
create function public.may_assign_role(_user_id uuid, _role text)
returns boolean
language sql stable security definer set search_path to 'public' as $$
  select public.has_permission(_user_id, 'roles.manage')
      or (
        public.has_permission(_user_id, 'members.manage')
        and not exists (
          select 1 from public.role_permissions rp
          where rp.role = _role and rp.granted
            and not public.has_permission(_user_id, rp.permission)
        )
        and (
          public.has_leadership_role(_user_id)
          or not exists (select 1 from public.role_catalog rc where rc.key = _role and rc.is_leadership)
        )
      )
$$;

-- Dasselbe für das Konto dahinter: Wer die E-Mail-Adresse oder das Passwort
-- eines Mitglieds ändern kann, hat auch dessen Rechte.
create function public.may_manage_member(_user_id uuid, _member_id uuid)
returns boolean
language sql stable security definer set search_path to 'public' as $$
  select public.has_permission(_user_id, 'members.manage')
     and not exists (
       select 1 from public.user_roles ur
       where ur.user_id = _member_id and not public.may_assign_role(_user_id, ur.role)
     )
$$;

revoke execute on function public.may_assign_role(uuid, text), public.may_manage_member(uuid, uuid)
  from public, anon;
-- Die Regeln unten laufen mit den Rechten des Angemeldeten.
grant execute on function public.may_assign_role(uuid, text) to authenticated, service_role;
revoke execute on function public.may_manage_member(uuid, uuid) from authenticated;
grant execute on function public.may_manage_member(uuid, uuid) to service_role;

drop policy "Perm: members.manage insert roles" on public.user_roles;
drop policy "Perm: members.manage delete roles" on public.user_roles;
create policy "Assign roles within reach" on public.user_roles
  for insert to authenticated with check (public.may_assign_role(auth.uid(), role));
create policy "Remove roles within reach" on public.user_roles
  for delete to authenticated using (public.may_assign_role(auth.uid(), role));

-- Welche Rechte jemand hat, geht nur ihn selbst und die Verwaltung an.
create or replace function public.get_user_permissions(_user_id uuid)
returns text[]
language sql stable security definer set search_path to 'public' as $$
  select coalesce(array_agg(distinct rp.permission), '{}')
  from public.user_roles ur
  join public.role_permissions rp on rp.role = ur.role
  where ur.user_id = _user_id
    and rp.granted
    and (
      _user_id = auth.uid()
      -- Ohne angemeldetes Konto ruft nur der Server auf.
      or auth.uid() is null
      or public.has_permission(auth.uid(), 'roles.manage')
      or public.has_permission(auth.uid(), 'members.manage')
    )
$$;

-- ── Darstellungen ───────────────────────────────────────────────────────────

-- Den eigenen Steckbrief schreibt jedes Mitglied selbst; auf die öffentliche
-- Seite stellt ihn nur, wer Darstellungen veröffentlichen darf.
create function public.guard_persona_publication()
returns trigger
language plpgsql security definer set search_path to 'public' as $$
begin
  if auth.uid() is null or public.has_permission(auth.uid(), 'personas.publish') then
    return new;
  end if;
  if tg_op = 'INSERT' then
    if new.is_public or new.public_images <> '{}' or new.published_at is not null or new.published_by is not null then
      raise exception 'Keine Berechtigung, Darstellungen freizugeben';
    end if;
  elsif (new.is_public, new.public_images, new.published_at, new.published_by)
        is distinct from (old.is_public, old.public_images, old.published_at, old.published_by) then
    raise exception 'Keine Berechtigung, Darstellungen freizugeben';
  end if;
  return new;
end;
$$;
revoke execute on function public.guard_persona_publication() from public, anon, authenticated;

create trigger guard_persona_publication
  before insert or update on public.member_personas
  for each row execute function public.guard_persona_publication();

-- ── Anmeldungen zu Veranstaltungen ──────────────────────────────────────────

-- Die öffentliche Anmeldeseite braucht aus den Einstellungen nur den Zeitraum.
-- Gruppenlink, Zuständige und Lagerplan sind Sache des Vereins; den
-- Gruppenlink bekommt, wer sich angemeldet hat, mit der Bestätigungsmail.
create function public.public_form_settings(_settings jsonb)
returns jsonb
language sql immutable set search_path to 'public' as $$
  select coalesce(jsonb_object_agg(key, value), '{}'::jsonb)
  from jsonb_each(coalesce(_settings, '{}'::jsonb))
  where key in ('opens_at', 'closes_at')
$$;
revoke execute on function public.public_form_settings(jsonb) from public, anon, authenticated;

create or replace function public.get_form_by_token(_token text)
returns jsonb
language sql stable security definer set search_path to 'public' as $$
  select jsonb_build_object(
    'form', jsonb_build_object(
      'id', f.id, 'title', f.title, 'description', f.description, 'is_open', f.is_open,
      'event_id', f.event_id, 'settings', public.public_form_settings(f.settings)),
    'event', jsonb_build_object(
      'title', e.title, 'start_date', e.start_date, 'end_date', e.end_date,
      'location', e.location, 'all_day', e.all_day),
    'fields', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', ff.id, 'type', ff.type, 'label', ff.label, 'description', ff.description,
        'required', ff.required, 'sort_order', ff.sort_order, 'options', ff.options,
        'settings', ff.settings) order by ff.sort_order)
      from public.event_form_fields ff where ff.form_id = f.id), '[]'::jsonb)
  )
  from public.event_forms f
  join public.events e on e.id = f.event_id
  where f.public_token = _token and f.is_open
$$;

create or replace function public.get_response_by_edit_token(_edit_token text)
returns jsonb
language sql stable security definer set search_path to 'public' as $$
  select public.get_form_by_token(f.public_token) || jsonb_build_object(
    'response', jsonb_build_object(
      'id', r.id, 'respondent_name', r.respondent_name, 'respondent_email', r.respondent_email),
    'answers', coalesce((
      select jsonb_agg(jsonb_build_object('field_id', a.field_id, 'value', a.value))
      from public.event_form_answers a where a.response_id = r.id), '[]'::jsonb)
  )
  from public.event_form_responses r
  join public.event_forms f on f.id = r.form_id
  where r.edit_token = _edit_token and f.is_open
$$;

-- Wer Termine verwaltet, wertet auch die Anmeldungen aus.
create function public.may_moderate_event_form(_user_id uuid, _form_id uuid)
returns boolean
language sql stable security definer set search_path to 'public' as $$
  select public.has_leadership_role(_user_id)
      or public.has_permission(_user_id, 'events.moderate')
      or exists (
        select 1 from public.event_forms f join public.events e on e.id = f.event_id
        where f.id = _form_id and e.created_by = _user_id
      )
$$;
revoke execute on function public.may_moderate_event_form(uuid, uuid) from public, anon;
grant execute on function public.may_moderate_event_form(uuid, uuid) to authenticated, service_role;

drop policy "Event owner or leaders can view responses" on public.event_form_responses;
drop policy "Can delete own or manage responses" on public.event_form_responses;
drop policy "Answers viewable with response access" on public.event_form_answers;
create policy "View own or moderated responses" on public.event_form_responses
  for select to authenticated
  using (user_id = auth.uid() or public.may_moderate_event_form(auth.uid(), form_id));
create policy "Delete own or moderated responses" on public.event_form_responses
  for delete to authenticated
  using (user_id = auth.uid() or public.may_moderate_event_form(auth.uid(), form_id));
create policy "Answers follow their response" on public.event_form_answers
  for select to authenticated
  -- Die Unterabfrage unterliegt der Policy auf event_form_responses.
  using (exists (select 1 from public.event_form_responses r where r.id = event_form_answers.response_id));

create or replace function public.assign_response_to_member(_response_id uuid, _user_id uuid)
returns void
language plpgsql security definer set search_path to 'public' as $$
declare
  _form_id uuid;
begin
  select form_id into _form_id from public.event_form_responses where id = _response_id;
  if _form_id is null then
    raise exception 'Anmeldung nicht gefunden';
  end if;
  if not public.may_moderate_event_form(auth.uid(), _form_id) then
    raise exception 'Keine Berechtigung';
  end if;
  if _user_id is not null and not public.is_member(_user_id) then
    raise exception 'Zielnutzer ist kein aktives Mitglied';
  end if;
  update public.event_form_responses set user_id = _user_id, updated_at = now() where id = _response_id;
end;
$$;

-- ── Dokumente und Quellen ───────────────────────────────────────────────────

drop policy "Vorstand can upload documents" on storage.objects;
drop policy "Vorstand can delete documents" on storage.objects;
create policy "Perm: documents.manage upload documents" on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'documents'
    and (public.has_leadership_role(auth.uid()) or public.has_permission(auth.uid(), 'documents.manage'))
  );
create policy "Perm: documents.manage delete documents" on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'documents'
    and (public.has_leadership_role(auth.uid()) or public.has_permission(auth.uid(), 'documents.manage'))
  );

drop policy "Members can delete own folders" on public.source_folders;
create policy "Delete own folders or with epoch_sources.manage" on public.source_folders
  for delete to authenticated
  using (
    created_by = auth.uid()
    or public.has_leadership_role(auth.uid())
    or public.has_permission(auth.uid(), 'epoch_sources.manage')
  );
