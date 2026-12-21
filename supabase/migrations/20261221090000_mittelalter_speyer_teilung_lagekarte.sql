-- Seite „Spätmittelalter in Nassau“: zwei sachliche Fehler und die Lagekarte.
--
-- - Nach Speyer überführen ließ Adolf 1309 König Heinrich VII., nicht sein
--   Sohn Gerlach. Zuerst lag er im Kloster Rosenthal; das Königskreuz bei
--   Göllheim ließ seine Witwe Imagina errichten.
-- - Eine Teilung der Grafschaft 1303 gab es nicht. Geteilt wurde 1255 (so auch
--   der Zeitstrahl der Startseite), die walramischen Lande dann 1355 unter
--   Adolfs Enkeln.
-- - Nach dem Abschnitt über die Teilung steht die Lagekarte „Nassau um 1300“.
--
-- Deutsch, Englisch und Französisch bekommen dieselben Änderungen; danach
-- gelten die Übersetzungen als geprüft.

-- Ersetzt ganze Textstellen. Verglichen wird mit der JSON-Schreibweise des
-- Textes, damit Anführungszeichen im Inhalt passen. Eine Stelle, die der
-- Verein inzwischen selbst umgeschrieben hat, bleibt stehen und wird als
-- Warnung gemeldet.
create or replace function pg_temp.ersetze(inhalt text, ort text, paare text[][]) returns text
language plpgsql as $$
declare
  alt text;
  neu text;
  i int;
begin
  for i in 1 .. array_length(paare, 1) loop
    alt := to_jsonb(paare[i][1])::text;
    alt := substr(alt, 2, length(alt) - 2);
    neu := to_jsonb(paare[i][2])::text;
    neu := substr(neu, 2, length(neu) - 2);
    if position(alt in inhalt) = 0 then
      raise warning '%: Textstelle nicht gefunden: %', ort, left(paare[i][1], 80);
    else
      inhalt := replace(inhalt, alt, neu);
    end if;
  end loop;
  return inhalt;
end $$;

-- Setzt den Baustein hinter den Baustein mit der ID `nach`. Steht schon eine
-- Lagekarte auf der Seite oder fehlt der Baustein `nach`, bleibt der Inhalt,
-- wie er ist.
create or replace function pg_temp.mit_baustein(inhalt jsonb, nach text, baustein jsonb) returns jsonb
language sql immutable as $$
  select case
    when exists (select 1 from jsonb_array_elements(inhalt->'content') b where b->>'type' = 'Lagekarte')
      or not exists (select 1 from jsonb_array_elements(inhalt->'content') b where b->'props'->>'id' = nach)
    then inhalt
    else jsonb_set(inhalt, '{content}', (
      select jsonb_agg(e order by nr, teil)
      from jsonb_array_elements(inhalt->'content') with ordinality as b(element, nr),
           lateral (
             select element as e, 0 as teil
             union all
             select baustein, 1 where element->'props'->>'id' = nach
           ) x
    ))
  end
$$;

create temp table lagekarte (lang text primary key, baustein jsonb not null);
insert into lagekarte
select lang, jsonb_build_object('type', 'Lagekarte', 'props', jsonb_build_object(
  'id', 'Lagekarte-5c1e2a90',
  'zeit', '1300',
  'bildunterschrift', unterschrift,
  'kartenbreite', 'mittel',
  'breite', 'schmal',
  'abstandOben', 'klein',
  'abstandUnten', 'klein'))
from (values
  ('de', 'Nassau um 1300: der Besitz der walramischen Linie zwischen Lahn und Rhein'),
  ('en', 'Nassau around 1300: the lands of the Walram line between the Lahn and the Rhine'),
  ('fr', 'Nassau vers 1300 : les terres de la lignée de Walram entre la Lahn et le Rhin')
) as v(lang, unterschrift);

