-- Datenschutzerklärung um die Bücherwerkstatt ergänzt, in allen drei Sprachen.

-- Stellt einen Listenpunkt vor den Punkt „Verbindung mit Claude“. Verglichen
-- wird mit der JSON-Schreibweise des Textes, damit Anführungszeichen passen.
-- Hat der Verein die Stelle umgeschrieben, bleibt der Text, wie er ist.
create function pg_temp.ergaenze_werkstatt(inhalt text, vor text, punkt text) returns text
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

create temp table werkstatt_hinweis (lang text primary key, vor text, punkt text);
insert into werkstatt_hinweis values
  ('de',
   $t$<li><strong>Verbindung mit Claude:</strong>$t$,
   $t$<li><strong>Bücherwerkstatt:</strong> Mitglieder können ein Buch oder ein 3D-Objekt für die Wissensbibliothek beantragen. Gespeichert werden ihr Name, die Angaben im Antrag, hochgeladene Dateien, Rückfragen und Anmerkungen. Einsehen können sie das Mitglied selbst und wer Anträge freigibt. Das Mitglied, das zum Gegenlesen ausgewählt wurde, sieht sie ohne die hochgeladenen Dateien. Die Texte schreibt der KI-Assistent Claude. Dafür werden Angaben und Dateien an den Anbieter Anthropic (für Nutzer in der EU: Anthropic Ireland, Limited) übermittelt und dort nach dessen Datenschutzbestimmungen verarbeitet. Ein Antrag ist freiwillig. Bis zur Freigabe kann ihn das Mitglied selbst löschen, danach löschen wir ihn auf Anfrage. Rechtsgrundlage ist die Einwilligung des Mitglieds (Art. 6 Abs. 1 S. 1 lit. a DSGVO).</li>$t$),
  ('en',
   $t$<li><strong>Connection to Claude:</strong>$t$,
   $t$<li><strong>Book workshop:</strong> Members can request a book or a 3D object for the knowledge library (Wissensbibliothek). We store their name, the details in the request, uploaded files, questions and comments. These can be viewed by the member and by those who approve requests. The member chosen to proofread sees them without the uploaded files. The texts are written by the AI assistant Claude. For this purpose, details and files are transmitted to the provider Anthropic (for users in the EU: Anthropic Ireland, Limited) and processed there under its privacy policy. Making a request is voluntary. Until it is approved, the member can delete it themselves; after that, we delete it on request. The legal basis is the member’s consent (Art. 6(1), first sentence, point (a) of the GDPR).</li>$t$),
  ('fr',
   $t$<li><strong>Connexion à Claude :</strong>$t$,
   $t$<li><strong>Atelier des livres :</strong> Les membres peuvent demander un livre ou un objet 3D pour la bibliothèque de connaissances (Wissensbibliothek). Nous enregistrons leur nom, les indications de la demande, les fichiers envoyés, les questions et les remarques. Le membre lui-même et les personnes qui approuvent les demandes peuvent les consulter. Le membre choisi pour la relecture les voit sans les fichiers envoyés. Les textes sont rédigés par l’assistant IA Claude. À cette fin, les indications et les fichiers sont transmis au fournisseur Anthropic (pour les utilisateurs de l’UE : Anthropic Ireland, Limited) et y sont traités selon sa politique de confidentialité. La demande est facultative. Jusqu’à son approbation, le membre peut la supprimer lui-même ; ensuite, nous la supprimons sur demande. La base juridique est le consentement du membre (art. 6, par. 1, point a) du RGPD).</li>$t$);

update public.site_pages s
set content = pg_temp.ergaenze_werkstatt(s.content::text, h.vor, h.punkt)::jsonb
from werkstatt_hinweis h
where s.slug = 'datenschutz' and h.lang = 'de' and s.content is not null;

-- Ein offener Entwurf bekäme den Hinweis sonst nicht und nähme ihn beim
-- Veröffentlichen wieder heraus.
update public.site_page_drafts e
set content = pg_temp.ergaenze_werkstatt(e.content::text, h.vor, h.punkt)::jsonb
from werkstatt_hinweis h, public.site_pages s
where s.id = e.page_id and s.slug = 'datenschutz' and h.lang = 'de';

-- Nach den Änderungen oben: Sie markieren die Übersetzungen als veraltet.
update public.site_page_translations t
set content = pg_temp.ergaenze_werkstatt(t.content::text, h.vor, h.punkt)::jsonb,
    is_stale = false
from werkstatt_hinweis h, public.site_pages s
where s.id = t.page_id and s.slug = 'datenschutz' and h.lang = t.lang
  and position(h.vor in t.content::text) > 0;

drop table werkstatt_hinweis;
