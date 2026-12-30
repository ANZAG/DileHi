-- Grosse Bücher zusätzlich in kleinen Teilen.
--
-- Programme, die ein Buch aus SharePoint lesen (etwa Claude über seinen
-- Microsoft-365-Konnektor), öffnen nur kleine Dateien. Der Lauf „Quellen
-- nachbearbeiten“ legt deshalb neben der Lesefassung einen Ordner mit
-- demselben Buch in Teilen ab.
--
-- `parts_of_size` ist die Grösse des Originals, aus dem die Teile entstanden,
-- wie `of_size` bei der Lesefassung. `parts_tried_at` ohne passende Grösse
-- heisst: gescheitert, später noch einmal.

alter table public.source_reading_copies
  add column if not exists parts_folder_id text,
  add column if not exists parts_of_size bigint,
  add column if not exists parts_tried_at timestamptz;
