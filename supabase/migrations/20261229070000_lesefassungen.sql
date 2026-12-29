-- Lesefassungen: eine zweite, kleinere Datei zu einem grossen gescannten Buch.
--
-- Ein Scan mit 700 Seiten hat rund 500 MB; am Handy lädt das nicht. Der Lauf
-- „Quellen nachbearbeiten“ legt deshalb daneben eine kleinere Fassung mit
-- denselben Seiten und demselben Text ab. Das Original bleibt unverändert.
--
-- `of_size` ist die Grösse des Originals, aus dem die Fassung entstand. Passt
-- sie nicht mehr zur Quelle, ist die Fassung veraltet: Die App zeigt dann das
-- Original, und der nächste Lauf baut sie neu. `item_id` ist leer, wenn sich
-- eine kleinere Fassung nicht lohnt oder der Bau gescheitert ist.

create table public.source_reading_copies (
  source_id uuid primary key references public.sources(id) on delete cascade,
  item_id text,
  file_size bigint,
  of_size bigint not null,
  error text,
  tried_at timestamptz not null default now()
);

alter table public.source_reading_copies enable row level security;

create policy "Members can see reading copies" on public.source_reading_copies
  for select to authenticated
  using (public.is_member(auth.uid()));

revoke all on table public.source_reading_copies from anon, authenticated;
grant select on table public.source_reading_copies to authenticated;
grant all on table public.source_reading_copies to service_role;
