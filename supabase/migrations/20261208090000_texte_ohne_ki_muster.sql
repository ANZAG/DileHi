-- Texte der öffentlichen Seiten ohne die typischen Muster maschinell
-- geschriebener Texte: kein Pathos, keine „nicht nur …, sondern“-Wendungen,
-- keine Dreierreihungen und Schlussformeln. Dazu der Vereins-Slogan und die
-- Mail „Willkommen“.
--
-- Die englischen und französischen Fassungen der Seiten werden hier nicht
-- angefasst: Der Auslöser auf site_pages kennzeichnet sie als veraltet, und
-- sie werden aus dem neuen Deutsch neu übersetzt, damit sie die alten Muster
-- nicht weitertragen.

-- Ersetzt ganze Absätze im gespeicherten Inhalt. Verglichen wird mit der
-- JSON-Schreibweise des Textes, damit Anführungszeichen im Inhalt passen.
-- Eine Stelle, die der Verein inzwischen selbst umgeschrieben hat, bleibt
-- stehen und wird als Warnung gemeldet; eine fehlende Seite bleibt unberührt.
create function pg_temp.tausche(seite text, paare text[][]) returns void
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
  [$t$<p>Seit 2011 beschäftigen wir uns als Wiesbadener Verein mit der Geschichte des Nassauer Landes – vom Spätmittelalter bis zum Ersten Weltkrieg.</p><p>In unseren Darstellungen versuchen wir, diese Zeit möglichst authentisch erfahrbar zu machen und den Menschen von damals wieder ein Gesicht zu geben – auf Grundlage historischer Quellen und sorgfältiger Recherche.</p>$t$,
   $t$<p>Seit 2011 stellen wir als Wiesbadener Verein Menschen aus dem Nassauer Land dar: um 1300, 1815 und 1916/17. Kleidung und Ausrüstung bauen wir nach Funden, Bildern und Schriftquellen nach.</p>$t$],
  [$t$<p>In unseren Darstellungen versuchen wir, diese Zeit möglichst authentisch erfahrbar zu machen – auf Grundlage historischer Quellen, archäologischer Funde und eigener Rekonstruktionen. Besonders interessiert uns dabei der Alltag gewöhnlicher Menschen und nicht nur das Leben von Herrschern oder Militärs.</p><p>Unsere Arbeit zeigen wir vor allem auf Veranstaltungen von Museen und historischen Einrichtungen, wo wir Geschichte durch Gespräche, Vorführungen und Displayarbeit für Besucher greifbar machen.</p>$t$,
   $t$<p>Wir stützen uns auf Schriftquellen, Bodenfunde und eigene Nachbauten. Uns interessiert vor allem der Alltag gewöhnlicher Menschen, weniger der von Herrschern und Offizieren.</p><p>Wir treten vor allem bei Museen und historischen Einrichtungen auf. Dort zeigen wir Ausrüstung, führen Handwerk vor und beantworten Fragen.</p>$t$],
  [$t$Geschichte begeistert dich – und vielleicht möchtest du mehr als nur zuschauen?$t$,
   $t$Du möchtest selbst mitmachen? Hier steht, wie wir arbeiten und wie du dazukommst.$t$]
]);

