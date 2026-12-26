-- Englische und französische Fassung der Stellen, die 20261226010000
-- geändert hat (DeepL, danach an die Wortwahl der übrigen Übersetzung
-- angeglichen).

-- Ersetzt ganze Feldwerte im gespeicherten Inhalt einer Übersetzung.
-- Verglichen wird mit der JSON-Schreibweise, damit Anführungszeichen passen.
-- Als aktuell und geprüft gilt die Übersetzung nur, wenn jede Stelle gefunden
-- wurde; eine von Hand inzwischen geänderte Stelle bleibt stehen, wird als
-- Warnung gemeldet, und die Übersetzung bleibt als veraltet markiert.
create or replace function pg_temp.uebersetze(seite text, sprache text, paare text[][]) returns void
language plpgsql as $$
declare
  seiten_id uuid;
  inhalt text;
  alt text;
  neu text;
  vollstaendig boolean := true;
  i int;
begin
  select t.page_id, t.content::text into seiten_id, inhalt
  from public.site_page_translations t
  join public.site_pages s on s.id = t.page_id
  where s.slug = seite and t.lang = sprache;
  if inhalt is null then return; end if;
  for i in 1 .. array_length(paare, 1) loop
    alt := to_jsonb(paare[i][1])::text;
    alt := substr(alt, 2, length(alt) - 2);
    neu := to_jsonb(paare[i][2])::text;
    neu := substr(neu, 2, length(neu) - 2);
    if position(alt in inhalt) = 0 then
      raise warning 'Seite % (%): Textstelle nicht gefunden: %', seite, sprache, left(paare[i][1], 80);
      vollstaendig := false;
    else
      inhalt := replace(inhalt, alt, neu);
    end if;
  end loop;
  update public.site_page_translations
  set content = inhalt::jsonb,
      is_machine = false,
      is_stale = not vollstaendig,
      reviewed_at = case when vollstaendig then now() else reviewed_at end
  where page_id = seiten_id and lang = sprache;
end $$;

-- Wie in 20261226010000: Überschrift eines einzelnen Bausteins und ein
-- Baustein hinter einem anderen.
create or replace function pg_temp.ueberschrift(inhalt jsonb, baustein text, alt text, neu text) returns jsonb
language sql as $$
  select case when inhalt ? 'content' then jsonb_set(inhalt, '{content}', coalesce((
    select jsonb_agg(
      case when b->'props'->>'id' = baustein and b->'props'->>'ueberschrift' = alt
        then jsonb_set(b, '{props,ueberschrift}', to_jsonb(neu)) else b end
      order by i)
    from jsonb_array_elements(inhalt->'content') with ordinality x(b, i)), '[]'::jsonb))
  else inhalt end
$$;

create or replace function pg_temp.dahinter(inhalt jsonb, vorgaenger text, neu jsonb) returns jsonb
language sql as $$
  select case
    when not (inhalt ? 'content') or inhalt->'content' @> '[{"type": "Auftritte"}]' then inhalt
    else jsonb_set(inhalt, '{content}', (
      select jsonb_agg(e order by o)
      from (
        select b as e, i * 2 as o from jsonb_array_elements(inhalt->'content') with ordinality x(b, i)
        union all
        select neu, i * 2 + 1 from jsonb_array_elements(inhalt->'content') with ordinality x(b, i)
        where b->'props'->>'id' = vorgaenger
      ) y))
  end
$$;

