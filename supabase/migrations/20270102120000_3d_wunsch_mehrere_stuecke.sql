-- Ein 3D-Wunsch kann mehrere Stücke nennen, jedes mit eigenen Maßen.
alter table public.library_requests drop constraint library_requests_measures_check;
alter table public.library_requests add constraint library_requests_measures_check check (length(measures) <= 4000);