select pg_temp.tausche('verein', array[
  [$t$<p>Entstanden ist unsere Gruppe aus einem Freundeskreis, der eine gemeinsame Leidenschaft verbindet: Geschichte – und besonders das Mittelalter. 2011 beschlossen wir, diese Begeisterung gemeinsam weiterzuverfolgen und historische Darstellungen zu erarbeiten. Zwei Jahre später wurde der Verein offiziell gegründet und ins Vereinsregister eingetragen.</p><p>Heute sind wir eine Gruppe von rund 15 Menschen, deren Mitglieder deutschlandweit verteilt sind – mit einem Schwerpunkt auf Wiesbaden und Umgebung. Gemeinsam beschäftigen wir uns intensiv mit verschiedenen Epochen der regionalen Geschichte: von der mittelalterlichen Grafschaft über das Herzogtum Nassau bis in die Zeit des Ersten Weltkriegs.</p>$t$,
   $t$<p>Der Verein ist aus einem Freundeskreis entstanden, der sich für Geschichte und besonders für das Mittelalter interessierte. 2011 begannen wir, gemeinsam Darstellungen zu erarbeiten; 2013 wurde der Verein gegründet und eingetragen.</p><p>Heute sind wir rund 15 Mitglieder. Wir wohnen über ganz Deutschland verteilt, die meisten in Wiesbaden und Umgebung. Wir stellen drei Zeitabschnitte dar: die Grafschaft Nassau um 1300, das Herzogtum Nassau 1815 und die Provinz Hessen-Nassau 1916/17.</p>$t$],
  [$t$<p>Besonders interessiert uns dabei nicht das Leben der großen Herrscher, sondern der Alltag gewöhnlicher Menschen. Wie lebten sie? Wie arbeiteten sie? Was trugen sie – und wie sah ihr Alltag tatsächlich aus?</p><p>Geschichte bedeutet für uns aber auch Verantwortung. Gegen Klischees wie „das Mittelalter war nur rückständig und dreckig“ arbeiten wir ebenso bewusst wie gegen jede romantisierende Verklärung der Vergangenheit.</p><p>Waffen, Rüstungen und Uniformen können faszinierend sein – doch wir zeigen sie immer im Bewusstsein, welchem Zweck sie dienten.</p>$t$,
   $t$<p>Uns interessiert vor allem der Alltag: wie die Menschen wohnten, arbeiteten und sich kleideten.</p><p>Wir wenden uns gegen Klischees wie „das Mittelalter war dreckig und rückständig“ ebenso wie gegen Verklärung. Waffen und Uniformen zeigen wir zusammen mit dem, wofür sie gebraucht wurden.</p>$t$],
  [$t$ Wir verstehen uns als Brücke zwischen theoretischer Forschung und der öffentlichen Wahrnehmung.</p>$t$,
   $t$</p>$t$],
  [$t$Es gibt bei uns keine Magie, keine fiktiven Charaktere und keine glorifizierenden Schlachtennachstellungen.</p><p>Unser Ziel ist die fundierte, objektive und respektvolle Auseinandersetzung mit der Realität vergangener Epochen – mit all ihren Facetten, Handwerken und Alltagsbeschwernissen.</p>$t$,
   $t$Bei uns gibt es keine Magie und keine nachgestellten Schlachten. Wo wir Personen darstellen, sind es typische Menschen ihrer Zeit, keine Helden.</p><p>Wir wollen zeigen, wie Menschen früher gelebt und gearbeitet haben, so genau, wie die Quellen es zulassen.</p>$t$],
  [$t$<p>Unsere Arbeit ist eng mit der Region verbunden. Der Raum Wiesbaden und das historische Nassau bieten eine außergewöhnlich vielschichtige Geschichte – von der Stauferzeit über das Herzogtum Nassau bis in die Umbrüche des 20. Jahrhunderts.</p><p>Diese Geschichte sichtbar zu machen und verständlich zu vermitteln, ist der Kern unserer Arbeit.</p><p>Denn am Ende geht es uns um genau das:</p><p><em>Geschichte nicht nur zu erzählen, sondern erlebbar zu machen.</em></p><p>Fragen zur Mitgliedschaft oder zum Verein? Schreibt uns gerne.</p>$t$,
   $t$<p>Unsere Arbeit ist eng mit der Region verbunden. Alle drei Darstellungen spielen im Raum Wiesbaden und im historischen Nassau.</p><p>Fragen zur Mitgliedschaft oder zum Verein? Schreib uns.</p>$t$],
  [$t$<p>Wer bei uns Mitglied wird, wird Teil einer kleinen, engagierten Gruppe, die gemeinsam forscht, bastelt und Geschichte lebendig macht. Mitgliedschaft heißt nicht nur, bei Veranstaltungen dabei zu sein – sie bedeutet vor allem, aktiv an der Gruppe mitzuwirken: beim Recherchieren, beim Herstellen von Ausrüstung, beim Vorbereiten und Durchführen von Präsentationen.</p>$t$,
   $t$<p>Mitglied sein heißt bei uns vor allem mitarbeiten: recherchieren, Ausrüstung herstellen, Auftritte vorbereiten. Mit zu Veranstaltungen fahren gehört dazu, ist aber nicht alles.</p>$t$],
  [$t$<ul><li>Echtes Interesse an Geschichte – besonders an regionaler und Alltagsgeschichte</li><li>Bereitschaft, sich aktiv einzubringen und eigene Projekte zu übernehmen</li><li>Handwerkliches Geschick oder die Motivation, es zu entwickeln</li><li>Teamgeist und Zuverlässigkeit – bei Treffen wie bei Veranstaltungen</li></ul><p>Vorkenntnisse in einem bestimmten Handwerk oder einer Epoche sind keine Voraussetzung – wichtiger ist die Neugier und der Wille, Dinge ernsthaft zu erarbeiten.</p>$t$,
   $t$<ul><li>Interesse an Geschichte, besonders an Alltags- und Regionalgeschichte</li><li>Lust, selbst Projekte zu übernehmen</li><li>Geschick mit den Händen oder die Bereitschaft, es zu lernen</li><li>Zuverlässigkeit bei Treffen und Auftritten</li></ul><p>Vorkenntnisse in einem bestimmten Handwerk oder einer Epoche brauchst du nicht. Wichtiger sind Neugier und der Wille, Dinge ernsthaft zu erarbeiten.</p>$t$]
]);

