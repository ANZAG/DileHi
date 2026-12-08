-- Einzelne Seiten einer Quelle neu fotografieren.
--
-- Aus der Vorschau einer Quelle heraus fotografiert ein Mitglied die
-- schlechten Seiten neu. Der Scanner legt sie als kleines PDF in den
-- Posteingang und trägt hier ein, welche PDF-Seiten der Quelle sie ersetzen.
-- „Quellen nachbearbeiten“ (Modus auftraege, alle Viertelstunde) setzt sie
-- ein, liest ihren Text und löscht danach Eintrag und Datei im Posteingang.
-- Scheitert das, steht der Grund in `fehler` und der Lauf versucht es nicht
-- immer wieder.

create table public.source_page_jobs (
  id uuid primary key default gen_random_uuid(),
  source_id uuid not null references public.sources(id) on delete cascade,
  pages integer[] not null check (cardinality(pages) between 1 and 200),
  inbox_item_id text not null,
  error text,
  created_by uuid references auth.users(id) on delete set null default auth.uid(),
  created_at timestamptz not null default now()
);

create index source_page_jobs_source_id_idx on public.source_page_jobs (source_id);

alter table public.source_page_jobs enable row level security;

-- Alle Mitglieder sehen, dass an einer Quelle Seiten ausgetauscht werden –
-- sonst fotografiert sie ein Zweiter noch einmal.
create policy "Members can see page jobs" on public.source_page_jobs
  for select to authenticated
  using (public.is_member(auth.uid()));

-- Seiten ersetzen ändert die Datei der Quelle: also nur, wer sie auch sonst
-- ändern darf – wer sie angelegt hat, oder die Dateiablage-Verwaltung.
create policy "Members can order page jobs" on public.source_page_jobs
  for insert to authenticated
  with check (
    public.is_member(auth.uid())
    and created_by = auth.uid()
    and (
      exists (select 1 from public.sources s where s.id = source_id and s.created_by = auth.uid())
      or public.has_permission(auth.uid(), 'system.integrations')
    )
  );

-- Wer bestellt hat, darf einen gescheiterten Auftrag wieder wegnehmen.
create policy "Members can drop own page jobs" on public.source_page_jobs
  for delete to authenticated
  using (created_by = auth.uid());

revoke all on table public.source_page_jobs from anon;
grant select, insert, delete on table public.source_page_jobs to authenticated;
grant all on table public.source_page_jobs to service_role;

-- Der Lauf geht jetzt alle Viertelstunde. Scheitert das Lesen einer Datei,
-- versucht er es erst am nächsten Tag wieder – nicht viermal in der Stunde.
alter table public.source_text_jobs add column tried_at timestamptz;
