-- Der Zeitstrahl der Startseite zeigt neben dem Bild jeder Darstellung eine
-- Lagekarte und unter dem Titel einen Kurztext. Die drei Punkte bekommen hier
-- die Karte und den Text, auf Deutsch, Englisch und Französisch.
--
-- Erkannt wird ein Punkt an seinem Ziel. Ein Kurztext, den der Verein schon
-- selbst eingetragen hat, bleibt stehen.

-- Setzt in allen Zeitstrahl-Bausteinen eines Seiteninhalts Karte und Text der
-- Punkte, deren Ziel in `angaben` vorkommt.
create function pg_temp.mit_lagekarte(inhalt jsonb, angaben jsonb) returns jsonb
language sql immutable as $$
  select jsonb_set(inhalt, '{content}', coalesce((
    select jsonb_agg(
      case when baustein->>'type' = 'Zeitstrahl' and jsonb_typeof(baustein->'props'->'punkte') = 'array' then
        jsonb_set(baustein, '{props,punkte}', (
          select coalesce(jsonb_agg(
            case when angaben ? (punkt->>'ziel') then
              punkt
              || jsonb_build_object('karte', angaben->(punkt->>'ziel')->>'karte')
              || case when coalesce(punkt->>'text', '') = ''
                      then jsonb_build_object('text', angaben->(punkt->>'ziel')->>'text')
                      else '{}'::jsonb end
            else punkt end
            order by nr), '[]'::jsonb)
          from jsonb_array_elements(baustein->'props'->'punkte') with ordinality as p(punkt, nr)
        ))
      else baustein end
      order by nr)
    from jsonb_array_elements(inhalt->'content') with ordinality as b(baustein, nr)
  ), '[]'::jsonb))
$$;

-- Karte und Kurztext je Sprache, nach dem Ziel des Punkts.
create temp table angaben (lang text primary key, daten jsonb not null);
insert into angaben values
  ('de', $j${
      "/epochen/mittelalter": {"karte": "1300", "text": "1255 teilen die Grafen von Nassau ihr Land an der Lahn. Die walramische Linie erhält den Süden mit Weilburg und Idstein, bald auch wieder Wiesbaden; 1292 wird Graf Adolf zum König gewählt."},
      "/epochen/1815": {"karte": "1815", "text": "1806 vereinen sich die nassauischen Fürstentümer zum Herzogtum. Nach dem Wiener Kongress erhält es die Grenzen, die es bis 1866 behält; Regierungssitz ist Wiesbaden."},
      "/epochen/wk1": {"karte": "1916", "text": "1866 annektiert Preußen das Herzogtum. Zusammen mit Kurhessen und Frankfurt bildet es ab 1868 die Provinz Hessen-Nassau; Wiesbaden wird Sitz eines Regierungsbezirks."}
    }$j$),
  ('en', $j${
      "/epochen/mittelalter": {"karte": "1300", "text": "In 1255 the Counts of Nassau divided their lands along the Lahn. The Walramian line received the south with Weilburg and Idstein, and soon Wiesbaden again; in 1292 Count Adolf was elected king."},
      "/epochen/1815": {"karte": "1815", "text": "In 1806 the Nassau principalities united to form a duchy. After the Congress of Vienna it received the borders it kept until 1866; its seat of government was Wiesbaden."},
      "/epochen/wk1": {"karte": "1916", "text": "In 1866 Prussia annexed the duchy. Together with Electoral Hesse and Frankfurt it formed the Province of Hesse-Nassau from 1868; Wiesbaden became the seat of an administrative district."}
    }$j$),
  ('fr', $j${
      "/epochen/mittelalter": {"karte": "1300", "text": "En 1255, les comtes de Nassau partagent leurs terres le long de la Lahn. La ligne walramienne reçoit le sud avec Weilburg et Idstein, puis bientôt de nouveau Wiesbaden ; en 1292, le comte Adolphe est élu roi."},
      "/epochen/1815": {"karte": "1815", "text": "En 1806, les principautés nassoviennes s’unissent pour former un duché. Après le congrès de Vienne, il reçoit les frontières qu’il conserve jusqu’en 1866 ; Wiesbaden est le siège du gouvernement."},
      "/epochen/wk1": {"karte": "1916", "text": "En 1866, la Prusse annexe le duché. Avec la Hesse électorale et Francfort, il forme à partir de 1868 la province de Hesse-Nassau ; Wiesbaden devient le siège d’un district gouvernemental."}
    }$j$);

-- Der Auslöser auf site_pages markiert die Übersetzungen als veraltet, sobald
-- sich der deutsche Inhalt ändert. Sie bekommen hier aber dieselbe Ergänzung,
-- also gilt danach wieder der Stand von vorher.
create temp table uebersetzungsstand as
select t.page_id, t.lang, t.is_stale
from public.site_page_translations t
join public.site_pages s on s.id = t.page_id
where s.slug = 'startseite';

update public.site_pages
set content = pg_temp.mit_lagekarte(content, a.daten),
    draft_content = case when draft_content is not null
                         then pg_temp.mit_lagekarte(draft_content, a.daten) end
from angaben a
where slug = 'startseite' and a.lang = 'de';

update public.site_page_translations t
set content = pg_temp.mit_lagekarte(t.content, a.daten)
from uebersetzungsstand v, angaben a
where v.page_id = t.page_id and v.lang = t.lang and a.lang = t.lang;

update public.site_page_translations t
set is_stale = v.is_stale
from uebersetzungsstand v
where v.page_id = t.page_id and v.lang = t.lang;