select pg_temp.tausche('fuer-veranstalter', array[
  [$t$<p>Wir sind ein Wiesbadener Verein, der Alltag, Handwerk und Militärgeschichte des Nassauer Landes zeigt, vom Mittelalter über die Napoleonik bis zum Ersten Weltkrieg. Dabei arbeiten wir mit Partnern zusammen, die historische Bildung und Authentizität in den Mittelpunkt stellen.</p>$t$,
   $t$<p>Wir sind ein Wiesbadener Verein und zeigen Alltag, Handwerk und Militär im Nassauer Land um 1300, 1815 und 1916/17. Wir treten in Museen, auf Burgen und bei Veranstaltungen mit historischem Anspruch auf.</p>$t$],
  [$t$Wir zeigen Geschichte zum Anfassen$t$,
   $t$Was wir zeigen$t$],
  [$t$Wir präsentieren rekonstruierte Alltagsgegenstände, Kleidung, Ausrüstung und Handwerk und erklären den historischen Kontext fundiert und verständlich für jedes Publikum.</p><p>Wir verstehen uns dabei nicht als Kulisse, sondern als Gesprächspartner. Besucher können Fragen stellen, Objekte aus der Nähe betrachten und mit uns über Geschichte ins Gespräch kommen.</p>$t$,
   $t$Wir zeigen nachgebaute Alltagsgegenstände, Kleidung, Ausrüstung und Handwerk und erklären, wozu die Dinge dienten. Besucher können Fragen stellen und Stücke aus der Nähe ansehen.</p>$t$],
  [$t$<p>Dieser regionale Fokus spiegelt sich auch in unseren Darstellungen wider: Wir beschäftigen uns bewusst mit der Geschichte dieser Region und den Menschen, die hier gelebt haben.</p>$t$,
   $t$<p>Deshalb spielen alle drei Darstellungen in dieser Region.</p>$t$]
]);

select pg_temp.tausche('epochen/mittelalter', array[
  [$t$Wiesbaden um 1300. Die Stadt ist kein bedeutendes Handelszentrum, keine freie Reichsstadt – aber sie liegt im Herzen einer Grafschaft, die gerade auf dem Höhepunkt ihrer Macht angekommen ist.$t$,
   $t$Wiesbaden ist um 1300 eine kleine Stadt ohne große Bedeutung für den Handel. Sie gehört zur Grafschaft Nassau, die in diesen Jahren ihren größten Einfluss hat.$t$],
  [$t$Auf Veranstaltungen versuchen wir, die Welt des Spätmittelalters verständlich und greifbar zu machen.$t$,
   $t$Auf Veranstaltungen zeigen wir, wie die Menschen im Spätmittelalter lebten und arbeiteten.$t$],
  [$t$Unsere Darstellung zeigt den Niederadel und die einfache Bevölkerung der Region: keine Könige, keine großen Schlachten, sondern das Leben derer, die eine Burg bewohnen, bewirtschaften und verteidigen.$t$,
   $t$Wir zeigen den Niederadel und die einfachen Leute, die auf einer Burg lebten und arbeiteten.$t$],
  [$t$<p>Die Jahre zwischen 1290 und 1310 sind für das Nassauer Land keine ruhige Zeit – sie sind geprägt von einem unerwarteten Aufstieg, einem politischen Sturz und seinen Folgen für eine Grafschaft, die danach nie wieder dieselbe sein wird.</p>$t$,
   $t$<p>In diesen zwanzig Jahren wird ein Graf von Nassau König, wird abgesetzt und fällt in der Schlacht. Danach wird die Grafschaft geteilt.</p>$t$],
  [$t$<h3>Kloster Klarenthal und Burg Sonnenberg – Nassau baut, 1296</h3><p>Am 2. Februar 1296 legt Graf Gerlach I. von Nassau den Grundstein für das Klarissenkloster Klarenthal westlich von Wiesbaden – als Grablege und Stiftung der Familie. Gleichzeitig bleibt die Burg Sonnenberg das politische Zentrum der Grafschaft. Beide Orte sind keine abstrakten Herrschaftssymbole: Sie sind Baustellen, Arbeitsorte, Versorgungspunkte – belebt von Handwerkern, Mönchen, Soldaten, Knechten.</p>$t$,
   $t$<h3>Kloster Klarenthal und Burg Sonnenberg</h3><p>König Adolf und seine Frau Imagina stiften das Klarissenkloster Klarenthal westlich von Wiesbaden als Grablege der Familie. Die Burg Sonnenberg bleibt das Zentrum der Grafschaft. An beiden Orten wird gebaut. Handwerker, Knechte und Bewaffnete arbeiten dort und müssen versorgt werden.</p>$t$],
  [$t$ Diese Teilung beendet den kurzen Moment, in dem Nassau als geeinte Grafschaft eine Großmacht im Reichsgefüge sein konnte. Was bleibt, ist eine mittelgroße, gut organisierte Herrschaft – und ein Alltag, der weitergeht.</p>$t$,
   $t$ Danach ist Nassau wieder eine mittelgroße Grafschaft unter vielen.</p>$t$],
  [$t$Besucher können dabei Fragen stellen, Objekte aus der Nähe betrachten und mit uns über Geschichte ins Gespräch kommen.$t$,
   $t$Fragen sind erwünscht, und viele Stücke kann man aus der Nähe ansehen.$t$]
]);