create temp table korrekturen (lang text primary key, paare text[][] not null);
insert into korrekturen values
  ('de', array[
    [$t$Sein Sohn Gerlach I. lässt ihn 1309 nach Speyer überführen und errichtet an der Stelle seines Todes das älteste erhaltene Flurkreuz der Pfalz.$t$,
     $t$Er wird zunächst im Kloster Rosenthal beigesetzt; 1309 lässt König Heinrich VII. ihn in den Dom zu Speyer überführen. An der Stelle seines Todes lässt seine Witwe Imagina das Königskreuz errichten.$t$],
    [$t$<h3>Die Teilung der Grafschaft 1303</h3><p>1303 wird die Grafschaft Nassau geteilt. Die walramische Linie erhält Wiesbaden, Idstein und Sonnenberg; daraus gehen später Nassau-Weilburg und Nassau-Idstein hervor. Danach ist Nassau wieder eine mittelgroße Grafschaft unter vielen.</p>$t$,
     $t$<h3>Die Teilung der Grafschaft</h3><p>1255 teilen die Grafen von Nassau ihr Land. Die walramische Linie, aus der Adolf stammt, erhält den Süden mit Weilburg und Idstein, bald auch wieder Wiesbaden. Nach Adolfs Tod ist Nassau wieder eine mittelgroße Grafschaft unter vielen. 1355 teilen seine Enkel auch den walramischen Besitz; daraus gehen Nassau-Weilburg und Nassau-Idstein hervor.</p>$t$]
  ]),
  ('en', array[
    [$t$His son Gerlach I had his body transferred to Speyer in 1309 and erected the oldest surviving wayside cross in the Palatinate at the site of his death.$t$,
     $t$He was first buried at Rosenthal Abbey; in 1309 King Henry VII had his remains transferred to Speyer Cathedral. At the site of his death, his widow Imagina had a memorial cross erected, the Königskreuz.$t$],
    [$t$<h3>The division of the county in 1303</h3><p>In 1303, the County of Nassau was divided. The Walram line received Wiesbaden, Idstein and Sonnenberg; Nassau-Weilburg and Nassau-Idstein later emerged from these lands. After that, Nassau was once again one medium-sized county among many.</p>$t$,
     $t$<h3>The division of the county</h3><p>In 1255, the Counts of Nassau divided their lands. The Walram line, from which Adolf descended, received the south with Weilburg and Idstein, and soon Wiesbaden again. After Adolf’s death, Nassau was once again one medium-sized county among many. In 1355 his grandsons divided the Walram lands as well, giving rise to Nassau-Weilburg and Nassau-Idstein.</p>$t$]
  ]),
  ('fr', array[
    [$t$Son fils Gerlach Ier fait transporter sa dépouille à Spire en 1309 et érige, à l’endroit même de sa mort, la plus ancienne croix de chemin conservée du Palatinat.$t$,
     $t$Il est d’abord inhumé à l’abbaye de Rosenthal ; en 1309, le roi Henri VII fait transférer sa dépouille dans la cathédrale de Spire. Sur le lieu de sa mort, sa veuve Imagina fait ériger une croix commémorative, la « Königskreuz ».$t$],
    [$t$<h3>Le partage du comté en 1303</h3><p>En 1303, le comté de Nassau est partagé. La lignée de Walram reçoit Wiesbaden, Idstein et Sonnenberg ; de ces terres naîtront plus tard Nassau-Weilburg et Nassau-Idstein. Nassau redevient ensuite un comté de taille moyenne parmi d’autres.</p>$t$,
     $t$<h3>Le partage du comté</h3><p>En 1255, les comtes de Nassau se partagent leurs terres. La lignée de Walram, dont est issu Adolphe, reçoit le sud avec Weilburg et Idstein, puis bientôt de nouveau Wiesbaden. Après la mort d’Adolphe, Nassau redevient un comté de taille moyenne parmi d’autres. En 1355, ses petits-fils se partagent à leur tour les terres de la lignée de Walram ; c’est ainsi que naissent Nassau-Weilburg et Nassau-Idstein.</p>$t$]
  ]);

update public.site_pages p
set content = pg_temp.mit_baustein(pg_temp.ersetze(p.content::text, 'de', k.paare)::jsonb, 'Textabschnitt-eba7d17a', l.baustein),
    draft_content = case when p.draft_content is not null then
      pg_temp.mit_baustein(pg_temp.ersetze(p.draft_content::text, 'de (Entwurf)', k.paare)::jsonb, 'Textabschnitt-eba7d17a', l.baustein) end
from korrekturen k, lagekarte l
where p.slug = 'epochen/mittelalter' and k.lang = 'de' and l.lang = 'de';

-- Der Auslöser auf site_pages hat die Übersetzungen eben als veraltet markiert.
-- Sie bekommen hier dieselben Änderungen und gelten danach als geprüft, außer
-- eine Stelle wurde nicht gefunden.
update public.site_page_translations t
set content = pg_temp.mit_baustein(pg_temp.ersetze(t.content::text, t.lang, k.paare)::jsonb, 'Textabschnitt-eba7d17a', l.baustein)
from public.site_pages s, korrekturen k, lagekarte l
where s.id = t.page_id and s.slug = 'epochen/mittelalter' and k.lang = t.lang and l.lang = t.lang;

update public.site_page_translations t
set is_machine = false,
    is_stale = false,
    reviewed_at = now()
from public.site_pages s
where s.id = t.page_id and s.slug = 'epochen/mittelalter' and t.lang in ('en', 'fr')
  and t.content::text not like '%1303</h3>%'
  and t.content::text like '%Henr%VII%';
