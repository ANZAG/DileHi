-- Dateien aus dem Eingangskorb lesen lassen.
--
-- Wer im Eingangskorb eine Datei einer Quelle zuordnet, bestellt damit auch
-- das Lesen (Edge Function sharepoint-files, Aktion claim). Anders als bei
-- einem Scan vom Handy bleibt die Datei dabei, wie sie ist: Es geht nur um
-- den Suchtext, wie bei „Quellen nachbearbeiten“ im Modus text. Ein Digitalisat
-- aus einer Bibliothek bekommt also weder eine neue Textebene noch Hinweise
-- zum Nachfotografieren.

alter table public.source_text_jobs
  add column nur_suchtext boolean not null default false;

comment on column public.source_text_jobs.nur_suchtext is
  'Nur den Suchtext bilden, die Datei nicht ersetzen (Datei aus dem Eingangskorb).';
