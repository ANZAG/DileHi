-- Zweite Durchsicht der öffentlichen Texte auf Muster maschinell geschriebener
-- Texte: Gedankenstriche als Bindemittel, „nicht …, sondern“-Wendungen,
-- Schlusssätze, die den Absatz wiederholen, und Absätze, die dasselbe wie ein
-- anderer Absatz derselben Seite sagen. Dazu die Besucherhinweise und die
-- Suchmaschinen-Beschreibung.
--
-- Englisch und Französisch werden hier nicht angefasst: Die Auslöser auf den
-- Tabellen kennzeichnen sie als veraltet, sie werden aus dem neuen Deutsch
-- neu übersetzt.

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

select pg_temp.tausche('startseite', array[
  [$t$<p>Diu lebendec Histôrje – mittelhochdeutsch für „die lebendige Geschichte“ – ist ein gemeinnütziger Verein aus Wiesbaden.$t$,
   $t$<p>Diu lebendec Histôrje (mittelhochdeutsch für „die lebendige Geschichte“) ist ein gemeinnütziger Verein aus Wiesbaden.$t$]
]);

select pg_temp.tausche('fuer-veranstalter', array[
  [$t$<h2>Was wir bieten</h2><p>Im Mittelpunkt unserer Auftritte stehen Displayarbeit und Wissensvermittlung. Wir zeigen nachgebaute Alltagsgegenstände, Kleidung, Ausrüstung und Handwerk und erklären, wozu die Dinge dienten. Besucher können Fragen stellen und Stücke aus der Nähe ansehen.</p><p>Viele unserer Ausrüstungsgegenstände und Kleidungsstücke entstehen in eigener Arbeit innerhalb der Gruppe – orientiert an Museumsfunden, zeitgenössischen Abbildungen und aktuellem Forschungsstand.</p><p>Wir treten gegen eine Aufwandsentschädigung auf, über deren Höhe wir uns gerne im Rahmen der Anfrage abstimmen.</p>$t$,
   $t$<h2>Was wir bieten</h2><p>Bei unseren Auftritten zeigen wir nachgebaute Alltagsgegenstände, Kleidung, Ausrüstung und Handwerk und erklären, wozu die Dinge dienten. Besucher können Fragen stellen und Stücke aus der Nähe ansehen.</p><p>Vieles davon stellen wir selbst her. Wir richten uns dabei nach Museumsfunden, zeitgenössischen Abbildungen und dem Stand der Forschung.</p><p>Wir treten gegen eine Aufwandsentschädigung auf. Die Höhe sprechen wir bei der Anfrage ab.</p>$t$],
  [$t$<p>Aktuell decken wir drei Epochen der regionalen Geschichte ab:</p>$t$,
   $t$<p>Wir stellen drei Zeitabschnitte der regionalen Geschichte dar:</p>$t$],
  [$t$Grafschaft Nassau im Raum Wiesbaden – vom Niederadel bis zum Handwerk$t$,
   $t$Grafschaft Nassau im Raum Wiesbaden: Niederadel und Handwerker$t$],
  [$t$<p>Als Wiesbadener Verein liegt unser geografischer Schwerpunkt auf dem Raum Wiesbaden und dem historischen Nassauer Land – dem Gebiet, das heute grob den Rheingau-Taunus-Kreis, den Lahn-Dill-Kreis und angrenzende Regionen umfasst. Unsere Mitglieder sind jedoch deutschlandweit verteilt, und wir sind grundsätzlich auch überregional für Veranstaltungen verfügbar.</p><p>Deshalb spielen alle drei Darstellungen in dieser Region.</p>$t$,
   $t$<p>Unser Schwerpunkt ist der Raum Wiesbaden und das historische Nassauer Land, grob der heutige Rheingau-Taunus-Kreis, der Lahn-Dill-Kreis und die angrenzenden Gebiete. Alle drei Darstellungen spielen in dieser Region.</p><p>Unsere Mitglieder wohnen über ganz Deutschland verteilt, deshalb kommen wir auch zu Veranstaltungen in anderen Gegenden.</p>$t$],
  [$t$<p>Unser Angebot richtet sich vor allem an Veranstalter, die historischen Inhalt und Vermittlung in den Mittelpunkt stellen.</p><p>Formate, die vor allem auf Unterhaltung oder Fantasy setzen, passen daher in der Regel weniger zu unserer Arbeit.</p>$t$,
   $t$<p>Am besten passen wir zu Veranstaltungen, bei denen es um Geschichte und ihre Vermittlung geht. Für Formate, die vor allem unterhalten sollen oder Fantasy zeigen, sind wir meist nicht die Richtigen.</p>$t$],
  [$t$<p>Sie möchten uns für eine Veranstaltung anfragen? Wir freuen uns darüber.</p><p>Je mehr Informationen Sie uns bereits zu Termin, Ort und Art der Veranstaltung geben können, desto besser können wir einschätzen, ob und wie wir zusammenpassen.</p>$t$,
   $t$<p>Schreiben Sie uns, wann und wo die Veranstaltung stattfindet und was Sie vorhaben. Dann können wir schnell einschätzen, ob und wie wir dazu passen.</p>$t$],
  [$t$Welche Epochen und Handwerke wir zeigen können – nach Zeitstellung geordnet. Sprechen Sie uns gern an, wenn Sie etwas Bestimmtes suchen.$t$,
   $t$Diese Epochen und Handwerke können wir zeigen. Wenn Sie etwas Bestimmtes suchen, fragen Sie uns.$t$]
]);

