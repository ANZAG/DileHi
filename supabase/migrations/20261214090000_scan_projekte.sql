-- Angefangene Bücher des Scanners, gesichert in SharePoint.
--
-- Während jemand scannt, gehen Fotos, Seiten und der Stand der Sitzung
-- nach und nach in den SharePoint-Ordner „Scanner/<id>“. So lässt sich
-- ein Buch auf einem anderen Gerät fortsetzen (etwa am Rechner sichten),
-- und ein volles oder verlorenes Handy kostet nicht das halbe Buch. Hier
-- steht nur, welche Bücher offen sind; die Dateien liegen in SharePoint.
-- Ist das PDF hochgeladen, verschwinden Eintrag und Ordner.

create table public.scan_projects (
  id uuid primary key default gen_random_uuid(),
  created_by uuid not null references auth.users(id) on delete cascade default auth.uid(),
  title text not null default '' check (char_length(title) <= 300),
  pages integer not null default 0 check (pages >= 0),
  device text check (device in ('handy', 'rechner')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index scan_projects_created_by_idx on public.scan_projects (created_by);

alter table public.scan_projects enable row level security;

-- Ein angefangenes Buch gehört dem, der es scannt.
create policy "Members manage own scan projects" on public.scan_projects
  for all to authenticated
  using (created_by = auth.uid() and public.is_member(auth.uid()))
  with check (created_by = auth.uid() and public.is_member(auth.uid()));

revoke all on table public.scan_projects from anon;
grant select, insert, update, delete on table public.scan_projects to authenticated;
grant all on table public.scan_projects to service_role;
