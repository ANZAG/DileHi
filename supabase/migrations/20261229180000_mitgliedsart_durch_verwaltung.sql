-- An der Mitgliedsart hängt der Beitragssatz. Wer wechseln möchte, sagt es dem
-- Vorstand; eingetragen wird es in der Mitgliederverwaltung. Bleibt auth.uid()
-- leer, schreibt der Dienstschlüssel (Edge Functions, Migrationen, Sicherung).
create or replace function public.profil_verwaltungsfelder_schuetzen()
 returns trigger
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
begin
  if auth.uid() is null or has_permission(auth.uid(), 'members.manage') then
    return new;
  end if;
  if new.entry_date is distinct from old.entry_date
     or new.exit_date is distinct from old.exit_date
     or new.is_active is distinct from old.is_active
     or new.membership_type is distinct from old.membership_type then
    raise exception 'Mitgliedsart, Eintritt, Austritt und Status ändert nur die Mitgliederverwaltung'
      using errcode = '42501';
  end if;
  return new;
end;
$function$;

revoke all on function public.profil_verwaltungsfelder_schuetzen() from public, anon, authenticated;
