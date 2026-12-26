-- Englische und französische Fassung der Stellen, die 20261226090000
-- geändert hat (DeepL, danach an die Wortwahl der übrigen Übersetzung
-- angeglichen). Die Platzhalter bleiben, wie sie sind.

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

select pg_temp.uebersetze('verein', 'en', array[
  [$t$<p>Today we have around 15 members.$t$,
   $t$<p>Today we have {{mitglieder}} members.$t$],
  [$t$<h3>What happens next</h3><p>The easiest way to start is a no-obligation chat. Write to us via the contact form. We’ll get back to you and invite you to one of our meetings, where you can see for yourself before you decide.</p>$t$,
   $t$<h3>What it costs</h3><p>The membership fee is currently {{beitrag}} a year.</p><h3>What happens next</h3><p>The easiest way to start is a no-obligation chat. Write to us via the contact form. We’ll get back to you and invite you to one of our meetings, where you can see for yourself before you decide.</p><p>If you’d like to join, you can submit the <a href="/mitglied-werden">membership application</a> online.</p>$t$]
]);

select pg_temp.uebersetze('verein', 'fr', array[
  [$t$<p>Aujourd’hui, nous sommes une quinzaine de membres.$t$,
   $t$<p>Aujourd’hui, nous sommes {{mitglieder}} membres.$t$],
  [$t$<h3>Et ensuite ?</h3><p>Le plus simple, c’est de commencer par un échange sans engagement. Écris-nous via le formulaire de contact. Nous te répondrons et t’inviterons à l’une de nos réunions, où tu pourras te faire une idée avant de te décider.</p>$t$,
   $t$<h3>Combien ça coûte ?</h3><p>La cotisation est actuellement de {{beitrag}} par an.</p><h3>Et ensuite ?</h3><p>Le plus simple, c’est de commencer par un échange sans engagement. Écris-nous via le formulaire de contact. Nous te répondrons et t’inviterons à l’une de nos réunions, où tu pourras te faire une idée avant de te décider.</p><p>Si tu veux nous rejoindre, tu peux remplir la <a href="/mitglied-werden">demande d’adhésion</a> en ligne.</p>$t$]
]);

select pg_temp.uebersetze('fuer-veranstalter', 'en', array[
  [$t$<p>We appear in return for an expense allowance. We agree the amount with you when you get in touch.</p>$t$,
   $t$<p>We appear in return for an expense allowance. We agree the amount with you when you get in touch.</p><h2>How many of us come and what we need</h2><p>We tailor the number of performers to your requirements. We have contacts with other groups and are happy to put you in touch if you are looking for more performers or a different period.</p><p>On site, we need:</p><ul><li>a place to stay overnight: rooms or unpaved ground for tents</li><li>a water supply</li><li>a place to cook: a (historical) stove or kitchen, or a space for a fire</li></ul>$t$]
]);

select pg_temp.uebersetze('fuer-veranstalter', 'fr', array[
  [$t$<p>Nous intervenons moyennant une participation aux frais, dont nous fixons le montant avec vous lors de votre demande.</p>$t$,
   $t$<p>Nous intervenons moyennant une participation aux frais, dont nous fixons le montant avec vous lors de votre demande.</p><h2>Notre effectif et nos besoins</h2><p>Nous adaptons le nombre de reconstituteurs à vos besoins. Nous sommes en contact avec d’autres groupes et vous mettons volontiers en relation si vous cherchez davantage de reconstituteurs ou une autre époque.</p><p>Sur place, nous avons besoin :</p><ul><li>d’un lieu pour la nuit : des locaux ou un terrain non stabilisé pour les tentes</li><li>d’un raccordement à l’eau</li><li>de quoi cuisiner : un fourneau (historique) ou une cuisine, ou un emplacement pour un feu</li></ul>$t$]
]);

