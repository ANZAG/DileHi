-- Datenschutzerklärung um die Freigabelinks der Wissensbibliothek ergänzt,
-- in allen drei Sprachen.

-- Stellt einen Listenpunkt vor den Punkt „Verbindung mit Claude“. Verglichen
-- wird mit der JSON-Schreibweise des Textes, damit Anführungszeichen passen.
-- Hat der Verein die Stelle umgeschrieben, bleibt der Text, wie er ist.
create function pg_temp.ergaenze(inhalt text, vor text, punkt text) returns text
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

create temp table freigabe_hinweis (lang text primary key, vor text, punkt text);
insert into freigabe_hinweis values
  ('de',
   $t$<li><strong>Verbindung mit Claude:</strong>$t$,
   $t$<li><strong>Freigabelinks zur Wissensbibliothek:</strong> Der Verein kann Links weitergeben, mit denen auch Gäste ohne Konto in der Wissensbibliothek lesen. Wir speichern zu jedem Link, wann er zuletzt geöffnet wurde, aber nicht, von wem. Damit der Gast weiterlesen kann, merkt sich sein Browser den Link; das ist für die gewünschte Funktion erforderlich (§ 25 Abs. 2 Nr. 2 TDDDG). Bilder der Bibliothek lädt der Browser direkt aus unserer Dateiablage bei Microsoft 365 (SharePoint), dabei wird die IP-Adresse an Microsoft übermittelt. Rechtsgrundlage ist unser berechtigtes Interesse, Interessierten unsere Arbeit zu zeigen (Art. 6 Abs. 1 S. 1 lit. f DSGVO).</li>$t$),
  ('en',
   $t$<li><strong>Connection to Claude:</strong>$t$,
   $t$<li><strong>Shared links to the knowledge library:</strong> The association can hand out links that let guests without an account read in the knowledge library (Wissensbibliothek). For each link we store when it was last opened, but not by whom. So that guests can continue reading, their browser remembers the link; this is necessary for the function they requested (Section 25(2) no. 2 of the German TDDDG). The browser loads images in the library directly from our file storage on Microsoft 365 (SharePoint), which transmits the IP address to Microsoft. The legal basis is our legitimate interest in showing our work to interested people (Art. 6(1), first sentence, point (f) of the GDPR).</li>$t$),
  ('fr',
   $t$<li><strong>Connexion à Claude :</strong>$t$,
   $t$<li><strong>Liens de partage vers la bibliothèque de connaissances :</strong> L’association peut transmettre des liens permettant à des invités sans compte de lire la bibliothèque de connaissances (Wissensbibliothek). Pour chaque lien, nous enregistrons la date de la dernière ouverture, mais pas la personne qui l’a ouvert. Pour que l’invité puisse poursuivre sa lecture, son navigateur mémorise le lien ; cela est nécessaire à la fonction demandée (§ 25, al. 2, n° 2 de la loi allemande TDDDG). Le navigateur charge les images de la bibliothèque directement depuis notre espace de fichiers sur Microsoft 365 (SharePoint), ce qui transmet l’adresse IP à Microsoft. La base juridique est notre intérêt légitime à présenter notre travail aux personnes intéressées (art. 6, par. 1, point f) du RGPD).</li>$t$);

update public.site_pages s
set content = pg_temp.ergaenze(s.content::text, h.vor, h.punkt)::jsonb
from freigabe_hinweis h
where s.slug = 'datenschutz' and h.lang = 'de' and s.content is not null;

-- Ein offener Entwurf bekäme den Hinweis sonst nicht und nähme ihn beim
-- Veröffentlichen wieder heraus.
update public.site_page_drafts e
set content = pg_temp.ergaenze(e.content::text, h.vor, h.punkt)::jsonb
from freigabe_hinweis h, public.site_pages s
where s.id = e.page_id and s.slug = 'datenschutz' and h.lang = 'de';

-- Nach den Änderungen oben: Sie markieren die Übersetzungen als veraltet.
update public.site_page_translations t
set content = pg_temp.ergaenze(t.content::text, h.vor, h.punkt)::jsonb,
    is_stale = false
from freigabe_hinweis h, public.site_pages s
where s.id = t.page_id and s.slug = 'datenschutz' and h.lang = t.lang
  and position(h.vor in t.content::text) > 0;

drop table freigabe_hinweis;
