-- Anrede auf den öffentlichen Seiten: Veranstalter werden gesiezt, wer
-- mitmachen möchte, wird geduzt – in allen Sprachen. Dazu Anführungszeichen,
-- die mit „ öffnen, aber mit " schließen, und ein dunklerer Ton für die
-- Vereinsfarbe als Schrift, weil #dc9832 auf hellem Grund unter 3:1 bleibt.

-- Die Übersetzungen werden hier mit angepasst. Ohne diese Merkliste würde der
-- Auslöser auf site_pages sie als veraltet kennzeichnen.
create temp table uebersetzung_vorher as
  select page_id, lang, is_stale from public.site_page_translations;

create function pg_temp.ersetze(inhalt jsonb, paare text[][]) returns jsonb
language plpgsql as $$
declare
  text_ text := inhalt::text;
  i int;
begin
  if inhalt is null then return null; end if;
  for i in 1 .. array_length(paare, 1) loop
    text_ := replace(text_, paare[i][1], paare[i][2]);
  end loop;
  return text_::jsonb;
end $$;

update public.site_pages
set content = pg_temp.ersetze(content, array[
      ['Geschichte begeistert Sie – und vielleicht möchten Sie mehr als nur zuschauen?',
       'Geschichte begeistert dich – und vielleicht möchtest du mehr als nur zuschauen?'],
      ['Hier findet ihr unsere öffentlichen Auftritte und Veranstaltungen.',
       'Unsere nächsten öffentlichen Auftritte und Veranstaltungen.']
    ]),
    draft_content = pg_temp.ersetze(draft_content, array[
      ['Geschichte begeistert Sie – und vielleicht möchten Sie mehr als nur zuschauen?',
       'Geschichte begeistert dich – und vielleicht möchtest du mehr als nur zuschauen?'],
      ['Hier findet ihr unsere öffentlichen Auftritte und Veranstaltungen.',
       'Unsere nächsten öffentlichen Auftritte und Veranstaltungen.']
    ])
where slug = 'startseite';

update public.site_page_translations t
set content = pg_temp.ersetze(t.content, array[
      ['Here you can find our public appearances and events.',
       'Our upcoming public appearances and events.']
    ])
from public.site_pages p
where p.id = t.page_id and p.slug = 'startseite' and t.lang = 'en';

update public.site_page_translations t
set content = pg_temp.ersetze(t.content, array[
      ['L''histoire vous passionne – et peut-être souhaitez-vous faire plus que simplement observer ?',
       'L''histoire te passionne – et peut-être souhaites-tu faire plus que simplement observer ?'],
      ['Vous trouverez ici nos apparitions publiques et nos événements.',
       'Nos prochaines apparitions publiques et nos événements.']
    ])
from public.site_pages p
where p.id = t.page_id and p.slug = 'startseite' and t.lang = 'fr';

update public.site_page_translations t
set content = pg_temp.ersetze(t.content, array[
      ['Vous avez des questions sur l’adhésion ou sur l’association ?',
       'Tu as des questions sur l’adhésion ou sur l’association ?'],
      ['En devenant membre de notre association, vous intégrez',
       'En devenant membre de notre association, tu intègres'],
      ['Ce que vous devriez apporter',
       'Ce que tu devrais apporter'],
      ['La volonté de vous impliquer activement et de mener vos propres projets',
       'La volonté de t’impliquer activement et de mener tes propres projets'],
      ['nous vous répondrons, vous inviterons à l’une de nos réunions et vous pourrez vous faire votre propre idée',
       'nous te répondrons, t’inviterons à l’une de nos réunions et tu pourras te faire ta propre idée']
    ])
from public.site_pages p
where p.id = t.page_id and p.slug = 'verein' and t.lang = 'fr';

-- Im JSON-Text steht das schließende Zeichen als \". Als E-Zeichenkette,
-- damit der Rückstrich nicht von standard_conforming_strings abhängt.
update public.site_pages
set content = regexp_replace(content::text, E'„([^“"\\\\]{1,80})\\\\"', E'„\\1“', 'g')::jsonb,
    draft_content = regexp_replace(draft_content::text, E'„([^“"\\\\]{1,80})\\\\"', E'„\\1“', 'g')::jsonb
where content::text ~ E'„[^“"\\\\]{1,80}\\\\"' or draft_content::text ~ E'„[^“"\\\\]{1,80}\\\\"';

update public.profile_fields
set description = regexp_replace(description, '„([^“"]{1,80})"', E'„\\1“', 'g')
where description ~ '„[^“"]{1,80}"';

update public.site_page_translations t
set is_stale = v.is_stale
from uebersetzung_vorher v
where v.page_id = t.page_id and v.lang = t.lang and t.is_stale is distinct from v.is_stale;

update public.app_settings
set color_accent_text = '#8d5e17'
where color_accent_text is null;

drop table uebersetzung_vorher;