select pg_temp.tausche('epochen/1815', array[
  [$t$<p>Diese Darstellung wächst noch. Die Waterloo-Kampagne ist quellenreich, aber die nassauische Perspektive ist in der deutschsprachigen Forschung lange vernachlässigt worden – wir arbeiten daran, sie sorgfältig aufzuarbeiten. Wer Interesse hat, an dieser Darstellung mitzuwirken oder eigene Recherchen beizusteuern, ist herzlich eingeladen, uns zu kontaktieren.</p>$t$,
   $t$<p>Diese Darstellung ist noch im Aufbau. Wenn du mitmachen oder eigene Recherchen beisteuern willst, schreib uns.</p>$t$],
  [$t$Auf Veranstaltungen machen wir die Welt der nassauischen Soldaten um 1815 anschaulich und verständlich.$t$,
   $t$Auf Veranstaltungen zeigen wir, wie nassauische Soldaten um 1815 lebten und ausgerüstet waren.$t$],
  [$t$<p>Nassau 1815 ist kein neutraler Zuschauer der großen europäischen Politik – es ist ein kleiner Staat, der sich durch geschicktes Lavieren auf der richtigen Seite der Geschichte wiederfindet, und dessen Soldaten dafür einen hohen Preis zahlen.</p>$t$,
   $t$<p>Nassau wechselt im Dezember 1813 die Seite und kämpft 1815 mit den Verbündeten gegen Napoleon. Bei Quatre-Bras und Waterloo verlieren die nassauischen Truppen viele Männer.</p>$t$],
  [$t$genauso klug sind wie Ihre gestrigen"$t$,
   $t$genauso klug sind wie Ihre gestrigen“$t$],
  [$t$Besucher können dabei Fragen stellen, Objekte aus der Nähe betrachten und mit uns über Geschichte ins Gespräch kommen.$t$,
   $t$Fragen sind erwünscht, und viele Stücke kann man aus der Nähe ansehen.$t$]
]);