select pg_temp.uebersetze('startseite', 'en', array[
  [$t$<p>Since 2011, our Wiesbaden-based association has been portraying people from the Nassau region: around 1300, in 1815 and in 1916/17. We reconstruct their clothing and equipment from archaeological finds, pictures and written sources.</p>$t$,
   $t$<p>We are a Wiesbaden-based association portraying people from the Nassau region: around 1300, in 1815 and in 1916/17. We reconstruct their clothing and equipment from archaeological finds, pictures and written sources. We have been developing our portrayals together since 2011, and have been a registered association since 2013.</p>$t$]
]);
select pg_temp.uebersetze('startseite', 'fr', array[
  [$t$<p>Depuis 2011, notre association de Wiesbaden fait revivre des habitants de la région de Nassau : vers 1300, en 1815 et en 1916/17. Nous reconstituons leurs vêtements et leur équipement d'après des découvertes archéologiques, des images et des sources écrites.</p>$t$,
   $t$<p>Nous sommes une association de Wiesbaden et faisons revivre des habitants de la région de Nassau : vers 1300, en 1815 et en 1916/17. Nous reconstituons leurs vêtements et leur équipement d'après des découvertes archéologiques, des images et des sources écrites. Nous élaborons ensemble nos reconstitutions depuis 2011 et sommes une association inscrite au registre depuis 2013.</p>$t$]
]);

update public.site_page_translations t
set seo_description = v.neu, is_stale = false, is_machine = false, reviewed_at = now()
from public.site_pages s, (values
  ('en', 'Since 2011, as a Wiesbaden-based association, we have been researching and communicating the history of the Nassau region in an authentic and source-based manner.',
         'Living history from Wiesbaden: since 2011 we have been researching and presenting the history of the Nassau region from the sources, and since 2013 as a registered association.'),
  ('fr', $t$Depuis 2011, notre association, basée à Wiesbaden, mène des recherches et diffuse des informations sur l'histoire de la région de Nassau, de manière authentique et en s'appuyant sur des sources historiques.$t$,
         $t$Living History à Wiesbaden : depuis 2011, nous étudions et présentons l'histoire de la région de Nassau à partir des sources, depuis 2013 en tant qu'association inscrite au registre.$t$)
) as v(lang, alt, neu)
where s.id = t.page_id and s.slug = 'verein' and t.lang = v.lang and t.seo_description = v.alt;

select pg_temp.uebersetze('epochen/mittelalter', 'en', array[
  [$t$administering their lands from Idstein to the Rhine, and one of them has sat on the German throne since 1292.$t$,
   $t$administering their lands from Idstein to the Rhine, and from 1292 to 1298 one of them, Adolf of Nassau, is German king.$t$]
]);
select pg_temp.uebersetze('epochen/mittelalter', 'fr', array[
  [$t$administrent leurs terres qui s'étendent d'Idstein jusqu'au Rhin, et l'un d'entre eux occupe le trône royal allemand depuis 1292.$t$,
   $t$administrent leurs terres qui s'étendent d'Idstein jusqu'au Rhin ; de 1292 à 1298, l'un d'entre eux, Adolphe de Nassau, est roi d'Allemagne.$t$]
]);

select pg_temp.uebersetze('fuer-veranstalter', 'en', array[
  [$t$Visitors can ask questions and look at items up close.</p>$t$,
   $t$Visitors can ask questions and look at items up close.</p><p>Regular features include, for example, the medieval banquet, ‘Arming a Knight’ (putting on a knight’s armour), historical fashion shows and craft demonstrations.</p>$t$],
  [$t$<p>Our focus is the Wiesbaden area and the historic Nassauer Land, roughly today’s Rheingau-Taunus and Lahn-Dill districts and the neighbouring areas. All three portrayals are set in this region.</p>$t$,
   $t$<p>Our focus is the Wiesbaden area and the historic Nassauer Land, roughly today’s Rheingau-Taunus, Main-Taunus, Limburg-Weilburg, Lahn-Dill and Rhein-Lahn districts and the neighbouring areas. All three portrayals are set in this region.</p>$t$]
]);
select pg_temp.uebersetze('fuer-veranstalter', 'fr', array[
  [$t$Les visiteurs peuvent poser des questions et observer les pièces de près.</p>$t$,
   $t$Les visiteurs peuvent poser des questions et observer les pièces de près.</p><p>Parmi les temps forts du programme figurent par exemple le banquet médiéval, « Arming a Knight » (l’habillage d’un chevalier), des défilés de mode historiques et des démonstrations d’artisanat.</p>$t$],
  [$t$<p>Notre zone d’action principale est la région de Wiesbaden et le Nassauer Land historique, soit en gros les arrondissements actuels du Rheingau-Taunus et du Lahn-Dill et les régions voisines. Nos trois reconstitutions se situent dans cette région.</p>$t$,
   $t$<p>Notre zone d’action principale est la région de Wiesbaden et le Nassauer Land historique, soit en gros les arrondissements actuels du Rheingau-Taunus, du Main-Taunus, de Limburg-Weilburg, du Lahn-Dill et du Rhein-Lahn et les régions voisines. Nos trois reconstitutions se situent dans cette région.</p>$t$]
]);

update public.site_page_translations t
set content = pg_temp.dahinter(
      pg_temp.ueberschrift(t.content, 'Darstellungen-921d4e46', v.alt, v.neu),
      'Textabschnitt-9978df4a',
      jsonb_build_object('type', 'Auftritte', 'props', jsonb_build_object(
        'id', 'Auftritte-5e1d2c7a', 'ueberschrift', v.auftritte, 'einleitung', '', 'ausKalender', 'ja',
        'auftritte', '[]'::jsonb, 'breite', 'schmal', 'abstandOben', 'klein', 'abstandUnten', 'klein')))
from public.site_pages s, (values
  ('en', 'Our portrayals', 'What we show in detail', 'Where we have appeared'),
  ('fr', 'Nos reconstitutions', 'Ce que nous présentons en détail', 'Où nous sommes déjà intervenus')
) as v(lang, alt, neu, auftritte)
where s.id = t.page_id and s.slug = 'fuer-veranstalter' and t.lang = v.lang;
