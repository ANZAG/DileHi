-- Das PDF eines gescannten Buches baut der Server.
--
-- Ein dickes Buch (700 Seiten und mehr) als PDF im Browser zu bauen, sprengt
-- den Speicher eines Handys. Alle Seiten liegen ohnehin schon in der
-- Sicherung (SharePoint-Ordner „Scanner/<id>“). Ist das Buch fertig, trägt
-- das Gerät hier nur den Auftrag ein; „Quellen nachbearbeiten“ baut daraus
-- das PDF, legt es ab, trägt die Quelle ein, liest den Text und löscht
-- danach Ordner und Eintrag.
--
-- Den Auftrag stellt der Nutzer (finish_requested_at), alles Übrige schreibt
-- nur der Server. Deshalb darf der Nutzer nur einzelne Spalten ändern: Wer
-- finish_item_id setzen könnte, könnte eine fremde Datei als seine Quelle
-- eintragen lassen. Ein neuer Versuch nach einem Fehler ist ein neuer
-- Auftrag mit späterem Zeitpunkt; der Fehler gilt nur, solange er jünger ist.

alter table public.scan_projects
  add column finish_requested_at timestamptz,
  add column finish_failed_at timestamptz,
  add column finish_error text check (char_length(finish_error) <= 500),
  add column finish_item_id text;

revoke insert, update on table public.scan_projects from authenticated;
grant insert (title, pages, device) on table public.scan_projects to authenticated;
grant update (title, pages, device, updated_at, finish_requested_at) on table public.scan_projects to authenticated;
