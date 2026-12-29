-- Wer über den Claude-Zugang eine Themenseite anlegt, behält sie: Nur diese
-- Person kann sie darüber ändern. Geschrieben wird die Tabelle allein von der
-- Edge Function mcp; ein Feld in der Datei in SharePoint taugt dafür nicht.
create table public.library_topic_authors (
  topic_id text primary key,
  created_by uuid not null references auth.users(id) on delete cascade,
  item_id text,
  created_at timestamptz not null default now()
);
alter table public.library_topic_authors enable row level security;
revoke all on public.library_topic_authors from anon, authenticated;
