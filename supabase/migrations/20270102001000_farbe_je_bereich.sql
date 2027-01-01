-- Im Mitgliederbereich wählt jedes Mitglied selbst, ob alle Seiten im Goldton
-- stehen oder jeder Bereich in seiner eigenen hellen Farbe. Die Wahl hängt am
-- Konto, damit sie auf jedem Gerät gilt.
alter table public.profiles
  add column area_colors boolean not null default false;

comment on column public.profiles.area_colors is 'Jeder Bereich in eigener Farbe statt überall im Goldton';
