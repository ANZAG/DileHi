-- Eine Anwendung wie Claude bekommt bei der Anmeldung einen Zugangsschlüssel mit
-- allen Rechten des Mitglieds. Direkt an Datenbank und Dateiablage darf sie
-- damit nichts: Nur der Claude-Zugang (Edge Function mcp) reicht den Schlüssel
-- durch, und dessen Werkzeuge kennen weder Löschen noch Veröffentlichen noch
-- Abstimmen. Der Claude-Zugang weist sich dafür mit einem Geheimnis aus, das
-- nur er lesen darf.

create schema if not exists intern;
revoke all on schema intern from public;

create table intern.mcp_schluessel (
  einzig boolean primary key default true check (einzig),
  wert text not null
);
alter table intern.mcp_schluessel enable row level security;
insert into intern.mcp_schluessel (wert) values (encode(extensions.gen_random_bytes(32), 'hex'));

create function public.mcp_schluessel() returns text
language sql stable security definer set search_path = '' as
  $$ select wert from intern.mcp_schluessel $$;
revoke all on function public.mcp_schluessel() from public, anon, authenticated;
grant execute on function public.mcp_schluessel() to service_role;

-- Läuft vor jeder Anfrage an die Datenbank-Schnittstelle. Die Sitzung wird
-- mitgeprüft, damit „Trennen“ sofort wirkt und nicht erst, wenn der Schlüssel abläuft.
create function intern.anfrage_pruefen() returns void
language plpgsql security definer set search_path = '' as $$
declare
  angaben jsonb := nullif(current_setting('request.jwt.claims', true), '')::jsonb;
begin
  if angaben ->> 'client_id' is null then
    return;
  end if;
  if (nullif(current_setting('request.headers', true), '')::json ->> 'x-ding-mcp')
       is distinct from (select wert from intern.mcp_schluessel)
     or not exists (select 1 from auth.sessions s where s.id = (angaben ->> 'session_id')::uuid)
  then
    raise insufficient_privilege using message = 'Dieser Zugang gilt nur für die verbundene Anwendung';
  end if;
end $$;
revoke all on function intern.anfrage_pruefen() from public;
-- Jede Rolle der Schnittstelle muss sie aufrufen können, sonst scheiterte jede Anfrage.
grant usage on schema intern to public;
grant execute on function intern.anfrage_pruefen() to public;

alter role authenticator set pgrst.db_pre_request = 'intern.anfrage_pruefen';
notify pgrst, 'reload config';
notify pgrst, 'reload schema';

-- Die Dateiablage geht nicht über die Schnittstelle oben und braucht ihre eigene Sperre.
create policy "Verbundene Anwendungen ohne Dateizugriff" on storage.objects
  as restrictive for all to authenticated
  using (auth.jwt() ->> 'client_id' is null)
  with check (auth.jwt() ->> 'client_id' is null);
