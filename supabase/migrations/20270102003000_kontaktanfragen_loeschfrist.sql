-- Erledigte und beantwortete Kontaktanfragen werden nach zwölf Monaten
-- gelöscht. Angestoßen wird das vom täglichen Lauf der Zusammenfassung
-- (notify-digest), weil ein Zeitplandienst in der Datenbank nicht überall da ist.

/**
 * Löscht Anfragen zwölf Monate nach der letzten Antwort oder dem Abhaken,
 * je nachdem, was später war. Die Antworten gehen über den Fremdschlüssel mit.
 */
create function public.delete_expired_contact_messages()
returns integer
language sql
security definer
set search_path to 'public'
as $$
  with geloescht as (
    delete from public.contact_messages m
    -- Eine wartende Anfrage hat weder Vermerk noch Antwort. greatest() ergibt
    -- dann null, und sie bleibt, egal wie alt sie ist.
    where greatest(m.done_at, (select max(r.created_at) from public.contact_replies r where r.contact_message_id = m.id))
          < now() - interval '12 months'
    returning 1
  )
  select count(*)::integer from geloescht;
$$;

revoke all on function public.delete_expired_contact_messages() from public, anon, authenticated;
grant execute on function public.delete_expired_contact_messages() to service_role;

-- Stellt in der Datenschutzerklärung einen Listenpunkt vor den Punkt „Anfrage
-- per E-Mail oder Telefon“. Verglichen wird mit der JSON-Schreibweise des
-- Textes, damit Anführungszeichen passen. Hat der Verein die Stelle
-- umgeschrieben, bleibt der Text, wie er ist.
create function pg_temp.ergaenze_loeschfrist(inhalt text, vor text, punkt text) returns text
language plpgsql as $$
declare
  anker text := to_jsonb(vor)::text;
  neu text := to_jsonb(punkt)::text;
begin
  anker := substr(anker, 2, length(anker) - 2);
  neu := substr(neu, 2, length(neu) - 2);
  if position(neu in inhalt) > 0 then return inhalt; end if;
  if position(anker in inhalt) = 0 then
    raise warning 'Datenschutzerklärung: Textstelle nicht gefunden: %', left(vor, 80);
    return inhalt;
  end if;
  return replace(inhalt, anker, neu || anker);
end $$;

create temp table loeschfrist_hinweis (lang text primary key, vor text, punkt text);
insert into loeschfrist_hinweis values
  ('de',
   $t$<li><strong>Anfrage per E-Mail oder Telefon:</strong>$t$,
   $t$<li><strong>Anfrage über die Formulare dieser Website:</strong> Ihre Angaben speichern wir in der Datenbank unseres Mitgliederbereichs. Sie werden samt unseren Antworten automatisch gelöscht, und zwar zwölf Monate nach unserer letzten Antwort oder nach dem Tag, an dem wir die Anfrage als erledigt vermerkt haben. Maßgeblich ist der spätere Tag. Eine Kopie der Anfrage erhalten wir per E-Mail. Für diese Kopie gilt der folgende Punkt.</li>$t$),
  ('en',
   $t$<li><strong>Enquiries by email or telephone:</strong>$t$,
   $t$<li><strong>Enquiries via the forms on this website:</strong> We store your details in the database of our members’ area. They are deleted automatically, together with our replies, twelve months after our last reply or after the day on which we marked the enquiry as dealt with, whichever is later. We receive a copy of the enquiry by email. The following point applies to this copy.</li>$t$),
  ('fr',
   $t$<li><strong>Demande par e-mail ou par téléphone :</strong>$t$,
   $t$<li><strong>Demande via les formulaires de ce site :</strong> Nous enregistrons vos données dans la base de données de notre espace membres. Elles sont supprimées automatiquement, avec nos réponses, douze mois après notre dernière réponse ou après le jour où nous avons marqué la demande comme traitée, la date la plus tardive étant retenue. Nous recevons une copie de la demande par e-mail. Le point suivant s’applique à cette copie.</li>$t$);

update public.site_pages s
set content = pg_temp.ergaenze_loeschfrist(s.content::text, h.vor, h.punkt)::jsonb
from loeschfrist_hinweis h
where s.slug = 'datenschutz' and h.lang = 'de' and s.content is not null;

-- Ein offener Entwurf bekäme den Hinweis sonst nicht und nähme ihn beim
-- Veröffentlichen wieder heraus.
update public.site_page_drafts e
set content = pg_temp.ergaenze_loeschfrist(e.content::text, h.vor, h.punkt)::jsonb
from loeschfrist_hinweis h, public.site_pages s
where s.id = e.page_id and s.slug = 'datenschutz' and h.lang = 'de';

-- Nach den Änderungen oben: Sie markieren die Übersetzungen als veraltet.
update public.site_page_translations t
set content = pg_temp.ergaenze_loeschfrist(t.content::text, h.vor, h.punkt)::jsonb,
    is_stale = false
from loeschfrist_hinweis h, public.site_pages s
where s.id = t.page_id and s.slug = 'datenschutz' and h.lang = t.lang
  and position(h.vor in t.content::text) > 0;

drop table loeschfrist_hinweis;
