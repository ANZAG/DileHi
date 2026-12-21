-- Seiten, die nach dem Lesen auf dem Server neu fotografiert werden sollten.
--
-- Den Text eines Scans liest der Server, auf welchem Gerät auch immer
-- fotografiert wurde. Dabei prüft er jede Seite: Liest sich eine Textseite
-- kaum (verwackelt, unscharf) oder steht sie auf dem Kopf, kommt sie hierher.
-- Die Quelle zeigt die Liste mit „Neu fotografieren“; Handy und Rechner sehen
-- so dieselbe Prüfung. Sind die Seiten ersetzt, prüft der Server sie neu und
-- nimmt sie aus der Liste.

create table public.source_page_checks (
  source_id uuid not null references public.sources(id) on delete cascade,
  page integer not null check (page >= 1),
  reason text not null check (reason in ('unscharf', 'kopf')),
  created_at timestamptz not null default now(),
  primary key (source_id, page)
);

alter table public.source_page_checks enable row level security;

create policy "Members can see page checks" on public.source_page_checks
  for select to authenticated
  using (public.is_member(auth.uid()));

-- Wegnehmen (etwa einen Fehlalarm auf einem dicht gesetzten Register) darf,
-- wer die Seiten auch ersetzen dürfte.
create policy "Members can drop page checks" on public.source_page_checks
  for delete to authenticated
  using (
    public.is_member(auth.uid())
    and (
      exists (select 1 from public.sources s where s.id = source_id and s.created_by = auth.uid())
      or public.has_permission(auth.uid(), 'system.integrations')
    )
  );

revoke all on table public.source_page_checks from anon;
grant select, delete on table public.source_page_checks to authenticated;
grant all on table public.source_page_checks to service_role;
