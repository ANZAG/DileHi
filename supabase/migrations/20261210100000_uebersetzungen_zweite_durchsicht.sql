-- Englische und französische Fassung der Stellen, die 20261210090000 neu
-- gefasst hat. Übersetzt sind nur diese Stellen; alle übrigen bleiben in der
-- bereits geprüften Fassung. Französisch duzt Interessierte und Mitglieder und
-- siezt Veranstalter (wie 20261207110000).

-- Ersetzt ganze Feldwerte im gespeicherten Inhalt einer Übersetzung.
-- Verglichen wird mit der JSON-Schreibweise, damit Anführungszeichen passen.
-- Als aktuell und geprüft gilt die Übersetzung nur, wenn jede Stelle gefunden
-- wurde; eine von Hand inzwischen geänderte Stelle bleibt stehen, wird als
-- Warnung gemeldet, und die Übersetzung bleibt als veraltet markiert.
-- „or replace“, weil im Testaufbau alle Migrationen in einer Sitzung laufen
-- und es die Funktion dort schon gibt.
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

select pg_temp.uebersetze('startseite', 'en', array[
  [$t$<p>Diu lebendec Histôrje – Middle High German for ‘living history’ – is a charitable association based in Wiesbaden.$t$,
   $t$<p>Diu lebendec Histôrje (Middle High German for ‘living history’) is a charitable association based in Wiesbaden.$t$]
]);