select pg_temp.tausche('verein', array[
  [$t$<p>Diu lebendec Histôrje – mittelhochdeutsch für „die lebendige Geschichte“ – ist ein eingetragener gemeinnütziger Verein aus Wiesbaden.</p>$t$,
   $t$<p>Diu lebendec Histôrje (mittelhochdeutsch für „die lebendige Geschichte“) ist ein eingetragener gemeinnütziger Verein aus Wiesbaden.</p>$t$],
  [$t$<h2>Unser Anspruch</h2><p>Geschichte lebendig zu machen bedeutet für uns nicht, sie zu vereinfachen oder zu romantisieren.</p><p>Unsere Darstellungen orientieren sich möglichst eng an historischen Quellen, archäologischen Funden und dem aktuellen Forschungsstand. Dabei interessieren wir uns besonders für den sogenannten historischen „Standardfall“ – also für das, was für die meisten Menschen einer Zeit typisch war, und nicht nur für spektakuläre Einzelfunde.</p><p>Viele der von uns verwendeten Kleidungsstücke, Ausrüstungsgegenstände und Alltagsobjekte entstehen in eigener Arbeit innerhalb der Gruppe – von Leder- und Holzarbeiten bis zu handgenähter Kleidung. Grundlage dafür sind Rekonstruktionen aus Museumsfunden, zeitgenössischen Abbildungen und schriftlichen Quellen.</p><p>Uns interessiert vor allem der Alltag: wie die Menschen wohnten, arbeiteten und sich kleideten.</p>$t$,
   $t$<h2>Unser Anspruch</h2><p>Unsere Darstellungen halten sich so eng wie möglich an Schriftquellen, Bodenfunde und den Stand der Forschung. Uns interessiert der historische „Standardfall“: das, was für die meisten Menschen einer Zeit typisch war, also wie sie wohnten, arbeiteten und sich kleideten. Spektakuläre Einzelfunde sind dafür weniger wichtig.</p><p>Viele Kleidungsstücke, Ausrüstungs- und Alltagsgegenstände stellen wir selbst her, von Leder- und Holzarbeiten bis zu handgenähter Kleidung. Vorlagen sind Museumsfunde, zeitgenössische Abbildungen und Schriftquellen.</p>$t$],
  [$t$<p><strong>Living History (gelebte Geschichte)</strong> ist der Versuch, historische Lebenswelten so authentisch wie möglich zu rekonstruieren und darzustellen.</p><p>Dabei grenzen wir uns klar von Fantasy, LARP (Live Action Role Playing) oder reiner Unterhaltung auf klassischen Mittelaltermärkten ab. Ebenso lehnen wir jede Form von politisch motivierter Militärverherrlichung ab. Bei uns gibt es keine Magie und keine nachgestellten Schlachten. Wo wir Personen darstellen, sind es typische Menschen ihrer Zeit, keine Helden.</p><p>Wir wollen zeigen, wie Menschen früher gelebt und gearbeitet haben, so genau, wie die Quellen es zulassen.</p>$t$,
   $t$<p>Living History (gelebte Geschichte) heißt: nachbauen und zeigen, wie Menschen früher gelebt und gearbeitet haben, so genau, wie die Quellen es zulassen.</p><p>Mit Fantasy, LARP (Live Action Role Playing) oder der Unterhaltung auf klassischen Mittelaltermärkten hat das wenig zu tun. Bei uns gibt es keine Magie und keine nachgestellten Schlachten. Wo wir Personen darstellen, sind es typische Menschen ihrer Zeit, keine Helden. Politisch motivierte Verherrlichung von Militär lehnen wir ab.</p>$t$],
  [$t$<h2>Unsere Arbeitsweise</h2><p>Recherche und praktisches Umsetzen gehören für uns untrennbar zusammen.</p><p>Viele unserer Projekte beginnen mit der Frage, wie bestimmte Dinge historisch tatsächlich ausgesehen oder funktioniert haben. Die Ergebnisse dieser Recherche setzen wir anschließend praktisch um – häufig bei unseren gemeinsamen Bastel- und Recherchetreffen.</p><p>Ein großer Teil der Kleidung und Ausrüstung, die wir in unseren Darstellungen verwenden, entsteht so Schritt für Schritt innerhalb der Gruppe.</p>$t$,
   $t$<h2>Unsere Arbeitsweise</h2><p>Meist beginnt ein Projekt mit einer Frage: Wie sah ein Gegenstand damals aus, und wie hat er funktioniert? Die Antwort suchen wir in Quellen und Funden. Dann bauen wir das Stück nach, oft bei unseren gemeinsamen Bastel- und Recherchetreffen.</p>$t$],
  [$t$<p>Unsere Darstellungen zeigen wir vor allem auf Veranstaltungen von Museen und historischen Einrichtungen. Dort versuchen wir, Geschichte für Besucher möglichst unmittelbar erfahrbar zu machen.</p><p>Das geschieht durch Gespräche, Displayarbeit und verschiedene Vorführungen, zum Beispiel:</p>$t$,
   $t$<p>Wir treten vor allem bei Veranstaltungen von Museen und historischen Einrichtungen auf. Dort sprechen wir mit Besuchern, zeigen Ausrüstung und führen etwas vor, zum Beispiel:</p>$t$],
  [$t$<li>„Arming a Knight“ – das Anlegen einer Ritterrüstung</li>$t$,
   $t$<li>„Arming a Knight“: das Anlegen einer Ritterrüstung</li>$t$],
  [$t$</ul><p>Dabei verstehen wir uns als Vermittler zwischen historischer Forschung und Öffentlichkeit.</p>$t$,
   $t$</ul>$t$],
  [$t$<p>Unsere Arbeit ist eng mit der Region verbunden. Alle drei Darstellungen spielen im Raum Wiesbaden und im historischen Nassau.</p>$t$,
   $t$<p>Alle drei Darstellungen spielen im Raum Wiesbaden und im historischen Nassau.</p>$t$],
  [$t$<p>Der einfachste erste Schritt ist ein unverbindliches Gespräch. Schreib uns einfach über das Kontaktformular – wir melden uns, laden dich zu einem unserer Treffen ein und du kannst dir selbst ein Bild machen, bevor du eine Entscheidung triffst.</p>$t$,
   $t$<p>Am einfachsten fängst du mit einem unverbindlichen Gespräch an. Schreib uns über das Kontaktformular. Wir melden uns und laden dich zu einem unserer Treffen ein, dort kannst du dir ein Bild machen, bevor du dich entscheidest.</p>$t$]
]);

