-- Impressum und Datenschutzerklärung an den Stand der Website angepasst:
-- Die EU-Plattform zur Online-Streitbeilegung ist abgeschaltet, ihr Link
-- führt ins Leere. Die Datensicherung liegt 90 Tage in SharePoint und nur
-- einen Tag bei GitHub. Die Mitgliederkarte fragt Orte bei Nominatim ab, und
-- Mitglieder können Claude mit dem Mitgliederbereich verbinden.
--
-- Englisch und Französisch zieht 20261221200100 nach.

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

select pg_temp.tausche('impressum', array[
  [$t$<p>Die Europäische Kommission stellt eine Plattform zur Online-Streitbeilegung bereit: <a href="https://ec.europa.eu/consumers/odr/" target="_blank" rel="noreferrer">https://ec.europa.eu/consumers/odr/</a>. Unsere E-Mail-Adresse finden Sie oben.</p>$t$,
   $t$$t$]
]);

select pg_temp.tausche('datenschutz', array[
  [$t$<li><p><strong>Datensicherung:</strong> Von der Datenbank wird täglich eine vollständige Sicherung erstellt, verschlüsselt und als Artefakt bei GitHub abgelegt (GitHub Inc., ein Unternehmen der Microsoft Corporation, USA). Die Sicherung enthält alle Mitgliederdaten und ist ohne das nur uns bekannte Passwort nicht lesbar. Sie wird nach 90 Tagen automatisch gelöscht. Grundlage ist unser berechtigtes Interesse an einer belastbaren Wiederherstellung.</p></li>$t$,
   $t$<li><p><strong>Datensicherung:</strong> Von der Datenbank wird täglich eine vollständige Sicherung erstellt und verschlüsselt. Sie wird in der Dateiablage des Vereins bei Microsoft 365 (SharePoint; Microsoft Ireland Operations Limited, Muttergesellschaft Microsoft Corporation, USA) abgelegt und dort nach 90 Tagen automatisch gelöscht. Für den Fall, dass diese Ablage nicht erreichbar ist, liegt sie zusätzlich einen Tag lang als Artefakt bei GitHub (GitHub Inc., ein Unternehmen der Microsoft Corporation, USA). Die Sicherung enthält alle Mitgliederdaten und ist ohne das nur uns bekannte Passwort nicht lesbar. Grundlage ist unser berechtigtes Interesse an einer belastbaren Wiederherstellung.</p></li>$t$],
  [$t$<p>Betroffen sind: der Versand von E-Mails über Microsoft 365 sowie die Ablage der verschlüsselten Datensicherung bei GitHub. Beide Anbieter gehören zur Microsoft Corporation.</p>$t$,
   $t$<p>Betroffen sind: der Versand von E-Mails über Microsoft 365 sowie die Ablage der verschlüsselten Datensicherung bei Microsoft 365 und GitHub. Beide Anbieter gehören zur Microsoft Corporation. Zur freiwilligen Verbindung mit Claude siehe „Forum und interne Zusammenarbeit“.</p>$t$],
  [$t$<li><strong>Quellensammlung:</strong> Mitglieder können Literaturangaben und Fundstellen einstellen. Dabei werden der Eintrag und der Name des Einstellenden gespeichert.</li></ul>$t$,
   $t$<li><strong>Quellensammlung:</strong> Mitglieder können Literaturangaben und Fundstellen einstellen. Dabei werden der Eintrag und der Name des Einstellenden gespeichert.</li><li><strong>Verbindung mit Claude:</strong> Mitglieder können ihr eigenes Konto beim KI-Assistenten Claude mit dem Mitgliederbereich verbinden, um etwa Termine oder Seitenentwürfe im Chat anzulegen. Die Verbindung ist freiwillig, wird von jedem Mitglied selbst eingerichtet und lässt sich unter „Zugangsdaten“ jederzeit trennen. Claude kann dabei nur lesen und anlegen, was das Mitglied mit seinen eigenen Rechten auch selbst könnte; löschen und veröffentlichen kann es nicht. Was Claude abruft, etwa Termine oder Seiteninhalte, wird an den Anbieter Anthropic (für Nutzer in der EU: Anthropic Ireland, Limited) übermittelt und dort nach dessen Datenschutzbestimmungen verarbeitet: <a href="https://www.anthropic.com/legal/privacy" target="_blank" rel="noreferrer">https://www.anthropic.com/legal/privacy</a>. Rechtsgrundlage ist die Einwilligung des Mitglieds (Art. 6 Abs. 1 S. 1 lit. a) DSGVO).</li></ul>$t$],
  [$t$Die Karte erscheint nur im Mitgliederbereich, nicht auf den öffentlichen Seiten. <strong>Datenschutzerklärung:</strong>$t$,
   $t$Die Karte erscheint nur im Mitgliederbereich, nicht auf den öffentlichen Seiten. Um Wohn- und Veranstaltungsorte auf der Karte einzutragen, fragt der Browser deren Koordinaten beim Suchdienst Nominatim desselben Anbieters ab. Übermittelt werden dabei Postleitzahl und Ort beziehungsweise der Veranstaltungsort sowie die IP-Adresse, aber keine Namen. <strong>Datenschutzerklärung:</strong>$t$],
  [$t$ergänzt um die Abschnitte zu Forum, Benachrichtigungen, Veranstaltungen, Beiträgen und Datensicherung.</p>$t$,
   $t$ergänzt um die Abschnitte zu Forum, Benachrichtigungen, Veranstaltungen, Beiträgen, Datensicherung und der Verbindung mit Claude.</p>$t$]
]);
