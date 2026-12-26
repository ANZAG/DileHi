-- Neue Angaben zum Verein und der Abgleich mit der Wissensbibliothek:
--  * 1815: Kruse war 1815 Generalmajor, das 1. Regiment führte Oberst von
--    Steuben. Übergelaufen ist 1813 das 2. Regiment; das alte 1. Regiment
--    geriet in Barcelona in Gefangenschaft. Bei Quatre Bras kam das
--    1. Regiment zu spät, Hougoumont hielt das 2. Regiment (NAS15-0002,
--    -0009, -0011, -0067 bis -0073, -0078). Dargestellt werden Grenadiere
--    und Jäger des I. Bataillons, nicht „die 1. Kompanie“ (NAS15-0006).
--  * Verein: Mitgliederzahl und Beitrag als Platzhalter, die beim Anzeigen
--    die Zahlen aus dem Mitgliederbereich bekommen (20261226080000).
--  * Für Veranstalter: Gruppengröße und was der Verein vor Ort braucht.
--
-- Englisch und Französisch zieht 20261226090100 nach.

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

select pg_temp.tausche('verein', array[
  [$t$<p>Heute sind wir rund 15 Mitglieder.$t$,
   $t$<p>Heute sind wir {{mitglieder}} Mitglieder.$t$],
  [$t$<h3>Wie es weitergeht</h3><p>Am einfachsten fängst du mit einem unverbindlichen Gespräch an. Schreib uns über das Kontaktformular. Wir melden uns und laden dich zu einem unserer Treffen ein, dort kannst du dir ein Bild machen, bevor du dich entscheidest.</p>$t$,
   $t$<h3>Was es kostet</h3><p>Der Mitgliedsbeitrag liegt derzeit bei {{beitrag}} im Jahr.</p><h3>Wie es weitergeht</h3><p>Am einfachsten fängst du mit einem unverbindlichen Gespräch an. Schreib uns über das Kontaktformular. Wir melden uns und laden dich zu einem unserer Treffen ein, dort kannst du dir ein Bild machen, bevor du dich entscheidest.</p><p>Wenn du dabei sein willst, stellst du den <a href="/mitglied-werden">Aufnahmeantrag</a> online.</p>$t$]
]);

select pg_temp.tausche('fuer-veranstalter', array[
  [$t$<p>Wir treten gegen eine Aufwandsentschädigung auf. Die Höhe sprechen wir bei der Anfrage ab.</p>$t$,
   $t$<p>Wir treten gegen eine Aufwandsentschädigung auf. Die Höhe sprechen wir bei der Anfrage ab.</p><h2>Wie viele wir sind und was wir brauchen</h2><p>Wie viele Darsteller kommen, richten wir nach Ihrem Bedarf. Wir haben Kontakte zu anderen Gruppen und stellen gern eine Verbindung her, wenn Sie mehr Darsteller oder eine andere Epoche suchen.</p><p>Vor Ort brauchen wir:</p><ul><li>einen Platz zum Übernachten: Räume oder unbefestigten Boden für Zelte</li><li>einen Wasseranschluss</li><li>eine Möglichkeit zum Kochen: einen (historischen) Herd oder eine Küche oder einen Platz für eine Feuerstelle</li></ul>$t$]
]);