select pg_temp.uebersetze('epochen/1815', 'en', array[
  [$t$until it switched sides in December 1813. At Waterloo, the Nassau regiment stands on the side of the victors.</p><p>Its commander comes from Wiesbaden: August von Kruse, born in 1779, leads the 1st Nassau Line Regiment.</p>$t$,
   $t$until it switched sides in November 1813. At Waterloo, two Nassau regiments stand on the side of the victors.</p><p>In April 1815, the men of the 1st Nassau Line Regiment gather in Wiesbaden and the surrounding villages. With them, a man from Wiesbaden takes the field: Major General August von Kruse, born in 1779. The regiment itself is commanded by Colonel von Steuben.</p>$t$],
  [$t$<p>We portray the 1st Company of the 1st Nassau Line Regiment, the grenadiers.$t$,
   $t$<p>We portray soldiers of the 1st Battalion of the 1st Nassau Line Regiment, as grenadiers or Jäger.$t$],
  [$t$<p>Nassau changed sides in December 1813 and fought$t$,
   $t$<p>Nassau changed sides in November 1813 and fought$t$],
  [$t$<h3>The change of sides in December 1813</h3><p>On 10 December 1813, August von Kruse and his regiment went over to the British, on secret orders from Wiesbaden. Wellington is said to have welcomed him afterwards with the words: ‘I hope, General, that your actions today are just as wise as those of yesterday.’ The remark held praise, but also mistrust. From then on, Nassau fought on the side of the Coalition.</p>$t$,
   $t$<h3>The change of sides in 1813</h3><p>On 16 November 1813, Nassau declared that it was joining the alliance against France. For the two Nassau regiments in Spain, this turned out very differently: the 2nd Regiment under August von Kruse went over to the British on 10 December 1813. The old 1st Regiment was disarmed by the French in Barcelona and taken prisoner. The 1st Regiment that marched out in 1815 had therefore been newly raised, and four fifths of its men were recruits.</p>$t$],
  [$t$<p>At Quatre Bras on 16 June 1815, Nassau units fought on the front line and lost many men. Two days later at Waterloo, Nassauers stood at several points on the battlefield: defending the Hougoumont farmstead, in the centre of the Allied line and in the decisive counter-attack. Wellington later counted the Nassau troops among his most reliable allies.</p>$t$,
   $t$<p>At Quatre Bras on 16 June 1815, the 2nd Regiment and the Orange-Nassau Regiment did the fighting. The 1st Regiment only arrived in the evening, too late for the action. Two days later at Waterloo, it stood in the centre of the Allied line, with the 1st Battalion in the front line. The two flank companies helped the garrison of the La Haye Sainte farmstead. The grenadier company and the 1st Jäger company attacked two guns, did not hear the order to fall back and were ridden down by cuirassiers. Against the attack of the French Imperial Guard, the Prince of Orange put himself at the head of the regiment and was wounded. The Hougoumont farmstead was held by a battalion of the 2nd Regiment. On 3 July, Kruse reported 243 dead, 477 wounded and 403 missing for the 1st Regiment.</p>$t$],
  [$t$<p>August von Kruse was born in Wiesbaden in 1779, entered the service of Nassau at an early age and became commander of the 1st Line Regiment. He led the regiment through the change of sides, at Quatre Bras and at Waterloo. His life$t$,
   $t$<p>August von Kruse was born in Wiesbaden in 1779 and entered the service of Nassau at an early age. In Spain he fought on the French side with the 2nd Regiment, and in 1813 he led it over to the British. In 1815, as a major general, he was to combine the two Nassau regiments into one brigade. This never happened: at Waterloo they fought separately, and Kruse was with the 1st Regiment. Wellington is said to have told him before the battle that he hoped Kruse would fight as bravely for him that day as he had fought against him in Spain. This was only written down 62 years later, however. His life$t$]
]);