select pg_temp.tausche('epochen/wk1', array[
  [$t$Auf Veranstaltungen machen wir den Alltag der Soldaten im Ersten Weltkrieg anschaulich und greifbar – mit dem Ziel, Geschichte verständlich und verantwortungsvoll zu vermitteln.$t$,
   $t$Auf Veranstaltungen zeigen wir, wie Soldaten im Ersten Weltkrieg lebten und arbeiteten.$t$],
  [$t$Besucher können dabei Fragen stellen, Objekte aus der Nähe betrachten und mit uns über Geschichte ins Gespräch kommen.$t$,
   $t$Fragen sind erwünscht, und viele Stücke kann man aus der Nähe ansehen.$t$],
  [$t$Treisbach und Henneke sind keine Sturmtruppen, keine Helden im filmischen Sinne. Sie sind Spezialisten: Männer, die Schützengräben anlegen und ausbauen, Drahthindernisse errichten und durchschneiden, Brücken schlagen, Unterkünfte zimmern, Wege befestigen – und wenn es sein muss, sprengen.$t$,
   $t$Treisbach und Henneke sind Pioniere: Sie heben Gräben aus und bauen sie aus, errichten Drahthindernisse und schneiden sie durch, schlagen Brücken, zimmern Unterkünfte, befestigen Wege und sprengen, wenn es nötig ist.$t$],
  [$t$Kein Frontbogen, der in den Zeitungen steht. Aber einer, in dem täglich Menschen sterben: durch Artillerie, durch Gas, durch die schiere Erschöpfung des Stellungskriegs.$t$,
   $t$Über diesen Abschnitt wurde wenig berichtet. Trotzdem starben dort täglich Soldaten, vor allem durch Artillerie und Gas.$t$],
  [$t$Die große britische Offensive vom Sommer 1916 ist längst verblutend zum Stehen gekommen, als das XVIII. Armeekorps Ende November in die Stellungskämpfe an der Somme eintritt. Was bleibt, ist kein Kampf mehr im klassischen Sinne – sondern Matsch, Kälte, Nachtarbeit und Artilleriebeschuss. Genau das ist die Welt, in der Pioniere wie Treisbach und Henneke täglich arbeiten: Gräben ausbaggern, Hindernisse flicken, Verbindungswege aus dem Nichts bauen.$t$,
   $t$Die britische Offensive ist seit Wochen festgefahren, als das Korps Ende November an die Somme kommt. Gekämpft wird kaum noch; der Alltag besteht aus Schlamm, Kälte, Nachtarbeit und Beschuss. Pioniere wie Treisbach und Henneke heben Gräben aus, flicken Hindernisse und legen Verbindungswege an.$t$],
  [$t$<h3>Mahnung, nicht Verherrlichung</h3><p>Der Erste Weltkrieg war für die meisten Soldaten eine jahrelange Zumutung aus Erschöpfung, Hunger, Schlamm und Angst – und für sehr viele das Ende. Treisbach und Henneke sind fiktive Namen, aber sie stehen für reale Menschen: Männer aus Massenheim und Hofheim, deren Erkennungsmarken erhalten geblieben sind, während ihre Geschichte vergessen wurde. Wir zeigen das nicht, um zu verherrlichen. Sondern um zu erinnern.</p>$t$,
   $t$<h3>Warum wir diese Zeit darstellen</h3><p>Der Erste Weltkrieg war für die meisten Soldaten eine jahrelange Zumutung aus Erschöpfung, Hunger, Schlamm und Angst, und für sehr viele das Ende. Die Namen Treisbach und Henneke sind erfunden. Sie stehen für Männer aus Massenheim und Hofheim, von denen oft nur die Erkennungsmarke geblieben ist. Wir stellen sie dar, damit sie nicht vergessen werden.</p>$t$]
]);

-- Nur ersetzen, wenn der Verein den Slogan nicht schon selbst geändert hat.
update public.app_settings
set org_tagline = 'Living History aus Wiesbaden'
where org_tagline = 'Living History & Lebendige Geschichtsvermittlung';

-- Die englische Fassung ist mit dem neuen Slogan abgestimmt und gilt damit
-- als geprüft; Französisch bleibt veraltet und wird neu übersetzt.
insert into public.site_text_translations (kind, ref, lang, value, is_machine, is_stale, reviewed_at)
select 'settings', 'org_tagline', 'en', 'Living history from Wiesbaden', false, false, now()
from public.app_settings
where org_tagline = 'Living History aus Wiesbaden'
on conflict (kind, ref, lang) do update
set value = excluded.value, is_machine = false, is_stale = false, reviewed_at = now();

create temp table willkommen_neu as select
  $t$<p>Hallo {{vorname}},</p><p>der Vorstand hat deinen Aufnahmeantrag angenommen. Willkommen bei <strong>{{verein}}</strong>!</p><p>Termine und alles Weitere findest du auf <a href="{{webseite}}">{{webseiteName}}</a>. In die WhatsApp-Gruppe nehmen wir dich in den nächsten Tagen auf.</p><p>Wenn etwas unklar ist, schreib uns einfach.</p>$t$::text as body;

-- Auch die Vorgabe, auf die „Zurücksetzen“ führt – sonst käme der alte Text
-- über diesen Weg zurück. Eine selbst geänderte Mail bleibt, wie sie ist.
update public.mail_templates m
set body = case when m.body like '%mit viel Herzblut%' then w.body else m.body end,
    defaults = case when m.defaults ? 'body' then jsonb_set(m.defaults, '{body}', to_jsonb(w.body)) else m.defaults end
from willkommen_neu w
where m.key = 'willkommen';

drop table willkommen_neu;
