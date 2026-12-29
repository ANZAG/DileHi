-- Ankündigungen auf der Pinnwand schreibt nur, wer sie auch moderieren darf –
-- so zeigt es der Mitgliederbereich schon immer. Die Datenbank ließ bisher
-- jedes Mitglied schreiben; über die Schnittstelle (etwa den Claude-Zugang)
-- ginge damit mehr, als die Oberfläche anbietet.
drop policy if exists "Members can create announcements" on public.announcements;

create policy "Perm: announcements.moderate insert" on public.announcements
  for insert to authenticated
  with check (has_permission(auth.uid(), 'announcements.moderate') and created_by = auth.uid());
