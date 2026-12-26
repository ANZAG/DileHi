-- Stellen, an denen sich die Seiten widersprachen oder Besucher etwas
-- vermissten:
--  * Startseite und Vereinsbeschreibung sagten „seit 2011 als Verein“; die
--    Vereinsseite nennt 2013 als Gründung. Beides steht jetzt so da.
--  * Die Mittelalterseite spielt um 1300, sagte aber, ein Nassauer „sitzt
--    seit 1292“ auf dem Thron – Adolf war da schon tot.
--  * Für Veranstalter: Programmpunkte standen nur auf der Vereinsseite; die
--    Region nannte Kreise, in denen die Epochenseiten gar nicht spielen,
--    und ließ die weg, in denen sie spielen (Hofheim, Weilburg, Burg Nassau).
--    Die Überschrift „Unsere Darstellungen“ stand zweimal da.
--  * Für Veranstalter bekommt den Abschnitt „Wo wir schon waren“. Er bleibt
--    unsichtbar, bis ein Termin im Kalender als Auftritt markiert ist.
--
-- Englisch und Französisch zieht 20261226010100 nach.

-- Ersetzt ganze Absätze im gespeicherten Inhalt. Verglichen wird mit der
-- JSON-Schreibweise des Textes, damit Anführungszeichen im Inhalt passen.
-- Eine Stelle, die der Verein inzwischen selbst umgeschrieben hat, bleibt
-- stehen und wird als Warnung gemeldet; eine fehlende Seite bleibt unberührt.
create or replace function pg_temp.tausche(seite text, paare text[][]) returns void
language plpgsql as $$
declare
  inhalt text;
  alt text;
  neu text;
  i int;
begin
  select content::text into inhalt from public.site_pages where slug = seite;
  if inhalt is null then return; end if;
  for i in 1 .. array_length(paare, 1) loop
    alt := to_jsonb(paare[i][1])::text;
    alt := substr(alt, 2, length(alt) - 2);
    neu := to_jsonb(paare[i][2])::text;
    neu := substr(neu, 2, length(neu) - 2);
    if position(alt in inhalt) = 0 then
      raise warning 'Seite %: Textstelle nicht gefunden: %', seite, left(paare[i][1], 80);
    else
      inhalt := replace(inhalt, alt, neu);
    end if;
  end loop;
  -- Entwurf und veröffentlichte Fassung stimmen überein; beide bekommen den neuen Text.
  update public.site_pages
  set content = inhalt::jsonb, draft_content = inhalt::jsonb
  where slug = seite;
end $$;

-- Die Überschrift eines einzelnen Bausteins. Über den Text allein ginge es
-- nicht: Dieselben Worte stehen auf der Seite auch als Zwischenüberschrift.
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

-- Setzt einen Baustein hinter einen anderen, sofern die Seite noch keinen
-- Auftritte-Baustein hat und der Vorgänger noch da ist.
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

select pg_temp.tausche('startseite', array[
  [$t$<p>Seit 2011 stellen wir als Wiesbadener Verein Menschen aus dem Nassauer Land dar: um 1300, 1815 und 1916/17. Kleidung und Ausrüstung bauen wir nach Funden, Bildern und Schriftquellen nach.</p>$t$,
   $t$<p>Wir sind ein Wiesbadener Verein und stellen Menschen aus dem Nassauer Land dar: um 1300, 1815 und 1916/17. Kleidung und Ausrüstung bauen wir nach Funden, Bildern und Schriftquellen nach. Gemeinsam erarbeiten wir Darstellungen seit 2011, als eingetragener Verein seit 2013.</p>$t$]
]);

update public.site_pages
set seo_description = 'Living History aus Wiesbaden: Seit 2011 erforschen und zeigen wir die Geschichte des Nassauer Landes nach den Quellen, seit 2013 als eingetragener Verein.'
where slug = 'verein'
  and seo_description = 'Seit 2011 erforschen und vermitteln wir als Wiesbadener Verein die Geschichte des Nassauer Landes authentisch und quellenbasiert.';

select pg_temp.tausche('epochen/mittelalter', array[
  [$t$verwalten ihre Ländereien von Idstein bis an den Rhein, und einer von ihnen sitzt seit 1292 auf dem deutschen Königsthron.$t$,
   $t$verwalten ihre Ländereien von Idstein bis an den Rhein, und von 1292 bis 1298 ist einer von ihnen, Adolf von Nassau, deutscher König.$t$]
]);

select pg_temp.tausche('fuer-veranstalter', array[
  [$t$Besucher können Fragen stellen und Stücke aus der Nähe ansehen.</p>$t$,
   $t$Besucher können Fragen stellen und Stücke aus der Nähe ansehen.</p><p>Feste Programmpunkte sind zum Beispiel die mittelalterliche Tafel, „Arming a Knight“ (das Anlegen einer Ritterrüstung), historische Modeschauen und Vorführungen aus dem Handwerk.</p>$t$],
  [$t$<p>Unser Schwerpunkt ist der Raum Wiesbaden und das historische Nassauer Land, grob der heutige Rheingau-Taunus-Kreis, der Lahn-Dill-Kreis und die angrenzenden Gebiete. Alle drei Darstellungen spielen in dieser Region.</p>$t$,
   $t$<p>Unser Schwerpunkt ist der Raum Wiesbaden und das historische Nassauer Land, grob die heutigen Kreise Rheingau-Taunus, Main-Taunus, Limburg-Weilburg, Lahn-Dill und Rhein-Lahn und die angrenzenden Gebiete. Alle drei Darstellungen spielen in dieser Region.</p>$t$]
]);

update public.site_pages
set content = pg_temp.dahinter(
      pg_temp.ueberschrift(content, 'Darstellungen-921d4e46', 'Unsere Darstellungen', 'Was wir im Einzelnen zeigen'),
      'Textabschnitt-9978df4a',
      '{"type": "Auftritte", "props": {"id": "Auftritte-5e1d2c7a", "ueberschrift": "Wo wir schon waren", "einleitung": "", "ausKalender": "ja", "auftritte": [], "breite": "schmal", "abstandOben": "klein", "abstandUnten": "klein"}}'),
    draft_content = pg_temp.dahinter(
      pg_temp.ueberschrift(draft_content, 'Darstellungen-921d4e46', 'Unsere Darstellungen', 'Was wir im Einzelnen zeigen'),
      'Textabschnitt-9978df4a',
      '{"type": "Auftritte", "props": {"id": "Auftritte-5e1d2c7a", "ueberschrift": "Wo wir schon waren", "einleitung": "", "ausKalender": "ja", "auftritte": [], "breite": "schmal", "abstandOben": "klein", "abstandUnten": "klein"}}')
where slug = 'fuer-veranstalter';
