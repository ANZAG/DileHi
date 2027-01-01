-- Datenschutzerklärung um die Ortsvorschläge von Photon ergänzt, in allen drei
-- Sprachen.

-- Stellt einen Listenpunkt hinter den Punkt „OpenStreetMap“. Verglichen wird mit
-- der JSON-Schreibweise des Textes, damit Anführungszeichen passen. Hat der
-- Verein die Stelle umgeschrieben, bleibt der Text, wie er ist.
create function pg_temp.ergaenze_danach(inhalt text, nach text, punkt text) returns text
language plpgsql as $$
declare
  anker text := to_jsonb(nach)::text;
  neu text := to_jsonb(punkt)::text;
begin
  anker := substr(anker, 2, length(anker) - 2);
  neu := substr(neu, 2, length(neu) - 2);
  if position(neu in inhalt) > 0 then return inhalt; end if;
  if position(anker in inhalt) = 0 then
    raise warning 'Datenschutzerklärung: Textstelle nicht gefunden: %', left(nach, 80);
    return inhalt;
  end if;
  return replace(inhalt, anker, anker || neu);
end $$;

create temp table ortsvorschlaege (lang text primary key, punkt text);
insert into ortsvorschlaege values
  ('de', $t$<li><strong>Ortsvorschläge (Photon):</strong> Wer im Mitgliederbereich eine Veranstaltung anlegt oder bearbeitet, bekommt beim Ausfüllen des Feldes „Ort“ passende Adressen vorgeschlagen. Dafür fragt der Browser ab dem dritten Zeichen den Suchdienst Photon ab. Anbieter ist die komoot GmbH, Kienberger Allee 4, 12529 Schönefeld. Übermittelt werden der eingetippte Text und die IP-Adresse, aber weder der Name des Mitglieds noch weitere Angaben zur Veranstaltung. Auf den öffentlichen Seiten wird Photon nicht verwendet. <strong>Datenschutzerklärung:</strong> <a href="https://www.komoot.com/privacy" target="_blank" rel="noreferrer">https://www.komoot.com/privacy</a>.</li>$t$),
  ('en', $t$<li><strong>Location suggestions (Photon):</strong> Anyone who creates or edits an event in the members’ area is offered matching addresses while filling in the location field (“Ort”). To do this, the browser queries the Photon search service from the third character onwards. The provider is komoot GmbH, Kienberger Allee 4, 12529 Schönefeld, Germany. This transmits the text typed and the IP address, but neither the member’s name nor any other details of the event. Photon is not used on the public pages. <strong>Privacy Policy:</strong> <a href="https://www.komoot.com/privacy" target="_blank" rel="noreferrer">https://www.komoot.com/privacy</a>.</li>$t$),
  ('fr', $t$<li><strong>Suggestions de lieux (Photon) :</strong> Toute personne qui crée ou modifie un événement dans l’espace membres se voit proposer des adresses correspondantes lorsqu’elle remplit le champ du lieu (« Ort »). Pour cela, le navigateur interroge le service de recherche Photon à partir du troisième caractère. Le prestataire est komoot GmbH, Kienberger Allee 4, 12529 Schönefeld, Allemagne. Sont alors transmis le texte saisi et l’adresse IP, mais ni le nom du membre ni d’autres informations sur l’événement. Photon n’est pas utilisé sur les pages publiques. <strong>Politique de confidentialité :</strong> <a href="https://www.komoot.com/privacy" target="_blank" rel="noreferrer">https://www.komoot.com/privacy</a>.</li>$t$);

create function pg_temp.mit_photon(inhalt jsonb, punkt text) returns jsonb
language sql as $$
  select pg_temp.ergaenze_danach(inhalt::text, 'https://osmfoundation.org/wiki/Privacy_Policy</a>.</li>', punkt)::jsonb
$$;

update public.site_pages s
set content = pg_temp.mit_photon(s.content, h.punkt)
from ortsvorschlaege h
where s.slug = 'datenschutz' and h.lang = 'de' and s.content is not null;

-- Ein offener Entwurf nähme den Hinweis beim Veröffentlichen sonst wieder heraus.
update public.site_page_drafts e
set content = pg_temp.mit_photon(e.content, h.punkt)
from ortsvorschlaege h, public.site_pages s
where s.id = e.page_id and s.slug = 'datenschutz' and h.lang = 'de';

-- Nach den Änderungen oben: Sie markieren die Übersetzungen als veraltet.
update public.site_page_translations t
set content = pg_temp.mit_photon(t.content, h.punkt), is_stale = false
from ortsvorschlaege h, public.site_pages s
where s.id = t.page_id and s.slug = 'datenschutz' and h.lang = t.lang
  and position('osmfoundation.org/wiki/Privacy_Policy</a>.</li>' in t.content::text) > 0;

drop table ortsvorschlaege;
