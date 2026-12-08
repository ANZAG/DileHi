-- Scans vom Handy, deren Text nachts der Server liest.
--
-- Am Handy liest der Scanner nur die ersten Seiten (für Titel und Autor);
-- die Texterkennung des ganzen Buches kostete dort Akku und Speicher. Beim
-- Hochladen trägt er die Datei hier ein, und der nächtliche Lauf von
-- „Quellen nachbearbeiten“ (Modus nachts) ergänzt die Textebene im PDF und
-- den Suchtext. Ist das geschehen, löscht er den Eintrag.
--
-- Wie der Suchtext hängt der Auftrag an der DATEI (Kennung in SharePoint):
-- Ein Scan im Posteingang wartet, bis er im Eingangskorb einer Quelle
-- zugeordnet ist – die Kennung bleibt dabei dieselbe.

create table public.source_text_jobs (
  file_key text primary key,
  created_by uuid references auth.users(id) on delete set null default auth.uid(),
  created_at timestamptz not null default now()
);

alter table public.source_text_jobs enable row level security;

-- Eintragen darf jedes Mitglied, das scannt; lesen und löschen nur der
-- Server (service_role über die Edge Function quellen-werkstatt).
create policy "Members can order server text" on public.source_text_jobs
  for insert to authenticated
  with check (public.is_member(auth.uid()) and created_by = auth.uid());

revoke all on table public.source_text_jobs from anon;
grant insert on table public.source_text_jobs to authenticated;
grant all on table public.source_text_jobs to service_role;
