-- Zelte des Vereins und ihr Standardaufbau.
--
-- Bisher standen Zelte und Aufstellung fest im Programm: ein anderer Verein
-- hätte beides nur im Code ändern können. Jetzt pflegt sie, wer Veranstaltungen
-- betreut.
--
-- `place` ist der Platz im Standardaufbau: Mitte in Metern, Drehung in Grad.
-- Jeder neue Lagerplan beginnt damit. Ohne Wert findet das Zelt von selbst
-- einen Platz.
--
-- `id` ist Text, weil gespeicherte Lagerpläne die bisherigen Kennungen nennen.
-- Aus demselben Grund wird ein Zelt nicht gelöscht, sondern ausgemustert.

create table public.club_tents (
  id text primary key default gen_random_uuid()::text,
  name text not null check (btrim(name) <> '' and length(name) <= 80),
  shape text not null check (shape in ('circle', 'rect')),
  diameter numeric check (diameter > 0 and diameter <= 100),
  length numeric check (length > 0 and length <= 100),
  width numeric check (width > 0 and width <= 100),
  guy_rope numeric not null default 0 check (guy_rope >= 0 and guy_rope <= 20),
  place jsonb check (place is null or jsonb_typeof(place) = 'object'),
  retired boolean not null default false,
  created_at timestamptz not null default now(),
  constraint club_tents_masse check (
    case shape when 'circle' then diameter is not null else length is not null and width is not null end
  )
);

alter table public.club_tents enable row level security;

create policy "Members can see club tents" on public.club_tents
  for select to authenticated
  using ((select public.is_member(auth.uid())));

create policy "Perm: events.moderate add club tents" on public.club_tents
  for insert to authenticated
  with check ((select public.has_permission(auth.uid(), 'events.moderate')));

create policy "Perm: events.moderate change club tents" on public.club_tents
  for update to authenticated
  using ((select public.has_permission(auth.uid(), 'events.moderate')))
  with check ((select public.has_permission(auth.uid(), 'events.moderate')));

revoke all on table public.club_tents from anon, authenticated;
grant select, insert, update on table public.club_tents to authenticated;
grant all on table public.club_tents to service_role;

-- Alle Plätze in einem Zug: Ein halb gespeicherter Aufbau stünde ineinander.
-- Ohne eigene Rechte – wer die Zelte nicht ändern darf, ändert auch hier nichts.
create function public.save_club_tent_places(_places jsonb)
returns void
language sql
security invoker
set search_path to 'public'
as $$
  update public.club_tents set place = _places -> id where not retired;
$$;

revoke all on function public.save_club_tent_places(jsonb) from public, anon;
grant execute on function public.save_club_tent_places(jsonb) to authenticated;

-- Die bisherigen vier samt ihrer Aufstellung. Eine neue Installation hat noch
-- keine Mitglieder und beginnt mit einer leeren Liste.
insert into public.club_tents (id, name, shape, diameter, length, width, guy_rope, place, created_at)
select z.id, z.name, z.shape, z.diameter, z.length, z.width, z.guy_rope,
       jsonb_build_object('cx', z.cx, 'cy', z.cy, 'angle', 0), now() + z.nr * interval '1 millisecond'
  from (values
    (1, 'kuechenzelt', 'Küchenzelt', 'rect', null::numeric, 6::numeric, 3::numeric, 1::numeric, 2.5::numeric, 4::numeric),
    (2, 'versorgung_klein', 'Versorgungszelt klein', 'circle', 5, null, null, 0, 2.5, 11.5),
    (3, 'versorgung_gross', 'Versorgungszelt groß', 'rect', null, 6, 4, 0, 2, 18),
    (4, 'scheune', 'Scheune', 'rect', null, 8, 8, 1.5, 11.5, 5.5)
  ) as z(nr, id, name, shape, diameter, length, width, guy_rope, cx, cy)
 where exists (select 1 from public.profiles);
