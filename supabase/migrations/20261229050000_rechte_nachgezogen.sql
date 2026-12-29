-- Die Edge Function mcp und die nächtliche Sicherung lesen mit der Dienstrolle.
-- Neue Tabellen gibt dieses Projekt ihr nicht von selbst frei.
grant select, insert, update, delete on public.library_topic_authors to service_role;

-- Abstimmungen im Entwurf und ihre Optionen sieht nur, wer Abstimmungen
-- verwaltet: Kandidaten einer Wahl stehen oft erst in der Versammlung fest.
drop policy "Members can view elections" on public.elections;
create policy "Members can view released elections" on public.elections
  for select to authenticated
  using (
    public.is_member(auth.uid())
    and (status <> 'draft' or public.has_permission(auth.uid(), 'elections.manage'))
  );

drop policy "Members can view candidates" on public.candidates;
create policy "Members can view candidates of released elections" on public.candidates
  for select to authenticated
  using (
    public.is_member(auth.uid())
    -- Die Unterabfrage unterliegt der Policy auf elections.
    and exists (select 1 from public.elections e where e.id = candidates.election_id)
  );

-- Umfragen im Forum können anonym sein. Wer wie gestimmt hat, sagt nur
-- forum_poll_results(), und die lässt bei anonymen Umfragen die Namen weg.
drop policy "Read votes" on public.forum_poll_votes;
drop policy "Own vote" on public.forum_poll_votes;
create policy "Own vote" on public.forum_poll_votes
  for all to authenticated
  using (user_id = auth.uid())
  with check (
    user_id = auth.uid()
    -- Nur zu Beiträgen, die das Mitglied sehen darf.
    and exists (select 1 from public.forum_posts p where p.id = forum_poll_votes.post_id)
  );

-- Ankündigungen schreibt nur, wer das Recht dazu hat; dann auch die Anhänge.
drop policy "Members can create announcement files" on public.announcement_files;
create policy "Perm: announcements.moderate create files" on public.announcement_files
  for insert to authenticated
  with check (public.has_permission(auth.uid(), 'announcements.moderate'));

create or replace function public.get_member_directory()
returns table(id uuid, display_name text, is_active boolean)
language sql stable security definer set search_path to 'public' as $$
  select p.id, p.display_name, p.is_active
  from public.profiles p
  where public.is_member(auth.uid())
    and exists (select 1 from public.user_roles ur where ur.user_id = p.id)
$$;

-- Diese Funktionen rufen nur andere Funktionen der Datenbank auf. Von außen
-- verrieten sie etwa, wer schon gewählt hat.
revoke execute on function
  public.has_voted(uuid, uuid),
  public.can_vote(uuid, uuid),
  public.get_user_vote_count(uuid, uuid),
  public.forum_thread_audience(uuid, uuid),
  public.ensure_event_thread(uuid),
  public.get_pending_application_count()
from public, anon, authenticated;

revoke execute on function
  public.remove_contribution_category(text),
  public.restore_contribution_category(text),
  public.statutes_options()
from public, anon;
grant execute on function
  public.remove_contribution_category(text),
  public.restore_contribution_category(text),
  public.statutes_options()
to authenticated;

-- Zweites Netz unter den Policies: Gäste schreiben nur das Kontaktformular
-- direkt, und Leeren ganzer Tabellen kennt keine Policy.
revoke insert, update, delete, truncate, references, trigger on all tables in schema public from anon;
grant insert on public.contact_messages to anon;
revoke truncate, references, trigger on all tables in schema public from authenticated;

-- Eine Anmeldung ohne Konto gehört niemandem, auch wenn die angegebene
-- E-Mail-Adresse einem Mitglied gehört: Die Adresse ist ungeprüft, und die
-- fremde Anmeldung stünde sonst anstelle der eigenen. Zuordnen kann sie, wer
-- den Termin verwaltet.
create or replace function public.submit_form_response(_token text, _name text, _email text, _answers jsonb)
returns text
language plpgsql security definer set search_path to 'public' as $$
declare
  _form_id uuid;
  _response_id uuid;
  _edit_token text;
  _answer jsonb;
begin
  if length(coalesce(_name, '')) > 200 or length(coalesce(_email, '')) > 320 then
    raise exception 'Name oder E-Mail zu lang';
  end if;
  if _answers is null or jsonb_typeof(_answers) <> 'array'
     or jsonb_array_length(_answers) > 300 or pg_column_size(_answers) > 200000 then
    raise exception 'Antwort zu umfangreich';
  end if;
  if not public.anfrage_erlaubt('formular', 30, interval '1 hour') then
    raise exception 'Zu viele Anmeldungen in kurzer Zeit – bitte später noch einmal versuchen';
  end if;

  select id into _form_id from public.event_forms where public_token = _token and is_open = true;
  if _form_id is null then
    raise exception 'Formular nicht gefunden oder geschlossen';
  end if;

  insert into public.event_form_responses (form_id, respondent_name, respondent_email, user_id)
  values (_form_id, _name, _email, auth.uid())
  returning id, edit_token into _response_id, _edit_token;

  for _answer in select * from jsonb_array_elements(_answers)
  loop
    insert into public.event_form_answers (response_id, field_id, value)
    values (_response_id, (_answer->>'field_id')::uuid, _answer->'value');
  end loop;

  return _edit_token;
end;
$$;