select pg_temp.uebersetze('epochen/1815', 'fr', array[
  [$t$jusqu’à son changement de camp en décembre 1813. À Waterloo, le régiment de Nassau se trouve du côté des vainqueurs.</p><p>Son commandant est originaire de Wiesbaden : August von Kruse, né en 1779, est à la tête du 1er régiment de ligne de Nassau.</p>$t$,
   $t$jusqu’à son changement de camp en novembre 1813. À Waterloo, deux régiments de Nassau se trouvent du côté des vainqueurs.</p><p>En avril 1815, les hommes du 1er régiment de ligne de Nassau se rassemblent à Wiesbaden et dans les villages des environs. Un Wiesbadois part en campagne avec eux : le général de brigade August von Kruse, né en 1779. Le régiment lui-même est commandé par le colonel von Steuben.</p>$t$],
  [$t$<p>Nous représentons la 1re compagnie du 1er régiment de ligne de Nassau, les grenadiers.$t$,
   $t$<p>Nous représentons des soldats du Ier bataillon du 1er régiment de ligne de Nassau, grenadiers ou chasseurs.$t$],
  [$t$<p>En décembre 1813, Nassau change de camp$t$,
   $t$<p>En novembre 1813, Nassau change de camp$t$],
  [$t$<h3>Le changement de camp en décembre 1813</h3><p>Le 10 décembre 1813, August von Kruse passe avec son régiment du côté des Britanniques, sur ordre secret de Wiesbaden. Wellington l’aurait ensuite accueilli en ces termes : « J’espère, général, que vos actions d’aujourd’hui sont aussi judicieuses que celles d’hier. » La remarque contenait des éloges, mais aussi de la méfiance. Dès lors, Nassau combat aux côtés de la coalition.</p>$t$,
   $t$<h3>Le changement de camp en 1813</h3><p>Le 16 novembre 1813, Nassau annonce son adhésion à la coalition contre la France. Pour les deux régiments de Nassau présents en Espagne, les conséquences sont très différentes : le 2e régiment, commandé par August von Kruse, passe aux Britanniques le 10 décembre 1813. L’ancien 1er régiment est désarmé par les Français à Barcelone et fait prisonnier de guerre. Le 1er régiment qui part en campagne en 1815 est donc de nouvelle formation et se compose pour les quatre cinquièmes de recrues.</p>$t$],
  [$t$<p>À Quatre-Bras, le 16 juin 1815, les unités de Nassau combattent en première ligne et y perdent de nombreux hommes. Deux jours plus tard, à Waterloo, des Nassoviens se trouvent en plusieurs points du champ de bataille : à la défense de la ferme d’Hougoumont, au centre de la ligne alliée et lors de la contre-attaque décisive. Wellington comptera plus tard les troupes de Nassau parmi ses alliés les plus fiables.</p>$t$,
   $t$<p>À Quatre-Bras, le 16 juin 1815, ce sont le 2e régiment et le régiment d’Orange-Nassau qui combattent. Le 1er régiment n’arrive que le soir, trop tard pour le combat. Deux jours plus tard, à Waterloo, il se trouve au centre de la ligne alliée, le Ier bataillon en première ligne. Les deux compagnies de flanqueurs viennent en aide aux défenseurs de la ferme de la Haye-Sainte. La compagnie de grenadiers et la 1re compagnie de chasseurs attaquent deux canons, n’entendent pas l’ordre de retraite et sont sabrées par les cuirassiers. Face à l’attaque de la Garde impériale, le prince d’Orange prend la tête du régiment et est blessé. La ferme d’Hougoumont est tenue par un bataillon du 2e régiment. Le 3 juillet, Kruse annonce pour le 1er régiment 243 morts, 477 blessés et 403 disparus.</p>$t$],
  [$t$<p>Né à Wiesbaden en 1779, August von Kruse entre très tôt au service de Nassau et devient commandant du 1er régiment de ligne. Il conduit le régiment lors du changement de camp, à Quatre-Bras et à Waterloo. Son parcours$t$,
   $t$<p>Né à Wiesbaden en 1779, August von Kruse entre très tôt au service de Nassau. En Espagne, il combat avec le 2e régiment aux côtés des Français, puis le conduit chez les Britanniques en 1813. En 1815, général de brigade, il doit réunir les deux régiments de Nassau en une brigade. Cela ne se fera pas : à Waterloo, ils combattent séparément, et Kruse est avec le 1er régiment. Wellington lui aurait dit avant la bataille qu’il espérait le voir se battre ce jour-là pour lui aussi vaillamment qu’il s’était battu contre lui en Espagne. Ce récit n’a toutefois été publié que 62 ans plus tard. Son parcours$t$]
]);