select pg_temp.tausche('epochen/1815', array[
  [$t$Napoleonik – Nassau bei Waterloo$t$,
   $t$Napoleonik: Nassau bei Waterloo$t$],
  [$t$<p>Diese Darstellung ist noch im Aufbau. Wenn du mitmachen oder eigene Recherchen beisteuern willst, schreib uns.</p>$t$,
   $t$<p>Diese Darstellung bauen wir gerade erst auf. Wenn du mitmachen oder eigene Recherchen beisteuern willst, schreib uns.</p>$t$],
  [$t$Ein Wort zur Vollständigkeit$t$,
   $t$Noch im Aufbau$t$],
  [$t$<p>Wiesbaden, 1815. Die Stadt ist Residenzstadt des Herzogtums Nassau – eines der vielen deutschen Kleinstaaten, die nach dem Ende der napoleonischen Ära neu geordnet werden. Nassau hat die letzten Jahre als Rheinbund-Mitglied überstanden, hat auf der Seite Napoleons gekämpft, und hat im Dezember 1813 im richtigen Moment die Seiten gewechselt. Nun steht sein Regiment auf dem Schlachtfeld von Waterloo – auf der Seite der Sieger.</p><p>Einer der Männer, die dieses Regiment befehligen, ist in Wiesbaden geboren: August von Kruse, Jahrgang 1779, kommandierender Offizier des 1. Nassauischen Linien-Regiments.</p>$t$,
   $t$<p>1815 ist Wiesbaden Residenzstadt des Herzogtums Nassau, eines der vielen deutschen Kleinstaaten, die nach dem Ende der napoleonischen Zeit neu geordnet werden. Nassau war Mitglied des Rheinbunds und hat auf der Seite Napoleons gekämpft, bis es im Dezember 1813 die Seiten wechselte. Bei Waterloo steht das nassauische Regiment auf der Seite der Sieger.</p><p>Sein Kommandeur stammt aus Wiesbaden: August von Kruse, geboren 1779, führt das 1. Nassauische Linien-Regiment.</p>$t$],
  [$t$<p>Wir stellen die 1. Kompanie des 1. Nassauischen Linien-Regiments dar – die Grenadiere, erkennbar an ihrer Uniform in nassauischem Grün mit gelben Trageriemen. Der Zeitraum ist das Jahr 1815, der Fokus liegt auf den Wochen um die Waterloo-Kampagne: Quatre Bras am 16. Juni, Waterloo am 18. Juni.</p><p>Kleidung, Ausrüstung und Bewaffnung folgen dem aktuellen Forschungsstand zur nassauischen Armee der Befreiungskriege. Wir arbeiten quellenbasiert – mit besonderem Blick auf die nassauischen Regimentsgeschichten und die Bestände des Hessischen Hauptstaatsarchivs Wiesbaden.</p>$t$,
   $t$<p>Wir stellen die 1. Kompanie des 1. Nassauischen Linien-Regiments dar, die Grenadiere. Man erkennt sie an der Uniform in nassauischem Grün mit gelben Trageriemen. Wir zeigen das Jahr 1815, vor allem die Wochen um Quatre Bras (16. Juni) und Waterloo (18. Juni).</p><p>Kleidung, Ausrüstung und Bewaffnung richten sich nach dem Stand der Forschung zur nassauischen Armee der Befreiungskriege. Wichtige Quellen sind die nassauischen Regimentsgeschichten und die Bestände des Hessischen Hauptstaatsarchivs Wiesbaden.</p>$t$],
  [$t$<h3>Der Seitenwechsel – Dezember 1813</h3><p>Nassau war Mitglied des Rheinbunds und hatte auf der Seite Napoleons gekämpft. Am 10. Dezember 1813 vollzieht August von Kruse mit seinem Regiment den Seitenwechsel zur britischen Linie – mit geheimen Befehlen aus Wiesbaden, präzise geplant und im richtigen Moment ausgeführt. Wellington soll Kruse danach mit den Worten empfangen haben: „Ich hoffe, General, dass Ihre heutigen Aktionen genauso klug sind wie Ihre gestrigen“ – eine Anspielung auf den Frontwechsel, die sowohl Lob als auch Misstrauen enthielt. Nassau steht fortan auf der Seite der Koalition.</p>$t$,
   $t$<h3>Der Seitenwechsel im Dezember 1813</h3><p>Am 10. Dezember 1813 läuft August von Kruse mit seinem Regiment zu den Briten über, auf geheimen Befehl aus Wiesbaden. Wellington soll ihn danach mit den Worten empfangen haben: „Ich hoffe, General, dass Ihre heutigen Aktionen genauso klug sind wie Ihre gestrigen.“ Darin lag Lob, aber auch Misstrauen. Von da an kämpft Nassau auf der Seite der Koalition.</p>$t$],
  [$t$<h3>Quatre Bras und Waterloo – Juni 1815</h3><p>Beim Gefecht bei Quatre Bras am 16. Juni 1815 kämpfen nassauische Einheiten in vorderster Linie – und verlieren dabei erhebliche Teile ihrer Mannschaft. Zwei Tage später, bei Waterloo, sind die Nassauer über das gesamte Schlachtfeld verteilt: in der Verteidigung des Gehöfts Hougoumont, im Zentrum der alliierten Linie, und im entscheidenden Moment des Gegenstoßes. Wellington nennt die nassauischen Truppen später unter den verlässlichsten seiner Verbündeten.</p>$t$,
   $t$<h3>Quatre Bras und Waterloo, Juni 1815</h3><p>Bei Quatre Bras kämpfen nassauische Einheiten am 16. Juni 1815 in vorderster Linie und verlieren dabei viele Männer. Zwei Tage später bei Waterloo stehen Nassauer an mehreren Stellen des Schlachtfelds: bei der Verteidigung des Gehöfts Hougoumont, im Zentrum der alliierten Linie und beim entscheidenden Gegenstoß. Wellington zählt die nassauischen Truppen später zu seinen verlässlichsten Verbündeten.</p>$t$],
  [$t$<h3>August von Kruse – Wiesbadens Mann bei Waterloo</h3><p>August von Kruse wird 1779 in Wiesbaden geboren, tritt früh in nassauische Dienste und steigt zum kommandierenden Offizier des 1. Linien-Regiments auf. Er führt das Regiment durch den Seitenwechsel, durch Quatre Bras und durch Waterloo. Seine Biographie ist beispielhaft für die Lage kleiner deutscher Staaten in dieser Epoche: loyale Pflichterfüllung gegenüber wechselnden Herren, navigiert mit militärischem Geschick und politischem Gespür.</p>$t$,
   $t$<h3>August von Kruse, ein Wiesbadener bei Waterloo</h3><p>August von Kruse wird 1779 in Wiesbaden geboren, tritt früh in nassauische Dienste und wird Kommandeur des 1. Linien-Regiments. Er führt das Regiment durch den Seitenwechsel, bei Quatre Bras und bei Waterloo. An seinem Lebenslauf sieht man die Lage der kleinen deutschen Staaten dieser Zeit: Ihre Offiziere dienten wechselnden Herren und brauchten dafür militärisches wie politisches Geschick.</p>$t$]
]);

