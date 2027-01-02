-- Die neue Website vorab ansehen, ohne sie bearbeiten zu dürfen.
--
-- Der Vorstand soll sie beurteilen können, bevor sie online geht. Lesbar sind
-- damit allein die vorbereiteten Seiten (`neu/…`), ihre Übersetzungen und
-- Bilder, nicht andere unveröffentlichte Seiten oder laufende Entwürfe.

insert into public.permission_catalog (key, label, category, sort_order) values
  ('site.preview', 'Neue Website vorab ansehen', 'system', 945)
on conflict (key) do nothing;

-- Beisitzer gehören zum Vorstand, aber nicht zum vertretungsberechtigten,
-- den is_board meint.
insert into public.role_permissions (role, permission, granted)
select key, 'site.preview', true from public.role_catalog where is_board or key = 'herold'
on conflict (role, permission) do nothing;

create policy "Preview new website pages" on public.site_pages for select to authenticated
  using (slug like 'neu/%' and (select public.has_permission(auth.uid(), 'site.preview')));

create policy "Preview new website translations" on public.site_page_translations for select to authenticated
  using (
    (select public.has_permission(auth.uid(), 'site.preview'))
    and exists (select 1 from public.site_pages p where p.id = page_id and p.slug like 'neu/%')
  );

create policy "Preview new website images" on public.site_images for select to authenticated
  using (design = 'neu' and (select public.has_permission(auth.uid(), 'site.preview')));