select pg_temp.tausche('epochen/1815', array[
  [$t$bis es im Dezember 1813 die Seiten wechselte. Bei Waterloo steht das nassauische Regiment auf der Seite der Sieger.</p><p>Sein Kommandeur stammt aus Wiesbaden: August von Kruse, geboren 1779, führt das 1. Nassauische Linien-Regiment.</p>$t$,
   $t$bis es im November 1813 die Seiten wechselte. Bei Waterloo stehen zwei nassauische Regimenter auf der Seite der Sieger.</p><p>Im April 1815 sammeln sich die Männer des 1. Nassauischen Linien-Regiments in Wiesbaden und den Dörfern der Umgebung. Mit ihnen zieht ein Wiesbadener ins Feld: Generalmajor August von Kruse, geboren 1779. Das Regiment selbst führt Oberst von Steuben.</p>$t$],
  [$t$<p>Wir stellen die 1. Kompanie des 1. Nassauischen Linien-Regiments dar, die Grenadiere.$t$,
   $t$<p>Wir stellen Soldaten aus dem I. Bataillon des 1. Nassauischen Linien-Regiments dar, als Grenadiere oder Jäger.$t$],
  [$t$<p>Nassau wechselt im Dezember 1813 die Seite$t$,
   $t$<p>Nassau wechselt im November 1813 die Seite$t$],
  [$t$<h3>Der Seitenwechsel im Dezember 1813</h3><p>Am 10. Dezember 1813 läuft August von Kruse mit seinem Regiment zu den Briten über, auf geheimen Befehl aus Wiesbaden. Wellington soll ihn danach mit den Worten empfangen haben: „Ich hoffe, General, dass Ihre heutigen Aktionen genauso klug sind wie Ihre gestrigen.“ Darin lag Lob, aber auch Misstrauen. Von da an kämpft Nassau auf der Seite der Koalition.</p>$t$,
   $t$<h3>Der Seitenwechsel 1813</h3><p>Am 16. November 1813 erklärt Nassau seinen Beitritt zum Bund gegen Frankreich. Für die beiden nassauischen Regimenter in Spanien geht das sehr verschieden aus: Das 2. Regiment unter August von Kruse läuft am 10. Dezember 1813 zu den Briten über. Das alte 1. Regiment wird in Barcelona von den Franzosen entwaffnet und kommt in Kriegsgefangenschaft. Das 1. Regiment, das 1815 ausrückt, ist deshalb neu aufgestellt und besteht zu vier Fünfteln aus Rekruten.</p>$t$],
  [$t$<p>Bei Quatre Bras kämpfen nassauische Einheiten am 16. Juni 1815 in vorderster Linie und verlieren dabei viele Männer. Zwei Tage später bei Waterloo stehen Nassauer an mehreren Stellen des Schlachtfelds: bei der Verteidigung des Gehöfts Hougoumont, im Zentrum der alliierten Linie und beim entscheidenden Gegenstoß. Wellington zählt die nassauischen Truppen später zu seinen verlässlichsten Verbündeten.</p>$t$,
   $t$<p>Bei Quatre Bras kämpfen am 16. Juni 1815 das 2. Regiment und das Regiment Oranien-Nassau. Das 1. Regiment erreicht den Ort erst am Abend, zu spät für das Gefecht. Zwei Tage später bei Waterloo steht es im Zentrum der alliierten Linie, das I. Bataillon in der ersten Reihe. Die beiden Flankeurkompanien helfen der Besatzung des Gehöfts La Haye Sainte. Grenadiere und 1. Jägerkompanie greifen zwei Geschütze an, hören den Rückzugsbefehl nicht und werden von Kürassieren niedergeritten. Gegen den Angriff der französischen Garde setzt sich der Prinz von Oranien an die Spitze des Regiments und wird verwundet. Das Gehöft Hougoumont hält ein Bataillon des 2. Regiments. Für das 1. Regiment meldet Kruse am 3. Juli 243 Tote, 477 Verwundete und 403 Vermisste.</p>$t$],
  [$t$<p>August von Kruse wird 1779 in Wiesbaden geboren, tritt früh in nassauische Dienste und wird Kommandeur des 1. Linien-Regiments. Er führt das Regiment durch den Seitenwechsel, bei Quatre Bras und bei Waterloo. An seinem Lebenslauf$t$,
   $t$<p>August von Kruse wird 1779 in Wiesbaden geboren und tritt früh in nassauische Dienste. In Spanien kämpft er mit dem 2. Regiment auf französischer Seite und führt es 1813 zu den Briten. 1815 soll er als Generalmajor beide nassauischen Regimenter zu einer Brigade zusammenfassen. Dazu kommt es nicht mehr: Bei Waterloo kämpfen sie getrennt, Kruse ist beim 1. Regiment. Wellington soll ihm vor der Schlacht gesagt haben, er hoffe, Kruse kämpfe heute so tapfer für ihn wie in Spanien gegen ihn. Aufgeschrieben wurde das allerdings erst 62 Jahre später. An seinem Lebenslauf$t$]
]);