select pg_temp.tausche('epochen/mittelalter', array[
  [$t$<p>Wir zeigen das Leben in diesem Umfeld: nicht die Fürsten und ihre Hofhaltung, sondern den Niederadel und die einfache Bevölkerung – die Menschen, die den Alltag dieser Region tragen.</p>$t$,
   $t$$t$],
  [$t$<p>Wir bewegen uns im Zeitraum zwischen 1290 und 1310 – einer Phase, in der das Nassauer Land politisch aufgewühlt und gleichzeitig vergleichsweise dicht erschlossen ist. Es ist eine Zeit, in der die Region von den Grafen von Nassau regiert wurde, Städte aufblühten und der Alltag der Menschen von Landwirtschaft, Handwerk und Glauben geprägt war. Wir zeigen den Niederadel und die einfachen Leute, die auf einer Burg lebten und arbeiteten.</p><p>Kleidung, Bewaffnung, Alltagsgegenstände und Handwerk folgen dem aktuellen Forschungsstand. Wir arbeiten quellenbasiert – mit Blick auf archäologische Befunde, Schriftquellen und Bildquellen aus dem nassauisch-rheinischen Raum.</p>$t$,
   $t$<p>Unsere Darstellung spielt zwischen 1290 und 1310. Politisch ist das Nassauer Land in diesen Jahren unruhig, zugleich ist es für die Zeit recht dicht erschlossen. Wir zeigen den Niederadel und die einfachen Leute, die auf einer Burg lebten und arbeiteten, nicht den Hof der Grafen.</p><p>Kleidung, Bewaffnung, Alltagsgegenstände und Handwerk richten sich nach dem Stand der Forschung. Wir stützen uns auf Bodenfunde, Schrift- und Bildquellen aus dem nassauisch-rheinischen Raum.</p>$t$],
  [$t$<h3>Adolf von Nassau – der König aus Wiesbaden, 1292–1298</h3><p>1292 wählen die Kurfürsten Adolf von Nassau zum deutschen König – einen mittleren Grafen aus der Region, der als Kompromisskandidat gilt und gerade deshalb gewählt wird. Sein Herrschaftszentrum liegt in Wiesbaden und auf der Burg Sonnenberg. Sechs Jahre später, am 2. Juli 1298, wird er abgesetzt – als erster deutscher König überhaupt ohne päpstlichen Bann – und fällt noch am selben Tag in der Schlacht bei Göllheim gegen seinen Nachfolger Albrecht I. von Habsburg.$t$,
   $t$<h3>Adolf von Nassau, König 1292–1298</h3><p>1292 wählen die Kurfürsten Adolf von Nassau zum deutschen König. Er ist ein Graf mittleren Rangs aus der Region und wird gerade deshalb als Kompromiss gewählt. Sein Herrschaftszentrum liegt in Wiesbaden und auf der Burg Sonnenberg. Im Juni 1298 wird er abgesetzt, als erster deutscher König ohne päpstlichen Bann. Am 2. Juli 1298 fällt er in der Schlacht bei Göllheim gegen seinen Nachfolger Albrecht I. von Habsburg.$t$],
  [$t$<h3>Die Grafschaftsteilung 1303 – und was danach kommt</h3><p>1303 wird die Grafschaft Nassau geteilt: Die walramische Linie sichert sich Wiesbaden, Idstein und Sonnenberg – der Kern dessen, was später als Nassau-Weilburg und Nassau-Idstein weiterlebt.$t$,
   $t$<h3>Die Teilung der Grafschaft 1303</h3><p>1303 wird die Grafschaft Nassau geteilt. Die walramische Linie erhält Wiesbaden, Idstein und Sonnenberg; daraus gehen später Nassau-Weilburg und Nassau-Idstein hervor.$t$]
]);

