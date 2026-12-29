-- Abstimmungen im Entwurf (und ihre Optionen) sieht nur, wer Abstimmungen
-- verwaltet. Die Oberfläche blendete sie für alle anderen schon aus; die
-- Datenbank gab sie auf direkte Abfrage, etwa über den Claude-Zugang, aber
-- jedem Mitglied heraus. Kandidaten einer Wahl werden oft erst in der
-- Versammlung eingetragen und sollen vor dem Freischalten nicht bekannt sein.
drop policy if exists "Members can view elections" on public.elections;
create policy "Members can view released elections" on public.elections
  for select to authenticated
  using (
    is_member(auth.uid())
    and (status <> 'draft' or has_permission(auth.uid(), 'elections.manage'))
  );

drop policy if exists "Members can view candidates" on public.candidates;
create policy "Members can view candidates of released elections" on public.candidates
  for select to authenticated
  using (
    is_member(auth.uid())
    and exists (
      select 1 from public.elections e
      where e.id = candidates.election_id
        and (e.status <> 'draft' or has_permission(auth.uid(), 'elections.manage'))
    )
  );