select pg_temp.uebersetze('startseite', 'fr', array[
  [$t$<p>« Diu lebendec Histôrje » – expression en moyen haut-allemand signifiant « l'histoire vivante » – est une association à but non lucratif basée à Wiesbaden.$t$,
   $t$<p>« Diu lebendec Histôrje » (en moyen haut-allemand, « l'histoire vivante ») est une association à but non lucratif basée à Wiesbaden.$t$]
]);

select pg_temp.uebersetze('fuer-veranstalter', 'en', array[
  [$t$<h2>What we offer</h2><p>Our appearances focus on display work and the sharing of knowledge. We show replicas of everyday objects, clothing, equipment and crafts, and explain what these things were used for. Visitors can ask questions and look at items up close.</p><p>Much of our equipment and clothing is crafted by the group itself – based on museum finds, contemporary illustrations and the latest research.</p><p>We appear in return for an expense allowance, the amount of which we are happy to discuss upon request.</p>$t$,
   $t$<h2>What we offer</h2><p>At our appearances we show replicas of everyday objects, clothing, equipment and crafts, and explain what these things were used for. Visitors can ask questions and look at items up close.</p><p>We make much of this ourselves, guided by museum finds, contemporary illustrations and current research.</p><p>We appear in return for an expense allowance. We agree the amount with you when you get in touch.</p>$t$],
  [$t$<p>We currently cover three periods of regional history:</p>$t$,
   $t$<p>We portray three periods of regional history:</p>$t$],
  [$t$The County of Nassau in the Wiesbaden area – from the lower nobility to the crafts$t$,
   $t$The County of Nassau in the Wiesbaden area: lower nobility and craftsmen$t$],
  [$t$<p>As a Wiesbaden-based association, our geographical focus is on the Wiesbaden area and the historic Nassauer Land – the region that today roughly encompasses the Rheingau-Taunus district, the Lahn-Dill district and neighbouring regions. However, our members are spread across Germany, and we are generally available for events beyond our immediate region as well.</p><p>That is why all three portrayals are set in this region.</p>$t$,
   $t$<p>Our focus is the Wiesbaden area and the historic Nassauer Land, roughly today’s Rheingau-Taunus and Lahn-Dill districts and the neighbouring areas. All three portrayals are set in this region.</p><p>Our members live all over Germany, so we also come to events in other parts of the country.</p>$t$],
  [$t$<p>Our services are primarily aimed at event organisers who focus on historical content and education.</p><p>Formats that focus primarily on entertainment or fantasy are therefore generally less suited to our work.</p>$t$,
   $t$<p>We are the best fit for events that are about history and how to convey it. For formats that are mainly meant to entertain or that feature fantasy, we are usually not the right choice.</p>$t$],
  [$t$<p>Would you like to enquire about booking us for an event? We’d be delighted to hear from you.</p><p>The more information you can provide us with regarding the date, venue and nature of the event, the better we can assess whether and how we’d be a good fit.</p>$t$,
   $t$<p>Tell us when and where the event takes place and what you have in mind. Then we can quickly judge whether and how we would fit in.</p>$t$],
  [$t$The historical periods and crafts we can showcase – organised by time period. Please do get in touch if you are looking for something in particular.$t$,
   $t$These are the periods and crafts we can show. If you are looking for something in particular, just ask.$t$]
]);

select pg_temp.uebersetze('fuer-veranstalter', 'fr', array[
  [$t$<h2>Ce que nous proposons</h2><p>Nos interventions sont axées sur la présentation d’objets et la transmission des connaissances. Nous présentons des reproductions d’objets du quotidien, de vêtements, d’équipements et d’artisanat, et expliquons à quoi ils servaient. Les visiteurs peuvent poser des questions et observer les pièces de près.</p><p>Une grande partie de notre équipement et de nos vêtements est fabriquée par nos soins au sein du groupe, en s’inspirant des découvertes muséales, des illustrations d’époque et de l’état actuel de la recherche.</p><p>Nous intervenons moyennant une participation aux frais, dont nous serons ravis de convenir avec vous lors de votre demande.</p>$t$,
   $t$<h2>Ce que nous proposons</h2><p>Lors de nos interventions, nous présentons des reproductions d’objets du quotidien, de vêtements, d’équipements et d’artisanat, et expliquons à quoi ils servaient. Les visiteurs peuvent poser des questions et observer les pièces de près.</p><p>Nous fabriquons nous-mêmes une grande partie de ces objets, en nous fondant sur des pièces de musée, des illustrations d’époque et l’état de la recherche.</p><p>Nous intervenons moyennant une participation aux frais, dont nous fixons le montant avec vous lors de votre demande.</p>$t$],
  [$t$<p>Actuellement, nous couvrons trois périodes de l'histoire régionale :</p>$t$,
   $t$<p>Nous représentons trois périodes de l'histoire régionale :</p>$t$],
  [$t$Le comté de Nassau dans la région de Wiesbaden – de la petite noblesse à l'artisanat$t$,
   $t$Le comté de Nassau dans la région de Wiesbaden : petite noblesse et artisans$t$],
  [$t$<p>En tant qu’association de Wiesbaden, notre champ d’action géographique se concentre sur la région de Wiesbaden et le Nassauer Land historique – le territoire qui englobe aujourd’hui, en gros, les arrondissements du Rheingau-Taunus et du Lahn-Dill, ainsi que les régions limitrophes. Nos membres sont toutefois répartis dans toute l'Allemagne, et nous sommes en principe également disponibles pour des événements au-delà de notre région.</p><p>C’est pourquoi nos trois reconstitutions se situent dans cette région.</p>$t$,
   $t$<p>Notre zone d’action principale est la région de Wiesbaden et le Nassauer Land historique, soit en gros les arrondissements actuels du Rheingau-Taunus et du Lahn-Dill et les régions voisines. Nos trois reconstitutions se situent dans cette région.</p><p>Nos membres habitent un peu partout en Allemagne ; nous venons donc aussi à des événements dans d’autres régions.</p>$t$],
  [$t$<p>Notre offre s'adresse avant tout aux organisateurs qui mettent l'accent sur le contenu historique et la médiation culturelle.</p><p>Les formats axés principalement sur le divertissement ou la fantasy correspondent donc généralement moins à notre travail.</p>$t$,
   $t$<p>Nous convenons le mieux aux événements centrés sur l’histoire et sa transmission. Pour les formats surtout destinés à divertir ou consacrés à la fantasy, nous ne sommes généralement pas les bons interlocuteurs.</p>$t$],
  [$t$<p>Vous souhaitez nous contacter au sujet d'un événement ? Nous en sommes ravis.</p><p>Plus vous nous fournirez d'informations sur la date, le lieu et la nature de l'événement, mieux nous pourrons évaluer si notre collaboration est envisageable et sous quelle forme.</p>$t$,
   $t$<p>Indiquez-nous quand et où l’événement a lieu et ce que vous prévoyez. Nous pourrons ainsi évaluer rapidement si et comment nous pouvons y participer.</p>$t$],
  [$t$Les époques et les métiers que nous pouvons présenter – classés par période. N'hésitez pas à nous contacter si vous recherchez quelque chose en particulier.$t$,
   $t$Voici les époques et les métiers que nous pouvons présenter. Si vous recherchez quelque chose en particulier, demandez-nous.$t$]
]);

select pg_temp.uebersetze('verein', 'en', array[
  [$t$<p>Diu lebendec Histôrje – Middle High German for ‘living history’ – is a registered non-profit association based in Wiesbaden.</p>$t$,
   $t$<p>Diu lebendec Histôrje (Middle High German for ‘living history’) is a registered non-profit association based in Wiesbaden.</p>$t$],
  [$t$<h2>Our mission</h2><p>For us, bringing history to life does not mean simplifying or romanticising it.</p><p>Our portrayals are based as closely as possible on historical sources, archaeological finds and the latest research. We are particularly interested in what is known as the historical ‘standard case’ – that is, what was typical for most people of a particular era, rather than just spectacular individual finds.</p><p>Many of the garments, equipment and everyday objects we use are crafted by the group itself – from leather and woodwork to hand-sewn clothing. These are based on reconstructions derived from museum artefacts, contemporary illustrations and written sources.</p><p>We are interested above all in everyday life: how people lived, worked and dressed.</p>$t$,
   $t$<h2>Our mission</h2><p>Our portrayals follow written sources, archaeological finds and current research as closely as possible. We are interested in the historical ‘standard case’: what was typical for most people of a period, meaning how they lived, worked and dressed. Spectacular individual finds matter less for this.</p><p>We make many of our garments, pieces of equipment and everyday objects ourselves, from leather and woodwork to hand-sewn clothing. Our models are museum finds, contemporary illustrations and written sources.</p>$t$],
  [$t$<p><strong>Living History</strong> is an attempt to reconstruct and portray historical ways of life as authentically as possible.</p><p>In doing so, we clearly distinguish ourselves from fantasy, LARP (Live Action Role-Playing) or pure entertainment at traditional medieval fairs. We also reject any form of politically motivated glorification of the military. We have no magic and no staged battles. Where we portray individuals, they are typical people of their time, not heroes.</p><p>We want to show how people lived and worked in the past, as accurately as the sources allow.</p>$t$,
   $t$<p>Living History means reconstructing and showing how people lived and worked in the past, as accurately as the sources allow.</p><p>It has little to do with fantasy, LARP (Live Action Role-Playing) or the entertainment at traditional medieval fairs. We have no magic and no staged battles. Where we portray individuals, they are typical people of their time, not heroes. We reject politically motivated glorification of the military.</p>$t$],
  [$t$<h2>How we work</h2><p>For us, research and practical implementation go hand in hand.</p><p>Many of our projects begin with the question of what certain things actually looked like or how they worked in historical times. We then put the results of this research into practice – often during our joint craft and research sessions.</p><p>A large proportion of the clothing and equipment we use in our portrayals is thus created step by step within the group.</p>$t$,
   $t$<h2>How we work</h2><p>A project usually starts with a question: what did an object look like back then, and how did it work? We look for the answer in sources and finds. Then we make a replica, often at our joint craft and research sessions.</p>$t$],
  [$t$<p>We primarily present our portrayals at events organised by museums and historical institutions. There, we aim to make history as tangible as possible for visitors.</p><p>We do this through discussions, displays and various demonstrations, such as:</p>$t$,
   $t$<p>We mainly appear at events organised by museums and historical institutions. There we talk to visitors, display equipment and give demonstrations, for example:</p>$t$],
  [$t$<li>‘Arming a Knight’ – putting on a knight’s armour</li>$t$,
   $t$<li>‘Arming a Knight’: putting on a knight’s armour</li>$t$],
  [$t$</ul><p>In doing so, we see ourselves as intermediaries between historical research and the general public.</p>$t$,
   $t$</ul>$t$],
  [$t$<p>Our work is closely linked to the region. All three portrayals are set in the Wiesbaden area and historic Nassau.</p>$t$,
   $t$<p>All three portrayals are set in the Wiesbaden area and historic Nassau.</p>$t$],
  [$t$<p>The easiest first step is a no-obligation chat. Simply get in touch via the contact form – we’ll get back to you, invite you to one of our meetings, and you can see for yourself before making a decision.</p>$t$,
   $t$<p>The easiest way to start is a no-obligation chat. Write to us via the contact form. We’ll get back to you and invite you to one of our meetings, where you can see for yourself before you decide.</p>$t$]
]);

select pg_temp.uebersetze('verein', 'fr', array[
  [$t$<p>« Diu lebendec Histôrje » – expression en moyen haut-allemand signifiant « l'histoire vivante » – est une association à but non lucratif enregistrée, basée à Wiesbaden.</p>$t$,
   $t$<p>« Diu lebendec Histôrje » (en moyen haut-allemand, « l'histoire vivante ») est une association à but non lucratif enregistrée, basée à Wiesbaden.</p>$t$],
  [$t$<h2>Notre ambition</h2><p>Pour nous, faire revivre l'histoire ne signifie pas la simplifier ni la romancer.</p><p>Nos reconstitutions s'appuient autant que possible sur des sources historiques, des découvertes archéologiques et l'état actuel de la recherche. Nous nous intéressons tout particulièrement à ce qu’on appelle le « cas type » historique, c’est-à-dire à ce qui était caractéristique de la plupart des gens d’une époque donnée, et non pas uniquement aux découvertes isolées spectaculaires.</p><p>Bon nombre des vêtements, équipements et objets du quotidien que nous utilisons sont fabriqués par nos soins au sein du groupe – du travail du cuir et du bois aux vêtements cousus à la main. Ces créations s’appuient sur des reconstitutions issues de pièces de musée, d’illustrations contemporaines et de sources écrites.</p><p>Ce qui nous intéresse avant tout, c’est la vie quotidienne : comment les gens habitaient, travaillaient et s’habillaient.</p>$t$,
   $t$<h2>Notre ambition</h2><p>Nos reconstitutions suivent d’aussi près que possible les sources écrites, les découvertes archéologiques et l’état de la recherche. Ce qui nous intéresse, c’est le « cas type » historique : ce qui était typique pour la plupart des gens d’une époque, c’est-à-dire comment ils habitaient, travaillaient et s’habillaient. Les découvertes isolées spectaculaires comptent moins pour nous.</p><p>Nous fabriquons nous-mêmes bon nombre de nos vêtements, équipements et objets du quotidien, du travail du cuir et du bois aux vêtements cousus à la main. Nos modèles sont des pièces de musée, des illustrations d’époque et des sources écrites.</p>$t$],
  [$t$<p><strong>La « Living History » (histoire vivante)</strong> consiste à tenter de reconstituer et de présenter les modes de vie historiques de la manière la plus authentique possible.</p><p>Ce faisant, nous nous démarquons clairement de la fantasy, du GN (jeu de rôle en direct) ou du simple divertissement proposé dans les marchés médiévaux classiques. De même, nous rejetons toute forme de glorification militaire à motivation politique. Chez nous, ni magie ni batailles reconstituées. Lorsque nous incarnons des personnes, ce sont des gens typiques de leur époque, pas des héros.</p><p>Nous voulons montrer comment les gens vivaient et travaillaient autrefois, aussi fidèlement que les sources le permettent.</p>$t$,
   $t$<p>La « Living History » (histoire vivante), c’est reconstituer et montrer comment les gens vivaient et travaillaient autrefois, aussi fidèlement que les sources le permettent.</p><p>Elle a peu à voir avec la fantasy, le GN (jeu de rôle en direct) ou le divertissement des marchés médiévaux classiques. Chez nous, ni magie ni batailles reconstituées. Lorsque nous incarnons des personnes, ce sont des gens typiques de leur époque, pas des héros. Nous rejetons toute glorification militaire à motivation politique.</p>$t$],
  [$t$<h2>Notre méthode de travail</h2><p>Pour nous, la recherche et la mise en pratique sont indissociables.</p><p>Bon nombre de nos projets commencent par la question suivante : à quoi ressemblaient réellement certaines choses ou comment fonctionnaient-elles d’un point de vue historique ? Nous mettons ensuite en pratique les résultats de ces recherches, souvent lors de nos réunions communes consacrées au bricolage et à la recherche.</p><p>Une grande partie des vêtements et de l'équipement que nous utilisons dans nos reconstitutions est ainsi créée étape par étape au sein du groupe.</p>$t$,
   $t$<h2>Notre méthode de travail</h2><p>Un projet commence le plus souvent par une question : à quoi ressemblait un objet à l’époque, et comment fonctionnait-il ? Nous cherchons la réponse dans les sources et les découvertes, puis nous le reproduisons, souvent lors de nos réunions communes consacrées au bricolage et à la recherche.</p>$t$],
  [$t$<p>Nous présentons nos reconstitutions principalement lors d'événements organisés par des musées et des institutions historiques. Nous y essayons de permettre aux visiteurs de découvrir l'histoire de la manière la plus concrète possible.</p><p>Cela passe par des discussions, des expositions et diverses démonstrations, par exemple :</p>$t$,
   $t$<p>Nous intervenons surtout lors d’événements organisés par des musées et des institutions historiques. Nous y parlons avec les visiteurs, présentons de l’équipement et faisons des démonstrations, par exemple :</p>$t$],
  [$t$<li>« Arming a Knight » – l’habillage d’un chevalier</li>$t$,
   $t$<li>« Arming a Knight » : l’habillage d’un chevalier</li>$t$],
  [$t$</ul><p>Nous nous considérons comme des intermédiaires entre la recherche historique et le grand public.</p>$t$,
   $t$</ul>$t$],
  [$t$<p>Notre travail est étroitement lié à la région. Nos trois reconstitutions se situent dans la région de Wiesbaden et dans le Nassau historique.</p>$t$,
   $t$<p>Nos trois reconstitutions se situent dans la région de Wiesbaden et dans le Nassau historique.</p>$t$],
  [$t$<p>La première étape, la plus simple, consiste à avoir un entretien sans engagement. Écrivez-nous simplement via le formulaire de contact – nous te répondrons, t’inviterons à l’une de nos réunions et tu pourras te faire ta propre idée avant de prendre une décision.</p>$t$,
   $t$<p>Le plus simple, c’est de commencer par un échange sans engagement. Écris-nous via le formulaire de contact. Nous te répondrons et t’inviterons à l’une de nos réunions, où tu pourras te faire une idée avant de te décider.</p>$t$]
]);

select pg_temp.uebersetze('epochen/1815', 'en', array[
  [$t$Napoleonic era – Nassau at Waterloo$t$,
   $t$Napoleonic era: Nassau at Waterloo$t$],
  [$t$<p>This portrayal is still being developed. If you would like to take part or contribute your own research, write to us.</p>$t$,
   $t$<p>We are only just starting to build up this portrayal. If you would like to take part or contribute your own research, write to us.</p>$t$],
  [$t$A note on completeness$t$,
   $t$Still in progress$t$],
  [$t$<p>Wiesbaden, 1815. The city is the capital of the Duchy of Nassau – one of the many small German states being reorganised following the end of the Napoleonic era. Nassau had survived the previous years as a member of the Confederation of the Rhine, having fought on Napoleon’s side, and had switched sides at just the right moment in December 1813. Now its regiment stands on the battlefield of Waterloo – on the side of the victors.</p><p>One of the men commanding this regiment was born in Wiesbaden: August von Kruse, born in 1779, commanding officer of the 1st Nassau Line Regiment.</p>$t$,
   $t$<p>In 1815, Wiesbaden is the capital of the Duchy of Nassau, one of the many small German states being reorganised after the end of the Napoleonic era. Nassau had been a member of the Confederation of the Rhine and had fought on Napoleon’s side until it switched sides in December 1813. At Waterloo, the Nassau regiment stands on the side of the victors.</p><p>Its commander comes from Wiesbaden: August von Kruse, born in 1779, leads the 1st Nassau Line Regiment.</p>$t$],
  [$t$<p>We portray the 1st Company of the 1st Nassau Line Regiment – the grenadiers, recognisable by their uniforms in Nassau green with yellow shoulder straps. The period is the year 1815, with the focus on the weeks surrounding the Waterloo campaign: Quatre Bras on 16 June, Waterloo on 18 June.</p><p>Clothing, equipment and armament are based on the latest research into the Nassau Army during the Wars of Liberation. We base our work on primary sources – with particular reference to the Nassau regimental histories and the holdings of the Hessian Main State Archive in Wiesbaden.</p>$t$,
   $t$<p>We portray the 1st Company of the 1st Nassau Line Regiment, the grenadiers. You can recognise them by their uniform in Nassau green with yellow shoulder straps. We show the year 1815, above all the weeks around Quatre Bras (16 June) and Waterloo (18 June).</p><p>Clothing, equipment and armament follow current research on the Nassau army in the Wars of Liberation. Important sources are the Nassau regimental histories and the holdings of the Hessian Main State Archive in Wiesbaden.</p>$t$],
  [$t$<h3>The change of sides – December 1813</h3><p>Nassau was a member of the Confederation of the Rhine and had fought on Napoleon’s side. On 10 December 1813, August von Kruse and his regiment switched sides to join the British line – acting on secret orders from Wiesbaden, precisely planned and executed at just the right moment. Wellington is said to have welcomed Kruse afterwards with the words: ‘I hope, General, that your actions today are just as wise as those of yesterday’ – an allusion to the change of sides that conveyed both praise and mistrust. From then on, Nassau stood on the side of the Coalition.</p>$t$,
   $t$<h3>The change of sides in December 1813</h3><p>On 10 December 1813, August von Kruse and his regiment went over to the British, on secret orders from Wiesbaden. Wellington is said to have welcomed him afterwards with the words: ‘I hope, General, that your actions today are just as wise as those of yesterday.’ The remark held praise, but also mistrust. From then on, Nassau fought on the side of the Coalition.</p>$t$],
  [$t$<h3>Quatre Bras and Waterloo – June 1815</h3><p>At the Battle of Quatre Bras on 16 June 1815, Nassau units fought on the front line – and suffered heavy casualties in the process. Two days later, at Waterloo, the Nassauers were spread across the entire battlefield: defending the Hougoumont farmstead, in the centre of the Allied line, and at the decisive moment of the counter-attack. Wellington later named the Nassau troops among the most reliable of his allies.</p>$t$,
   $t$<h3>Quatre Bras and Waterloo, June 1815</h3><p>At Quatre Bras on 16 June 1815, Nassau units fought on the front line and lost many men. Two days later at Waterloo, Nassauers stood at several points on the battlefield: defending the Hougoumont farmstead, in the centre of the Allied line and in the decisive counter-attack. Wellington later counted the Nassau troops among his most reliable allies.</p>$t$],
  [$t$<h3>August von Kruse – Wiesbaden’s man at Waterloo</h3><p>August von Kruse was born in Wiesbaden in 1779; he entered the service of Nassau at an early age and rose to become commanding officer of the 1st Line Regiment. He led the regiment through the change of sides, through Quatre Bras and through Waterloo. His biography is exemplary of the situation of small German states during this era: loyal fulfilment of duty towards changing masters, navigated with military skill and political acumen.</p>$t$,
   $t$<h3>August von Kruse, a Wiesbaden man at Waterloo</h3><p>August von Kruse was born in Wiesbaden in 1779, entered the service of Nassau at an early age and became commander of the 1st Line Regiment. He led the regiment through the change of sides, at Quatre Bras and at Waterloo. His life shows the situation of the small German states of the time: their officers served changing masters and needed military as well as political skill to do so.</p>$t$]
]);

select pg_temp.uebersetze('epochen/1815', 'fr', array[
  [$t$Époque napoléonienne – Nassau à Waterloo$t$,
   $t$Époque napoléonienne : Nassau à Waterloo$t$],
  [$t$<p>Cette reconstitution est encore en cours d'élaboration. Si tu veux participer ou apporter tes propres recherches, écris-nous.</p>$t$,
   $t$<p>Nous commençons tout juste à mettre en place cette reconstitution. Si tu veux participer ou apporter tes propres recherches, écris-nous.</p>$t$],
  [$t$Un mot pour être complet$t$,
   $t$Encore en construction$t$],
  [$t$<p>Wiesbaden, 1815. La ville est la capitale du duché de Nassau – l’un des nombreux petits États allemands qui font l’objet d’une réorganisation après la fin de l’ère napoléonienne. Nassau a survécu ces dernières années en tant que membre de la Confédération du Rhin, a combattu aux côtés de Napoléon, puis a changé de camp au bon moment, en décembre 1813. Son régiment se trouve désormais sur le champ de bataille de Waterloo – aux côtés des vainqueurs.</p><p>L’un des hommes à la tête de ce régiment est né à Wiesbaden : August von Kruse, né en 1779, commandant du 1er régiment de ligne de Nassau.</p>$t$,
   $t$<p>En 1815, Wiesbaden est la capitale du duché de Nassau, l’un des nombreux petits États allemands réorganisés après la fin de l’ère napoléonienne. Nassau avait été membre de la Confédération du Rhin et avait combattu aux côtés de Napoléon, jusqu’à son changement de camp en décembre 1813. À Waterloo, le régiment de Nassau se trouve du côté des vainqueurs.</p><p>Son commandant est originaire de Wiesbaden : August von Kruse, né en 1779, est à la tête du 1er régiment de ligne de Nassau.</p>$t$],
  [$t$<p>Nous représentons la 1re compagnie du 1er régiment de ligne de Nassau – les grenadiers, reconnaissables à leur uniforme vert de Nassau à buffleteries jaunes. La période représentée est l'année 1815, l'accent étant mis sur les semaines entourant la campagne de Waterloo : Quatre Bras le 16 juin, Waterloo le 18 juin.</p><p>Les tenues, l’équipement et l’armement sont conformes à l’état actuel des recherches sur l’armée de Nassau pendant les guerres de libération. Nous travaillons en nous appuyant sur des sources, en accordant une attention particulière aux histoires des régiments de Nassau et aux fonds des Archives d’État de Hesse à Wiesbaden.</p>$t$,
   $t$<p>Nous représentons la 1re compagnie du 1er régiment de ligne de Nassau, les grenadiers. On les reconnaît à leur uniforme vert de Nassau à buffleteries jaunes. Nous montrons l’année 1815, surtout les semaines autour de Quatre-Bras (16 juin) et de Waterloo (18 juin).</p><p>Les tenues, l’équipement et l’armement suivent l’état de la recherche sur l’armée de Nassau pendant les guerres de libération. Les histoires des régiments de Nassau et les fonds des Archives d’État de Hesse à Wiesbaden sont des sources importantes.</p>$t$],
  [$t$<h3>Le changement de camp – décembre 1813</h3><p>Nassau était membre de la Confédération du Rhin et avait combattu aux côtés de Napoléon. Le 10 décembre 1813, August von Kruse et son régiment changent de camp pour rejoindre les rangs britanniques – sur des ordres secrets venus de Wiesbaden, planifiés avec précision et exécutés au moment opportun. Wellington aurait ensuite accueilli Kruse en ces termes : « J’espère, général, que vos actions d’aujourd’hui sont aussi judicieuses que celles d’hier » – une allusion au changement de camp qui traduisait à la fois des éloges et de la méfiance. Nassau se range désormais du côté de la coalition.</p>$t$,
   $t$<h3>Le changement de camp en décembre 1813</h3><p>Le 10 décembre 1813, August von Kruse passe avec son régiment du côté des Britanniques, sur ordre secret de Wiesbaden. Wellington l’aurait ensuite accueilli en ces termes : « J’espère, général, que vos actions d’aujourd’hui sont aussi judicieuses que celles d’hier. » La remarque contenait des éloges, mais aussi de la méfiance. Dès lors, Nassau combat aux côtés de la coalition.</p>$t$],
  [$t$<h3>Quatre-Bras et Waterloo – juin 1815</h3><p>Lors de la bataille de Quatre-Bras, le 16 juin 1815, les unités de Nassau combattent en première ligne – et y perdent une partie considérable de leurs effectifs. Deux jours plus tard, à Waterloo, les Nassoviens sont répartis sur l’ensemble du champ de bataille : dans la défense de la ferme d’Hougoumont, au centre de la ligne alliée, et au moment décisif de la contre-attaque. Wellington classera plus tard les troupes de Nassau parmi les plus fiables de ses alliés.</p>$t$,
   $t$<h3>Quatre-Bras et Waterloo, juin 1815</h3><p>À Quatre-Bras, le 16 juin 1815, les unités de Nassau combattent en première ligne et y perdent de nombreux hommes. Deux jours plus tard, à Waterloo, des Nassoviens se trouvent en plusieurs points du champ de bataille : à la défense de la ferme d’Hougoumont, au centre de la ligne alliée et lors de la contre-attaque décisive. Wellington comptera plus tard les troupes de Nassau parmi ses alliés les plus fiables.</p>$t$],
  [$t$<h3>August von Kruse – L’homme de Wiesbaden à Waterloo</h3><p>Né à Wiesbaden en 1779, August von Kruse s’engage très tôt au service de Nassau et gravit les échelons jusqu’au grade d’officier commandant du 1er régiment de ligne. Il dirige le régiment lors du changement de camp, à Quatre-Bras et à Waterloo. Sa biographie est emblématique de la situation des petits États allemands à cette époque : un accomplissement loyal de son devoir envers des maîtres changeants, mené avec habileté militaire et sens politique.</p>$t$,
   $t$<h3>August von Kruse, un Wiesbadois à Waterloo</h3><p>Né à Wiesbaden en 1779, August von Kruse entre très tôt au service de Nassau et devient commandant du 1er régiment de ligne. Il conduit le régiment lors du changement de camp, à Quatre-Bras et à Waterloo. Son parcours montre la situation des petits États allemands de cette époque : leurs officiers servaient des maîtres changeants et avaient besoin pour cela d’habileté militaire autant que politique.</p>$t$]
]);

select pg_temp.uebersetze('epochen/mittelalter', 'en', array[
  [$t$<p>We depict life in this setting: not the princes and their courts, but the lower nobility and the common people – the people who sustain everyday life in this region.</p>$t$,
   $t$$t$],
  [$t$<p>Our portrayal covers the period between 1290 and 1310 – a time when the Nassau region was politically turbulent yet, at the same time, relatively well-developed. It was an era in which the region was ruled by the Counts of Nassau, towns flourished, and people’s daily lives were shaped by agriculture, craftsmanship and faith. We show the lower nobility and the common people who lived and worked at a castle.</p><p>Clothing, armaments, everyday objects and crafts are based on the latest research. We base our work on primary sources – drawing on archaeological finds, written sources and visual sources from the Nassau-Rhenish region.</p>$t$,
   $t$<p>Our portrayal is set between 1290 and 1310. Politically, the Nassau region is unsettled in these years, yet for its time it is fairly well developed. We show the lower nobility and the common people who lived and worked at a castle, not the counts’ court.</p><p>Clothing, armaments, everyday objects and crafts follow current research. We draw on archaeological finds and on written and pictorial sources from the Nassau-Rhenish region.</p>$t$],
  [$t$<h3>Adolf of Nassau – the King from Wiesbaden, 1292–1298</h3><p>In 1292, the electors elected Adolf of Nassau as King of Germany – a minor count from the region who was regarded as a compromise candidate and was elected precisely for that reason. The centre of his rule lay in Wiesbaden and at Sonnenberg Castle. Six years later, on 2 July 1298, he was deposed – the first German king ever to be deposed without a papal excommunication – and fell on the very same day at the Battle of Göllheim against his successor, Albrecht I of Habsburg.$t$,
   $t$<h3>Adolf of Nassau, King 1292–1298</h3><p>In 1292, the electors chose Adolf of Nassau as King of Germany. He was a count of middling rank from the region and was elected as a compromise for precisely that reason. The centre of his rule lay in Wiesbaden and at Sonnenberg Castle. In June 1298 he was deposed, the first German king to be deposed without a papal excommunication. On 2 July 1298 he fell at the Battle of Göllheim against his successor, Albrecht I of Habsburg.$t$],
  [$t$<h3>The division of the county in 1303 – and what followed</h3><p>In 1303, the County of Nassau was divided: the Walram line secured Wiesbaden, Idstein and Sonnenberg – the core of what would later live on as Nassau-Weilburg and Nassau-Idstein.$t$,
   $t$<h3>The division of the county in 1303</h3><p>In 1303, the County of Nassau was divided. The Walram line received Wiesbaden, Idstein and Sonnenberg; Nassau-Weilburg and Nassau-Idstein later emerged from these lands.$t$]
]);

select pg_temp.uebersetze('epochen/mittelalter', 'fr', array[
  [$t$<p>Nous présentons la vie dans ce contexte : non pas celle des princes et de leur cour, mais celle de la petite noblesse et de la population ordinaire – les personnes qui font vivre le quotidien de cette région.</p>$t$,
   $t$$t$],
  [$t$<p>Nous nous situons entre 1290 et 1310, une période durant laquelle le pays de Nassau connaît des bouleversements politiques tout en étant déjà relativement densément peuplé et mis en valeur. C'est une époque où la région était gouvernée par les comtes de Nassau, où les villes prospéraient et où la vie quotidienne des gens était marquée par l'agriculture, l'artisanat et la foi. Nous montrons la petite noblesse et les gens simples qui vivaient et travaillaient dans un château fort.</p><p>Les vêtements, l'armement, les objets du quotidien et l'artisanat sont fidèles à l'état actuel des connaissances scientifiques. Nous travaillons en nous appuyant sur des sources – en tenant compte des découvertes archéologiques, des sources écrites et des sources iconographiques de la région de Nassau et du Rhin.</p>$t$,
   $t$<p>Notre reconstitution se situe entre 1290 et 1310. Politiquement, le pays de Nassau est agité durant ces années, mais il est assez bien mis en valeur pour l’époque. Nous montrons la petite noblesse et les gens simples qui vivaient et travaillaient dans un château fort, pas la cour des comtes.</p><p>Les vêtements, l'armement, les objets du quotidien et l'artisanat suivent l'état de la recherche. Nous nous appuyons sur les découvertes archéologiques ainsi que sur les sources écrites et iconographiques de la région de Nassau et du Rhin.</p>$t$],
  [$t$<h3>Adolphe de Nassau – le roi de Wiesbaden, 1292–1298</h3><p>En 1292, les princes électeurs élisent Adolphe de Nassau roi d’Allemagne – un comte de rang intermédiaire originaire de la région, considéré comme un candidat de compromis et élu précisément pour cette raison. Le centre de son pouvoir se trouve à Wiesbaden et au château de Sonnenberg. Six ans plus tard, le 2 juillet 1298, il est destitué – il est le tout premier roi d’Allemagne à l’avoir été sans excommunication papale – et trouve la mort le jour même lors de la bataille de Göllheim contre son successeur, Albert Ier de Habsbourg.$t$,
   $t$<h3>Adolphe de Nassau, roi de 1292 à 1298</h3><p>En 1292, les princes électeurs élisent Adolphe de Nassau roi d’Allemagne. Comte de rang moyen originaire de la région, il est élu comme candidat de compromis précisément pour cette raison. Le centre de son pouvoir se trouve à Wiesbaden et au château de Sonnenberg. En juin 1298, il est destitué, premier roi d’Allemagne à l’être sans excommunication papale. Le 2 juillet 1298, il trouve la mort à la bataille de Göllheim contre son successeur, Albert Ier de Habsbourg.$t$],
  [$t$<h3>Le partage du comté en 1303 – et ce qui s’ensuit</h3><p>En 1303, le comté de Nassau est divisé : la lignée de Walram s’assure Wiesbaden, Idstein et Sonnenberg – le cœur de ce qui perdurera plus tard sous les noms de Nassau-Weilburg et Nassau-Idstein.$t$,
   $t$<h3>Le partage du comté en 1303</h3><p>En 1303, le comté de Nassau est partagé. La lignée de Walram reçoit Wiesbaden, Idstein et Sonnenberg ; de ces terres naîtront plus tard Nassau-Weilburg et Nassau-Idstein.$t$]
]);

select pg_temp.uebersetze('epochen/wk1', 'en', array[
  [$t$The First World War – Pioneers from Nassau$t$,
   $t$The First World War: Pioneers from Nassau$t$],
  [$t$<p>Wiesbaden, autumn 1914. The spa town on the Rhine is a garrison town and home to the XVIII Army Corps. Men from the villages and towns of the province of Hesse-Nassau – from Hofheim am Taunus, from Massenheim, from the Rheingau – are called up, examined and issued with uniforms. Many of them end up in the 1. Nassauisches Pionier-Bataillon Nr. 21 (1st Nassau Pioneer Battalion No. 21), whose replacement battalion is stationed in nearby Mainz.</p><p>To bring the everyday life of a pioneer into sharper focus, we tell our portrayal through two exemplary figures: Johann Treisbach from Massenheim and Carl Henneke from Hofheim. Both are fictional, but they represent the thousands of ordinary pioneers from this region.</p>$t$,
   $t$<p>In autumn 1914, the spa town of Wiesbaden is a garrison town in the district of the XVIII Army Corps. In the villages and towns of the province of Hesse-Nassau, such as Hofheim am Taunus, Massenheim and the Rheingau, men are called up, examined and issued with uniforms. Many join the 1. Nassauisches Pionier-Bataillon Nr. 21 (1st Nassau Pioneer Battalion No. 21), whose replacement battalion is based in nearby Mainz.</p><p>Our portrayal follows two invented pioneers: Johann Treisbach from Massenheim and Carl Henneke from Hofheim. They stand for the many thousands of ordinary pioneers from this region.</p>$t$],
  [$t$<p>Our portrayal covers the period from November 1916 to March 1917.$t$,
   $t$<p>The portrayal is set between November 1916 and March 1917.$t$],
  [$t$the 25th Infantry Division – a Grand Ducal Hessian division. The men of one company did not fight and work side by side with those of another, but were spread across the entire corps.</p>$t$,
   $t$the 25th (Grand Ducal Hessian) Infantry Division. The companies therefore worked and fought separately from one another, spread across the whole corps.</p>$t$],
  [$t$<p>Our portrayal shows the everyday life of these men: their equipment, their uniform, and the tools of the field pioneer. The M13 field tunic with a black collar and ponceau-red epaulettes. The M1909 pick-hatchet (Beilpicke) on the belt. The M16 gas mask in its field-grey carrying case, which had been standard issue since June 1916. The knapsack, packed according to regulations – and whose tent sheet the soldiers cynically referred to as the ‘hero’s coffin’.</p>$t$,
   $t$<p>We show the uniform, equipment and tools of the field pioneer: the M13 field tunic with a black collar and ponceau-red shoulder straps, the M1909 pick-hatchet (Beilpicke) on the belt, the M16 gas mask in its field-grey carrying case, which had been standard issue since June 1916, and the knapsack packed according to regulations. The soldiers cynically called the tent sheet inside it the ‘hero’s coffin’.</p>$t$],
  [$t$<p>In the autumn of 1916, the XVIII Army Corps was stationed on two of the fiercest sections of the Western Front – before being transferred to the Somme in winter, where Treisbach and Henneke spent the turn of the year 1916/17 in the mud of the trenches.</p>$t$,
   $t$<p>In the autumn of 1916, the XVIII Army Corps held positions between the Meuse and the Moselle. In winter it was transferred to the Somme, where Treisbach and Henneke spent the turn of the year 1916/17 in the trenches.</p>$t$],
  [$t$<p>Before the Corps was transferred to the Somme, its units fought in the trenches between the Meuse and the Moselle – on the Meuse Heights near Spada, at St Mihiel and in the forests of Apremont and Ailly. Little was reported about this sector. Even so, soldiers died there every day, above all from artillery fire and gas.</p>$t$,
   $t$<p>The Corps’ units held positions on the Meuse Heights near Spada, at St Mihiel and in the forests of Apremont and Ailly. Little was reported about this sector, but soldiers died there every day too, above all from artillery fire and gas.</p>$t$],
  [$t$Map of the Province of Hesse-Nassau – home region of the XVIII Army Corps$t$,
   $t$Map of the Province of Hesse-Nassau, home region of the XVIII Army Corps$t$]
]);

select pg_temp.uebersetze('epochen/wk1', 'fr', array[
  [$t$Première Guerre mondiale – Les pionniers de Nassau$t$,
   $t$Première Guerre mondiale : les pionniers de Nassau$t$],
  [$t$<p>Wiesbaden, automne 1914. Cette ville thermale située sur les rives du Rhin est une ville de garnison et le siège du XVIIIe corps d’armée. Depuis les villages et les villes de la province de Hesse-Nassau – depuis Hofheim am Taunus, depuis Massenheim, depuis le Rheingau –, des hommes sont appelés sous les drapeaux, examinés et équipés. Beaucoup d’entre eux sont affectés au 1. Nassauisches Pionier-Bataillon Nr. 21 (1er bataillon de pionniers de Nassau n° 21), dont le bataillon de dépôt est stationné à Mayence, non loin de là.</p><p>Afin de mieux faire comprendre le quotidien d’un pionnier, nous construisons notre reconstitution autour de deux personnages exemplaires : Johann Treisbach, originaire de Massenheim, et Carl Henneke, originaire de Hofheim. Tous deux sont fictifs, mais représentent les milliers de simples pionniers de cette région.</p>$t$,
   $t$<p>À l’automne 1914, la ville thermale de Wiesbaden est une ville de garnison dans la circonscription du XVIIIe corps d’armée. Dans les villages et les villes de la province de Hesse-Nassau, par exemple à Hofheim am Taunus, à Massenheim et dans le Rheingau, des hommes sont appelés sous les drapeaux, examinés et équipés. Beaucoup rejoignent le 1. Nassauisches Pionier-Bataillon Nr. 21 (1er bataillon de pionniers de Nassau n° 21), dont le bataillon de dépôt se trouve à Mayence, non loin de là.</p><p>Notre reconstitution suit deux pionniers inventés : Johann Treisbach, de Massenheim, et Carl Henneke, de Hofheim. Ils représentent les milliers de simples pionniers de cette région.</p>$t$],
  [$t$<p>Nous nous situons entre novembre 1916 et mars 1917.$t$,
   $t$<p>La reconstitution se situe entre novembre 1916 et mars 1917.$t$],
  [$t$les 2e et 3e compagnies à la 25e division d’infanterie – une division grand-ducale de Hesse. Les hommes d’une compagnie ne combattaient ni ne travaillaient aux côtés de ceux des autres compagnies, mais étaient répartis sur l’ensemble du corps d’armée.</p>$t$,
   $t$les 2e et 3e compagnies à la 25e division d’infanterie (grand-ducale de Hesse). Les compagnies travaillaient et combattaient donc séparément, réparties sur l’ensemble du corps d’armée.</p>$t$],
  [$t$<p>Notre reconstitution montre le quotidien de ces hommes : l’équipement, l’uniforme, les outils du pionnier de campagne. La tunique M13 à col noir et épaulettes rouge ponceau. La hache-pioche M1909 à la ceinture. Le masque à gaz M16 dans son étui de campagne gris-vert, qui faisait partie de l’équipement standard depuis juin 1916. Le sac à dos, dont le contenu était rangé conformément au règlement – et dont la toile de tente était cyniquement surnommée « cercueil de héros » par les soldats.</p>$t$,
   $t$<p>Nous montrons l’uniforme, l’équipement et les outils du pionnier de campagne : la tunique M13 à col noir et pattes d’épaule rouge ponceau, la hache-pioche M1909 à la ceinture, le masque à gaz M16 dans son étui de campagne gris-vert, réglementaire depuis juin 1916, et le sac à dos rangé selon le règlement. Les soldats surnommaient cyniquement la toile de tente qu’il contenait « cercueil de héros ».</p>$t$],
  [$t$<p>À l'automne 1916, le XVIIIe corps d'armée est déployé sur deux des tronçons de front les plus difficiles de l'Ouest – avant d'être transféré en hiver sur la Somme, où Treisbach et Henneke passent la fin de l'année 1916 et le début de l'année 1917 dans la boue des tranchées.</p>$t$,
   $t$<p>À l'automne 1916, le XVIIIe corps d'armée tient des positions entre la Meuse et la Moselle. En hiver, il est transféré sur la Somme, où Treisbach et Henneke passent le tournant de l'année 1916/17 dans les tranchées.</p>$t$],
  [$t$<p>Avant que le corps d’armée ne soit transféré sur la Somme, ses unités combattent dans les tranchées situées entre la Meuse et la Moselle – sur les hauteurs de la Meuse près de Spada, près de Saint-Mihiel et dans la forêt d’Apremont et d’Ailly. On a peu parlé de ce secteur. Pourtant, des soldats y mouraient chaque jour, surtout sous les tirs d’artillerie et les gaz.</p>$t$,
   $t$<p>Les unités du corps tiennent des positions sur les hauteurs de la Meuse près de Spada, près de Saint-Mihiel et dans la forêt d’Apremont et d’Ailly. On a peu parlé de ce secteur, mais là aussi des soldats mouraient chaque jour, surtout sous les tirs d’artillerie et les gaz.</p>$t$],
  [$t$Carte de la province de Hesse-Nassau – région d'origine du XVIIIe corps d'armée$t$,
   $t$Carte de la province de Hesse-Nassau, région d'origine du XVIIIe corps d'armée$t$]
]);

-- Besucherhinweise und Suchmaschinen-Beschreibung. Als geprüft gilt eine
-- Übersetzung nur, wenn das Deutsch noch so lautet, wie 20261210090000 es
-- gesetzt hat; sonst bleibt sie veraltet.
create temp table kurztexte_neu (kind text, ref text, de text, lang text, value text);
insert into kurztexte_neu values
  ('visitor', '27469a91-5e40-4633-a951-4a5c35415ebe', 'Pioniertechnik und Stellungsbau: wie eine Front funktionierte',
   'en', 'Pioneer techniques and field fortification: how a front worked'),
  ('visitor', '27469a91-5e40-4633-a951-4a5c35415ebe', 'Pioniertechnik und Stellungsbau: wie eine Front funktionierte',
   'fr', 'Techniques des pionniers et construction de positions : comment fonctionnait un front'),
  ('visitor', '99977a31-4f0e-4ea0-9765-f78fd1021155', 'Nassaus Weg durch die Napoleonischen Kriege, vom Rheinbund bis Waterloo',
   'en', 'Nassau’s path through the Napoleonic Wars, from the Confederation of the Rhine to Waterloo'),
  ('visitor', '99977a31-4f0e-4ea0-9765-f78fd1021155', 'Nassaus Weg durch die Napoleonischen Kriege, vom Rheinbund bis Waterloo',
   'fr', 'Le parcours de Nassau à travers les guerres napoléoniennes, de la Confédération du Rhin à Waterloo'),
  ('visitor', 'd0e432da-56c5-4e8c-bccd-dc8788bec0be', '„Arming a Knight“: das Anlegen einer vollständigen Ritterrüstung',
   'en', '‘Arming a Knight’: putting on a full suit of knight’s armour'),
  ('visitor', 'd0e432da-56c5-4e8c-bccd-dc8788bec0be', '„Arming a Knight“: das Anlegen einer vollständigen Ritterrüstung',
   'fr', '« Arming a Knight » : la pose d’une armure de chevalier complète');

insert into public.site_text_translations (kind, ref, lang, value, is_machine, is_stale, reviewed_at)
select k.kind, k.ref, k.lang, k.value, false, false, now()
from kurztexte_neu k
join public.epoch_visitor_items v on v.id::text = k.ref and v.text = k.de
on conflict (kind, ref, lang) do update
set value = excluded.value, is_machine = false, is_stale = false, reviewed_at = now();

drop table kurztexte_neu;

insert into public.site_text_translations (kind, ref, lang, value, is_machine, is_stale, reviewed_at)
select 'settings', 'seo_description', x.lang, x.value, false, false, now()
from public.app_settings a
cross join (values
  ('en', 'A non-profit living history association from Wiesbaden. We portray the history of Nassau on the basis of the sources: the County of Nassau around 1300, the year 1815 and 1916/17.'),
  ('fr', 'Association de reconstitution historique à but non lucratif de Wiesbaden. Nous représentons l’histoire de Nassau d’après les sources : le comté de Nassau vers 1300, l’année 1815 et 1916/17.')
) as x(lang, value)
where a.seo_description = 'Gemeinnütziger Living-History-Verein aus Wiesbaden. Wir stellen nassauische Geschichte nach den Quellen dar: die Grafschaft Nassau um 1300, das Jahr 1815 und 1916/17.'
on conflict (kind, ref, lang) do update
set value = excluded.value, is_machine = false, is_stale = false, reviewed_at = now();