select pg_temp.tausche('epochen/wk1', array[
  [$t$Erster Weltkrieg – Pioniere aus Nassau$t$,
   $t$Erster Weltkrieg: Pioniere aus Nassau$t$],
  [$t$<p>Wiesbaden, Herbst 1914. Die Kurstadt am Rhein ist Garnisonsstadt und Heimat des XVIII. Armeekorps. Aus den Dörfern und Städten der Provinz Hessen-Nassau – aus Hofheim am Taunus, aus Massenheim, aus dem Rheingau – werden Männer einberufen, gemustert, eingekleidet. Viele von ihnen landen beim 1. Nassauischen Pionier-Bataillon Nr. 21, dessen Ersatzbataillon im nahen Mainz stationiert ist.</p><p>Um den Alltag eines Pioniers greifbarer zu machen, erzählen wir unsere Darstellung anhand zweier beispielhafter Figuren: Johann Treisbach aus Massenheim und Carl Henneke aus Hofheim. Beide sind fiktiv, stehen jedoch stellvertretend für die Tausenden einfachen Pioniere aus dieser Region.</p>$t$,
   $t$<p>Im Herbst 1914 ist die Kurstadt Wiesbaden Garnisonsstadt im Bereich des XVIII. Armeekorps. In den Dörfern und Städten der Provinz Hessen-Nassau, etwa in Hofheim am Taunus, in Massenheim und im Rheingau, werden Männer einberufen, gemustert und eingekleidet. Viele kommen zum 1. Nassauischen Pionier-Bataillon Nr. 21, dessen Ersatzbataillon im nahen Mainz liegt.</p><p>Unsere Darstellung folgt zwei erfundenen Pionieren: Johann Treisbach aus Massenheim und Carl Henneke aus Hofheim. Sie stehen für die vielen tausend einfachen Pioniere aus dieser Region.</p>$t$],
  [$t$<p>Wir bewegen uns im Zeitraum November 1916 bis März 1917.$t$,
   $t$<p>Die Darstellung spielt zwischen November 1916 und März 1917.$t$],
  [$t$die 2. und 3. Kompanie der 25. Infanterie-Division – einer Großherzoglich Hessischen Division. Die Männer einer Kompanie kämpften und arbeiteten nicht Seite an Seite mit den Männern der anderen, sondern verteilt über das gesamte Korps.</p>$t$,
   $t$die 2. und 3. Kompanie der 25. (Großherzoglich Hessischen) Infanterie-Division. Die Kompanien arbeiteten und kämpften also getrennt voneinander, verteilt über das ganze Korps.</p>$t$],
  [$t$<p>Unsere Darstellung zeigt den Alltag dieser Männer: die Ausrüstung, die Uniform, das Werkzeug des Feldpioniers. Den Feldrock M13 mit schwarzem Kragen und ponceauroten Schulterklappen. Die Beilpicke M1909 am Koppel. Die Gasmaske M16 in ihrer feldgrauen Bereitschaftsbüchse, die seit Juni 1916 zum Standard gehörte. Den Tornister, dessen Inhalt nach Vorschrift gepackt war – und dessen Zeltbahn die Soldaten zynisch Heldensarg nannten.</p>$t$,
   $t$<p>Wir zeigen Uniform, Ausrüstung und Werkzeug des Feldpioniers: den Feldrock M13 mit schwarzem Kragen und ponceauroten Schulterklappen, die Beilpicke M1909 am Koppel, die Gasmaske M16 in der feldgrauen Bereitschaftsbüchse, die seit Juni 1916 Standard war, und den nach Vorschrift gepackten Tornister. Die Zeltbahn darin nannten die Soldaten zynisch „Heldensarg“.</p>$t$],
  [$t$<p>Im Herbst 1916 steht das XVIII. Armeekorps an zwei der härtesten Frontabschnitte des Westens – bevor es im Winter an die Somme verlegt wird, wo Treisbach und Henneke den Jahreswechsel 1916/17 im Schlamm der Stellungen verbringen.</p>$t$,
   $t$<p>Im Herbst 1916 liegt das XVIII. Armeekorps zwischen Maas und Mosel. Im Winter wird es an die Somme verlegt, wo Treisbach und Henneke den Jahreswechsel 1916/17 in den Stellungen verbringen.</p>$t$],
  [$t$<p>Bevor das Korps an die Somme verlegt wird, kämpfen seine Einheiten in den Stellungen zwischen Maas und Mosel – auf den Maashöhen bei Spada, bei St. Mihiel und im Wald von Apremont und Ailly. Über diesen Abschnitt wurde wenig berichtet. Trotzdem starben dort täglich Soldaten, vor allem durch Artillerie und Gas.</p>$t$,
   $t$<p>Die Einheiten des Korps liegen auf den Maashöhen bei Spada, bei St. Mihiel und im Wald von Apremont und Ailly. Über diesen Abschnitt wurde wenig berichtet, doch auch dort starben täglich Soldaten, vor allem durch Artillerie und Gas.</p>$t$],
  [$t$Karte der Provinz Hessen-Nassau – Heimatregion des XVIII. Armeekorps$t$,
   $t$Karte der Provinz Hessen-Nassau, Heimatregion des XVIII. Armeekorps$t$]
]);

-- Besucherhinweise und Suchmaschinen-Beschreibung: nur, wo der Text noch
-- unverändert ist.
update public.epoch_visitor_items set text = 'Nassaus Weg durch die Napoleonischen Kriege, vom Rheinbund bis Waterloo'
where text = 'Nassaus Weg durch die Napoleonischen Kriege – vom Rheinbund bis Waterloo';
update public.epoch_visitor_items set text = 'Pioniertechnik und Stellungsbau: wie eine Front funktionierte'
where text = 'Pioniertechnik und Stellungsbau – wie eine Front funktionierte';
update public.epoch_visitor_items set text = '„Arming a Knight“: das Anlegen einer vollständigen Ritterrüstung'
where text = '"Arming a Knight" – das Anlegen einer vollständigen Ritterrüstung';

update public.app_settings
set seo_description = 'Gemeinnütziger Living-History-Verein aus Wiesbaden. Wir stellen nassauische Geschichte nach den Quellen dar: die Grafschaft Nassau um 1300, das Jahr 1815 und 1916/17.'
where seo_description = 'Gemeinnütziger Living-History-Verein aus Wiesbaden: quellenbasierte Darstellungen nassauischer Geschichte – Grafschaft Nassau um 1300, 1815 und 1916/17.';
