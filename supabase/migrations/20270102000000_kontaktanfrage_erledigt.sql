-- Kontaktanfragen lassen sich abhaken. Viele werden per Mail oder Telefon
-- beantwortet; ohne eigenen Vermerk warteten sie für immer auf eine Antwort.

alter table public.contact_messages
  add column done_at timestamptz,
  add column done_by uuid references public.profiles(id) on delete set null;

comment on column public.contact_messages.done_at is 'Wann jemand die Anfrage als erledigt abgehakt hat; leer, solange sie wartet';

-- Der Text einer Anfrage bleibt, wie er ankam: Ändern lässt sich nur der Vermerk.
revoke update on public.contact_messages from authenticated;
grant update (done_at, done_by) on public.contact_messages to authenticated;

create policy "Perm: contacts.reply marks done" on public.contact_messages
  for update to authenticated
  using ((select public.has_permission(auth.uid(), 'contacts.reply')))
  with check (
    (select public.has_permission(auth.uid(), 'contacts.reply'))
    and case when done_at is null then done_by is null else done_by = (select auth.uid()) end
  );

-- Niemand schickt eine Anfrage, die schon als erledigt ankommt und so nie gesehen wird.
drop policy "Anyone can send contact" on public.contact_messages;
create policy "Anyone can send contact" on public.contact_messages
  for insert to public
  with check (done_at is null and done_by is null);
