-- Englische und französische Fassung der Stellen, die 20261221200000 in
-- Impressum und Datenschutzerklärung geändert hat. Der Mitgliederbereich ist
-- nur deutsch; deshalb bleibt „Zugangsdaten“ als Name der Seite stehen.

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

select pg_temp.uebersetze('impressum', 'en', array[
  [$t$<p>The European Commission provides a platform for online dispute resolution: <a href="https://ec.europa.eu/consumers/odr/" target="_blank" rel="noreferrer">https://ec.europa.eu/consumers/odr/</a>. You can find our email address above.</p>$t$,
   $t$$t$]
]);

select pg_temp.uebersetze('impressum', 'fr', array[
  [$t$<p>La Commission européenne met à disposition une plateforme de règlement en ligne des litiges : <a href="https://ec.europa.eu/consumers/odr/" target="_blank" rel="noreferrer">https://ec.europa.eu/consumers/odr/</a>. Vous trouverez notre adresse e-mail ci-dessus.</p>$t$,
   $t$$t$]
]);

select pg_temp.uebersetze('datenschutz', 'en', array[
  [$t$<li><p><strong>Data backup:</strong> A full backup of the database is created daily, encrypted and stored as an artefact on GitHub (GitHub Inc., a Microsoft Corporation company, USA). The backup contains all member data and cannot be read without the password, which is known only to us. It is automatically deleted after 90 days. This is based on our legitimate interest in ensuring reliable data recovery.</p></li>$t$,
   $t$<li><p><strong>Data backup:</strong> A full backup of the database is created and encrypted daily. It is stored in the association’s file storage on Microsoft 365 (SharePoint; Microsoft Ireland Operations Limited, parent company Microsoft Corporation, USA) and automatically deleted there after 90 days. In case this storage cannot be reached, the backup is also kept for one day as an artefact on GitHub (GitHub Inc., a Microsoft Corporation company, USA). The backup contains all member data and cannot be read without the password, which is known only to us. This is based on our legitimate interest in ensuring reliable data recovery.</p></li>$t$],
  [$t$<p>This affects: the sending of emails via Microsoft 365 and the storage of encrypted backups on GitHub. Both providers are part of Microsoft Corporation.</p>$t$,
   $t$<p>This affects: the sending of emails via Microsoft 365 and the storage of encrypted backups on Microsoft 365 and GitHub. Both providers are part of Microsoft Corporation. For the voluntary connection to Claude, see ‘Forum and internal collaboration’.</p>$t$],
  [$t$<li><strong>Source collection:</strong> Members can post bibliographical references and source citations. The entry and the name of the person posting it are stored.</li></ul>$t$,
   $t$<li><strong>Source collection:</strong> Members can post bibliographical references and source citations. The entry and the name of the person posting it are stored.</li><li><strong>Connection to Claude:</strong> Members can connect their own account with the AI assistant Claude to the members’ area, for example to create events or page drafts in a chat. The connection is voluntary, is set up by each member themselves and can be removed at any time on the ‘Zugangsdaten’ (login details) page. Claude can only read and create what the member could also do with their own permissions; it cannot delete or publish anything. What Claude retrieves, such as events or page content, is transmitted to the provider Anthropic (for users in the EU: Anthropic Ireland, Limited) and processed there in accordance with its privacy policy: <a href="https://www.anthropic.com/legal/privacy" target="_blank" rel="noreferrer">https://www.anthropic.com/legal/privacy</a>. The legal basis is the member’s consent (Art. 6(1), first sentence, point (a) of the GDPR).</li></ul>$t$],
  [$t$The map appears only in the members’ area, not on the public pages. <strong>Privacy Policy:</strong>$t$,
   $t$The map appears only in the members’ area, not on the public pages. To place members’ home towns and event venues on the map, the browser looks up their coordinates with the Nominatim search service of the same provider. This transmits the postcode and town or the event venue, as well as the IP address, but no names. <strong>Privacy Policy:</strong>$t$],
  [$t$supplemented with sections on the forum, notifications, events, posts and data backup.</p>$t$,
   $t$supplemented with sections on the forum, notifications, events, posts, data backup and the connection to Claude.</p>$t$]
]);

select pg_temp.uebersetze('datenschutz', 'fr', array[
  [$t$<li><p><strong>Sauvegarde des données :</strong> Une sauvegarde complète de la base de données est effectuée quotidiennement, cryptée et stockée sous forme d’artefact sur GitHub (GitHub Inc., une société de Microsoft Corporation, États-Unis). La sauvegarde contient toutes les données des membres et n’est pas lisible sans le mot de passe qui n’est connu que de nous. Elle est automatiquement supprimée au bout de 90 jours. Cette mesure repose sur notre intérêt légitime à garantir une restauration fiable.</p></li>$t$,
   $t$<li><p><strong>Sauvegarde des données :</strong> Une sauvegarde complète de la base de données est effectuée et cryptée quotidiennement. Elle est stockée dans l’espace de fichiers de l’association sur Microsoft 365 (SharePoint ; Microsoft Ireland Operations Limited, société mère Microsoft Corporation, États-Unis) et y est automatiquement supprimée au bout de 90 jours. Au cas où cet espace serait inaccessible, la sauvegarde est en outre conservée pendant un jour sous forme d’artefact sur GitHub (GitHub Inc., une société de Microsoft Corporation, États-Unis). La sauvegarde contient toutes les données des membres et n’est pas lisible sans le mot de passe qui n’est connu que de nous. Cette mesure repose sur notre intérêt légitime à garantir une restauration fiable.</p></li>$t$],
  [$t$<p>Sont concernés : l'envoi d'e-mails via Microsoft 365 ainsi que le stockage de la sauvegarde cryptée des données sur GitHub. Ces deux prestataires appartiennent à Microsoft Corporation.</p>$t$,
   $t$<p>Sont concernés : l'envoi d'e-mails via Microsoft 365 ainsi que le stockage de la sauvegarde cryptée des données sur Microsoft 365 et GitHub. Ces deux prestataires appartiennent à Microsoft Corporation. Pour la connexion facultative à Claude, voir « Forum et collaboration interne ».</p>$t$],
  [$t$<li><strong>Recueil de sources :</strong> Les membres peuvent publier des références bibliographiques et des sources. L’entrée et le nom de l’auteur sont alors enregistrés.</li></ul>$t$,
   $t$<li><strong>Recueil de sources :</strong> Les membres peuvent publier des références bibliographiques et des sources. L’entrée et le nom de l’auteur sont alors enregistrés.</li><li><strong>Connexion à Claude :</strong> Les membres peuvent relier leur propre compte de l’assistant IA Claude à l’espace membres, par exemple pour créer des événements ou des ébauches de pages dans le chat. Cette connexion est facultative, chaque membre la configure lui-même et peut la supprimer à tout moment sur la page « Zugangsdaten » (identifiants). Claude ne peut lire et créer que ce que le membre pourrait faire lui-même avec ses propres droits ; il ne peut ni supprimer ni publier. Les données consultées par Claude, telles que des événements ou le contenu de pages, sont transmises au prestataire Anthropic (pour les utilisateurs de l’UE : Anthropic Ireland, Limited) et y sont traitées conformément à sa politique de confidentialité : <a href="https://www.anthropic.com/legal/privacy" target="_blank" rel="noreferrer">https://www.anthropic.com/legal/privacy</a>. La base juridique est le consentement du membre (art. 6, par. 1, point a) du RGPD).</li></ul>$t$],
  [$t$La carte n’apparaît que dans l’espace membres, et non sur les pages publiques. <strong>Politique de confidentialité :</strong>$t$,
   $t$La carte n’apparaît que dans l’espace membres, et non sur les pages publiques. Pour placer les lieux de résidence et les lieux d’événements sur la carte, le navigateur demande leurs coordonnées au service de recherche Nominatim du même prestataire. Sont alors transmis le code postal et la localité, ou le lieu de l’événement, ainsi que l’adresse IP, mais aucun nom. <strong>Politique de confidentialité :</strong>$t$],
  [$t$complété par les sections relatives au forum, aux notifications, aux événements, aux contributions et à la sauvegarde des données.</p>$t$,
   $t$complété par les sections relatives au forum, aux notifications, aux événements, aux contributions, à la sauvegarde des données et à la connexion à Claude.</p>$t$]
]);
