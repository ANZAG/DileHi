# Bücher scannen

Quellensammlung → **Scannen**. Ein Buch mit der Webcam am Rechner oder mit
dem Handy aufnehmen, den Text erkennen lassen und als durchsuchbares PDF in
die Quellensammlung legen. Läuft im Browser, ohne Installation, auf Windows
wie auf dem iPhone. Voraussetzung ist die Dateiablage in SharePoint
([sharepoint.md](sharepoint.md)).

## Ablauf

1. **Wohin gehört das Buch?** Die Weiche vor dem Scannen:
   - *Neue Quelle* – Epoche und Ordner; der Titel ist freiwillig (siehe
     *Titel aus dem Buch*). Die Quelle wird beim Hochladen angelegt.
   - *Vorhandene Quelle* – eine Quelle, die schon eingetragen ist, aber noch
     keine Datei hat. Anhängen darf, wer sie angelegt hat oder die
     Dateiablage verwaltet.
   - *Weiß ich noch nicht* – in den Posteingang. Der Eingangskorb ordnet die
     Datei später einer Quelle zu.

   Alle drei Wege enden in der Quellensammlung. Ausschnitte für die
   Wissensbibliothek entstehen erst danach, an einer Karte.

2. **Aufnehmen.** *Einzelseite* oder *Doppelseite* wählen (Einband,
   Titelblatt: Einzelseite). Mit *Rand automatisch* sucht die Seite das Buch
   in der Vorschau selbst, zweimal je Sekunde: die helle, farblose Fläche in
   der Bildmitte (gemessen als kleinster Farbanteil abzüglich der Farbigkeit –
   angestrahlter Karton ist hell, aber nie farblos). Was an das Papier
   anschliesst und keine Farbe der Unterlage hat (gelernt am Bildrand, wo
   kein Buch liegt), gehört auch dazu – Abbildungen und farbige Einbände.
   Die Ecken sind die Schnittpunkte der vier Kanten, jede robust als Gerade
   durch den Rand der Fläche gelegt; so springt der Rahmen nicht nach innen,
   wenn ein Stück der Fläche fehlt. Reicht die Fläche an zwei Bildränder,
   gilt das als unsicher. Bei einer Doppelseite
   gehört die Fläche jenseits des Bundes dazu; liegt die zweite Seite im
   Schatten, wird gleich gross daneben mit milderer Schwelle nachgesehen.
   Am sichersten klappt das auf einer dunklen oder farbigen Unterlage
   (Karton, Holz, Tuch). Auf einem hellen Tisch sind Papier und Tisch fast
   gleich hell; dort rechnet der Scanner aus dem Bildrand, wie der leere
   Tisch in diesem Licht aussähe, und nimmt, was davon abweicht
   (`lib/scan/hellerTisch.ts`). Dafür muss ringsum etwas leerer Tisch zu
   sehen sein. Steht „Kein Buch erkannt" da, hilft mehr Abstand oder ein dunkles
   Tuch darunter, sonst wird das Viereck von Hand gezogen. Wer das Viereck von Hand verschiebt, schaltet die Automatik ab.
   Das Viereck gilt für alle Seiten, solange Kamera und Buch stehen bleiben;
   den Bund setzt man bei einer Doppelseite einmal.

   **Am Handy** wie die Kamera des iPhones: Das Kamerabild füllt den ganzen
   Bildschirm und wird nicht gedreht. Oben liegen kleine Symbole (schliessen,
   Rand automatisch, Selbst auslösen, Drehung aus der Lage, Einstellungen),
   unten „EINZELSEITE · DOPPELSEITE" über dem Auslöser, links die letzte
   Seite mit der Zahl der Seiten – ein Tipp darauf führt zur Seitenliste –,
   rechts „um 90° drehen". Hält man das Handy quer und dreht sich der
   Bildschirm mit (Drehsperre aus), wandert die Bedienung wie beim iPhone an
   die Seiten: links die Symbole, rechts Auslöser, Einzel-/Doppelseite und
   letzte Seite. Das Kamerabild steht dann ganz dazwischen, damit oben und
   unten nichts vom Buch (und von den Ecken des Rahmens) abgeschnitten ist.
   Symbole und Laserstrich stehen dann einfach aufrecht zum Bildschirm; der
   Lagesensor zählt nicht, weil das Betriebssystem die Lage schon kennt.

   Wie man das Handy hält, sagt der Lagesensor: Hochkant oder quer, das Foto
   wird richtig herum gespeichert, und die Symbole drehen sich an ihrem
   Platz. Liegt das Handy flach über dem Buch, sieht der Sensor kaum etwas;
   dann hilft das Bild: Eine Doppelseite ist breiter als hoch, eine
   Einzelseite (und ein Einband) höher als breit. Liegt das gefundene Buch im
   Kamerabild anders, wird um 90° gedreht – in die Richtung, in die das Handy
   leicht geneigt ist; steht die Seite danach auf dem Kopf, dreht die
   Texterkennung sie zurück. Wer von Hand um 90° nachdreht (Buch im
   Querformat), schaltet diese Hilfe ab, bis er zurückdreht. Das iPhone fragt beim
   ersten Mal um Erlaubnis („Antippen: Drehung des Handys erkennen"). Was von
   Hand dazugedreht wurde oder von der Texterkennung (kopfstehende Seiten),
   bleibt erhalten, auch wenn man das Handy danach anders hält. Ausschalten
   lässt sich die Automatik in den Einstellungen.

   Hat der Browser vorher hineingezoomt (iOS tut das, wenn man in ein kleines
   Eingabefeld tippt, und zoomt nicht wieder heraus), liegt die Kamera trotzdem
   genau auf dem sichtbaren Bildschirm; auf der Seite „Scannen" haben die
   Felder am Handy deshalb auch mindestens 16 px Schrift.

   *Selbst auslösen* nimmt nach dem Umblättern von selbst auf, sobald das
   Bild einen Moment still steht; solange es an ist, steht oben ein Hinweis.

   Jede Aufnahme bestätigen ein heller Blitz über der Vorschau, ein grosses
   „Aufgenommen", ein Ton und – wo das Gerät es kann (Android) – ein kurzes
   Vibrieren. Den Ton schluckt am iPhone der Stummschalter.
   Ausgelöst wird
   - mit dem Knopf oder der **Leertaste** (ein USB-Fusstaster schickt meist
     eine Taste),
   - oder **von selbst nach dem Umblättern**: Bewegung im Bild, dann einen
     Moment Ruhe, dann ein Foto mit kurzem Ton.

   **Echte Fotos (Versuch, nur am Handy).** Von selbst nimmt die Kamera ein
   Bild aus dem laufenden Video. Unter „…“ lässt sich *Echte Fotos statt
   Videobilder* einschalten (gemerkt je Gerät): Dann löst der Browser wie die
   Kamera-App ein Foto aus (`lib/scan/fotokamera.ts`, `ImageCapture`; Android
   mit Chrome, iPhone ab iOS 18.4), höchstens rund 12 Megapixel. Bis es da
   ist, steht „Stillhalten …“ im Bild; Haken und Ton kommen erst danach.
   Foto und Video zeigen nicht immer denselben Ausschnitt. Der Scanner
   vergleicht deshalb beide Bilder und überträgt den Rahmen
   (`lib/scan/fotolage.ts`). Das Videobild gilt weiter, wenn die Kamera
   ablehnt oder fünf Sekunden lang nicht antwortet, wenn die Bilder nicht
   zusammenpassen oder wenn das Foto gröber ist als das Video. Unter „…“ steht,
   woraus die letzte Aufnahme entstand. Reisst das Fotografieren die Seite mit
   (ein Fehler mancher Safari-Fassungen), schaltet sich der Versuch beim
   nächsten Öffnen ab.

   Jede Aufnahme wird gerade gezogen, in Graustufen mit gestrecktem Kontrast
   gebracht und am Bund in zwei Seiten geteilt. *Farbig* behält die Farben,
   für Bildtafeln.

   *Gewölbte Seiten glätten* (bei der Kamera eingeschaltet): Ein neuronales
   Netz (UVDoc, ETH Zürich, MIT-Lizenz) erkennt die Wölbung zum Bund hin und
   rechnet die Seite flach. Gerade ziehen, am Bund teilen und glätten
   geschehen in einem Zug, das Bild wird nur einmal neu berechnet. Beim
   ersten Mal lädt der Browser das Modell (32 MB) und legt es ab; danach
   kostet es gut eine Sekunde je Seite am Rechner, am Handy mehr. Geht es
   nicht (zu wenig Speicher, sehr alter Browser), werden die Seiten
   ungeglättet aufgenommen und ein Hinweis erscheint.

   Gemessen an zwei Probefotos (Sicherheit der Texterkennung, ohne → mit):
   Fraktur, gewölbte Seite 57 → 75 %, flache Seite 77 → 79 %; Antiqua,
   gewölbte Seite 84 → 88 %, flache Seite 90 → 88 % bei 21 erkannten Wörtern
   mehr. Ein Glätten entlang der erkannten Textzeilen machte es in allen
   Fällen schlechter und wurde verworfen.

   *Finger am Rand entfernen* (eingeschaltet): Hautfarbene Flächen, die vom
   Bildrand hereinragen, werden übermalt, egal wie weit ein Daumen reicht.
   Haut hat deutlich mehr Rot als Papier, auch vergilbtes (gemessen: Papier
   Cr 127–133, Daumen 146–149, Grenze 140). Gefüllt wird mit dem, was das
   Papier rings um den Finger zeigt, samt Licht und Schatten (Push-Pull aus
   den hellen Papierfeldern – Schrift oder eine Buchkante daneben gäben
   sonst einen grauen Fleck); Nagel und Schatten sind ganz bedeckt, danach
   läuft die Füllung weich aus. Auch das leere Papier ringsum (8 % der
   Breite) wird ersetzt, dort liegt der Schatten des Fingers; Schrift hält
   die Fläche auf. Rötliche Abbildungen bleiben unberührt, auch wenn sie den
   Seitenrand berühren: Rings um einen Finger liegt Papier (gemessen ab
   62 %), rings um gemalte Haut das übrige Bild (höchstens 51 % Papier). Ein
   flacher Streifen, der weit in die Seite reicht, ist auch kein Finger.
   Verschwindet doch einmal ein Stück Bild, für diese Aufnahme ausschalten
   (Neu zuschneiden).

   **Bund automatisch:** Bei einer Doppelseite sucht die Seite den Bund im
   Bild – einen deutlichen Helligkeitssprung nahe der gesetzten Stelle (± 12 %):
   Die eine Seite wölbt sich zum Licht und glänzt, die andere liegt im
   Schatten. Gesucht wird in acht Streifen übereinander, der oberste und der
   unterste liegen im Papierrand. Es zählen die Streifen mit dem schwächsten
   Sprung (einer darf fehlen, etwa unter einem Finger), und ab 12 % gilt jeder
   Sprung als voll: Die Kante einer Tafel springt oft viermal so stark wie der
   Bund, reicht aber nicht bis in den Papierrand. Jede Seite bekommt dazu
   2 % Überlappung, nur nicht eine weisse Seite neben einem randlosen
   farbigen Bild. Ein fest gesetzter
   Bund schnitt im ersten Buch auf einigen Seiten die ersten Buchstaben
   jeder Zeile ab („janische Garde" statt „Spanische Garde").

3. **Bilder übernehmen** nimmt fertige Seiten in dieselbe Reihe auf: Fotos
   aus der Kamera-App des Handys (volle Auflösung) oder die Seiten aus der
   Software eines Buchscanners (etwa CZUR), gern ein ganzes Buch auf einmal,
   sortiert nach Dateinamen. Bei mehreren Bildern fragt ein Fenster zuerst, ob
   *Eine Seite* oder ein *Aufgeschlagenes Buch* darauf ist; die Einstellung
   der Kamera bleibt davon unberührt. Ein Tipp neben das Fenster schließt es
   nicht, sonst wäre die lange Auswahl verloren. Während der Übernahme stehen
   Stand, Restzeit und *Anhalten* in einer Leiste fest am unteren Rand, und
   Kamera- und Bilderknöpfe sind weg. Am Ende stehen oben die unscharfen Seiten
   mit Vorschau und die Bilder, die nicht zu lesen waren. So lange meldet sich
   auch keine neue Fassung der Website (`nichtStoeren.ts`), denn ihr Laden
   bräche die Übernahme ab. Nach drei Fehlern in Folge hält sie
   an. Bricht etwas ab, wählt man dieselben Bilder noch einmal aus: Was schon
   im Buch ist (`dateien` an der Aufnahme, Name und Grösse), bleibt weg.

   Kommt ein Buch in mehreren Portionen, ordnet `einreihen` jedes Bild nach
   seiner Nummer ein (`IMG_0123` vor `IMG_0200`); die Portionen dürfen in
   beliebiger Folge kommen. Bilder ohne Nummer oder aus einer anderen Reihe
   kommen hinten an.

   **iPhone und iPad** bereiten nach dem Haken in der Bildauswahl erst alle
   Bilder vor (umwandeln, notfalls aus iCloud laden) und zeigen dabei nichts
   an. Jeder weitere Tipp auf den Haken beginnt von vorn, und scheitert ein
   Bild, kommt keines an ([WebKit 325067](https://bugs.webkit.org/show_bug.cgi?id=325067)).
   Die Seite kann das nicht ändern. 242 Fotos auf einmal gingen am iPhone
   durch, es dauerte nur Minuten. Sie rät dort deshalb in Rot zu Geduld und
   einem einzigen Tipp (mehr unter *Mehr lesen*) und sagt Bescheid, wenn die Auswahl nach längerem Warten
   leer zurückkommt (`BilderWaehlen`).

   Wer die Bilder über *Quelle hinzufügen* auswählt, wird gefragt, ob es
   Seiten eines Buchs sind. Dann gehen sie hierher, statt dass aus jedem Bild
   eine eigene Quelle wird.

   Bei *Bilder übernehmen* gilt die Einstellung *Glätten* (Fotos aus der
   Kamera-App sind ja gewölbt); beim Beobachten eines Ordners wird nicht
   geglättet – die Software eines Buchscanners hat das schon getan.

   **Ordner beobachten** (Chrome und Edge am Rechner) macht das von selbst:
   Einmal den Ordner wählen, in den die Scanner-Software ihre Seiten legt –
   jede neue Seite kommt dann ohne Zutun in die Reihe. Übernommen wird eine
   Datei erst, wenn sie bei zwei Blicken im Abstand von zwei Sekunden gleich
   gross ist; eine halb geschriebene Seite kommt also nicht mit. Was beim
   Start schon im Ordner liegt, bleibt liegen (ausser man hakt es an). Den
   Ordner merkt sich der Browser; nach dem Neuladen genügt ein Klick auf
   „… wieder beobachten". Die Software muss JPG oder PNG schreiben – TIFF
   kann der Browser nicht lesen. Liefert sie schon einzelne Seiten,
   *Doppelseite* ausschalten.

4. **Prüfen.** Unter der Kamera stehen die Seiten in ihrer Reihenfolge, mit
   der Sicherheit der Texterkennung.

   **Kopfstehende Seiten** fallen schon der Aufbereitung auf:
   In jeder Zeile ragen mehr Buchstaben nach oben aus der Mittellänge (b d h
   k l, Grossbuchstaben) als nach unten (g p q y). Steht eine Aufnahme
   danach deutlich auf dem Kopf (alle messbaren Seiten, im Mittel unter
   −0,15; Bildseiten zählen nicht), liest die Texterkennung sie zur
   Bestätigung aufrecht und gedreht (`kopfstandBestaetigen`): Auf
   verwackelten Seiten und solchen mit wenigen Zeilen irrt sich die Messung,
   und ein falsches Drehen nähme alle folgenden Aufnahmen mit. Liest sie
   sich gedreht deutlich besser, wird sie gedreht neu verarbeitet –
   bei einer Doppelseite stimmt so auch die Reihenfolge der Hälften. Als zweite Stufe gilt
   weiter die Texterkennung: Liest die Erkennung eine
   Seite mit Text schlecht (unter 45 %), liest sie sie auch auf dem Kopf und
   notfalls quer. Ist eine Richtung deutlich besser (mindestens 15 Punkte und
   50 %), wird die Aufnahme gedreht neu verarbeitet – und steht die Kamera
   noch so, auch der Zuschnitt für die nächsten Seiten; eine kurze Meldung
   sagt es. Je Aufnahme geschieht das nur einmal. Bildtafeln lesen sich in
   jeder Richtung schlecht und bleiben, wie sie sind. Von Hand: *Alle Seiten
   um 180° drehen* über der Seitenliste, der Drehknopf oben links an jeder
   Seite (um 90°, etwa für eine quer gedruckte Tafel; der Text wird neu
   gelesen), oder *Neu zuschneiden* je Aufnahme. Je Aufnahme dreht *180°*
   sie ganz (die Hälften einer Doppelseite tauschen dabei die Plätze), und
   der Tauschknopf tauscht nur die beiden Hälften. Aufnahmen lassen sich verschieben, neu
   zuschneiden und löschen, einzelne Seiten (eine leere Rückseite) entfernen.

   **Seiten neu aufnehmen.** Ist eine Seite unscharf, schief oder schlecht
   gelesen: *Neu* unten rechts an der Seite antippen. Die Kamera öffnet sich
   mit dem Hinweis „Nächste Aufnahme ersetzt S. …", und die nächste Aufnahme
   kommt genau an diese Stelle – ebenso das nächste übernommene Bild.
   Gehörte die Seite zu einer Doppelseite, nimmt die Kamera sie einzeln auf
   (danach gilt wieder die alte Einstellung), und die andere Seite bleibt
   stehen. Beide Seiten einer Doppelseite zusammen ersetzt der Kameraknopf
   unten an der Aufnahme. Am Handy geht es danach gleich zurück zur Liste,
   die neue Seite ist kurz grün umrandet. *Abbrechen* im Hinweis nimmt den
   Auftrag zurück.

   **Qualitätsprüfung.** Geprüft wird zweimal, auf Handy und Rechner
   gleich: gleich nach der Aufnahme auf Schärfe, und nach dem Hochladen
   jede Seite ganz durch den Server (siehe *Text auf dem Server*). Beim
   Fotografieren unscharfe Seiten sind orange umrandet, ein Tipp auf den
   Hinweis nimmt sie neu auf; über dem PDF-Knopf stehen sie mit Sprung zur
   Seite. Leere Seiten heissen *leer* und bleiben drin, damit die Zählung
   zum Buch stimmt. Ist eine Aufnahme unscharf, bietet die
   Kamera gleich *Neu aufnehmen* an, auch am Handy: Ob eine Textseite scharf
   ist, liest die Texterkennung gleich nach der Aufnahme an zwei Streifen der
   Seite (ein bis drei Sekunden). Kommt der Hinweis erst nach der nächsten
   Aufnahme, nennt er die Seitenzahlen. Karten, Abbildungen und Einbände
   gelten nicht als Textseiten: Bei ihnen zählt die Bildschärfe, und
   gewarnt wird nur bei grober Unschärfe.

5. **Fertig – an den Server geben.** Das PDF baut der Server, nicht das
   Gerät: Ein Buch mit 700 Seiten sprengt im Browser den Speicher eines
   Handys. Der Knopf wartet, bis die Sicherung alles oben hat (Seiten und
   Stand mit den Angaben), und trägt dann in `scan_projects` den Auftrag
   ein (`finish_requested_at`). „Quellen nachbearbeiten“ (Modus
   `auftraege`, gleich angestossen) holt die Seiten aus der Sicherung, baut
   in der Reihenfolge der Sitzung das PDF (Seiten über 2400 Punkte
   verkleinert, JPEG 75), lädt es nach Quellensammlung/<Epoche> oder in den
   Posteingang und folgt der Weiche mit den Rechten dessen, der gescannt hat
   (neue Quelle, an eine Quelle hängen). Im selben Lauf liest er den Text;
   danach sind Ordner und Eintrag des Buches weg. Ist das PDF schon oben,
   lädt ein zweiter Versuch es nicht noch einmal hoch (`finish_item_id`).
   Scheitert etwas (etwa eine Seite fehlt in der Sicherung), steht der Grund
   unter *Angefangene Bücher* mit „Nochmal versuchen“ und „Weitermachen“.
   Nur neu fotografierte Seiten einer Quelle baut das Gerät selbst zum PDF.

   Das PDF zeigt die Seitenbilder. Den Text liest der Server und legt ihn
   unsichtbar darüber – suchen und markieren geht dann wie bei einem Scan
   aus dem Kopierer – und in die Datenbank, sodass er in der
   Quellensammlung durchsuchbar ist.

   Hat eine Seite viele unsichere Wörter (ab 8), liest die App sie auch
   ×0,8 und ×1,2 vergrössert; die Lesung mit den wenigsten unsicheren
   Wörtern gilt. Tesseract findet die Zeilen leicht gewölbter Seiten je
   nach Bildgrösse verschieden gut (Stein S. 26).

   **Titel aus dem Buch.** Sind die vorderen Seiten gelesen, sucht der
   Scanner die ISBN im Impressum (nur mit stimmender Prüfziffer) und fragt
   über die Edge Function `buchangaben` die Deutsche Nationalbibliothek,
   sonst Open Library. Ohne ISBN liest er die Titelseite: die Seite unter
   den ersten acht mit der grössten Schrift im Verhältnis zur Brotschrift;
   Titel sind die Zeilen in fast dieser Grösse (ohne Verlagszeile), Autor
   die Namen darüber oder „von …“ darunter, das Jahr unten auf der Seite
   oder „©“ im Impressum. Ein Hinweis zeigt, was gefunden wurde; beim
   Hochladen füllt es die leeren Felder. Ein beim Start getippter Titel geht
   vor. Findet sich gar kein Titel, fragt der Scanner danach.

   Unter *Angaben fürs PDF* (freiwillig): Titel (wie auf dem Titelblatt,
   statt des kurzen Namens fürs Ablegen), Autor (voller Name), Jahr und die
   Seitenzählung – „PDF-Seite 3 ist Seite 1 im Buch"; die Seiten davor
   zählen römisch. Der PDF-Leser zeigt dann die Seitenzahlen des Buches.

   Hat der Server gelesen, liegt der Text auch als **Markdown** neben dem
   PDF in SharePoint (für die Auswertung, auch mit KI-Werkzeugen): ein Kopf
   mit Titel und Angaben, je Seite ein Trenner `--- Seite 28 (PDF-Seite 30)
   ---`, Trennungen zusammengeführt, Absätze am Stück, unsichere Seiten mit
   `[OCR unsicher]`. Nicht für Scans im Posteingang – dort erschiene sie als
   weitere Datei ohne Quelle.

## Ausrichtungshilfe

In der Kamera (abschaltbar unter „…“, gemerkt je Gerät), wie bei der
iPhone-Kamera:

- **Wasserwaage:** ein festes weisses Kreuz in der Mitte und ein oranges,
  das der Neigung des Handys folgt (Lagesensor). Liegen beide übereinander
  (unter 2°, dann grün), hält man das Handy flach über dem Buch – das Foto
  wird nicht trapezförmig, die Schrift oben so gross wie unten. Erscheint
  nur, wenn das Handy ungefähr nach unten zeigt.
- **Linie für gerade Zeilen:** eine feste waagrechte Linie und, orange, die
  Richtung der gefundenen Seite mit ihrem Winkel („3,0° ↻“: das Handy so
  herum drehen). Unter 1° wird die Linie grün („gerade“).

Beides hilft, die Schräglage klein zu halten; was bleibt, zieht die
Aufbereitung gerade (bis 5°).

**Einzelseite:** Liegt neben der Seite ein Streifen der Nachbarseite hinter
dem Bund oder der Schnitt des Buches, ist dort eine Stufe – deutlich
dunkleres Papier jenseits einer scharfen Kante. Die Erkennung schneidet die
Fläche dort ab (äusseres Drittel links und rechts), statt das ganze Buch
zu rahmen.

## Bildaufbereitung

**Übernommene Fotos** (Kamera-App, „Bilder übernehmen") werden wie die
Kamera auf das Buch zugeschnitten: Tisch und Nachbarseite fallen weg.
Findet sich nichts Sicheres – etwa weil das Bild schon zugeschnitten ist –,
bleibt es ganz. Seiten aus der Software eines Buchscanners („Ordner
beobachten") werden nicht zugeschnitten. Hält man das iPhone flach über das
Buch, schreibt es manchmal eine falsche Drehung ins Foto, und die Doppelseite
liegt quer. Das verrät ihre Form (höher als breit); dann wird die Drehung
zurückgenommen, bevor am Bund geteilt wird (`buchImFoto.ts`). Sitzt ein
hochkanter Rahmen im Querformat neben der Bildmitte, ist nur eine der beiden
Seiten gefunden; dann bleibt das Bild ganz.

**Farbige Seite neben einer Textseite:** Ein randloses Gemälde ist kein
Papier, und seine dunklen Farben kommen auch am Tisch vor; der Rahmen endete
am Bund oder mitten im Bild. Deshalb rückt jeder Rand einzeln hinaus, wenn
der Streifen bis zu allem, was nicht Tisch ist, mindestens zur Hälfte mit
etwas gefüllt ist, das sich deutlich von ihm abhebt (`buchRand.ts`). Eine
Hand füllt höchstens 35 %, ein Bild ab 63 %. Schon übernommene Fotos
schneidet ein neuer Stand der Bildverarbeitung nur dann neu zu, wenn ihr
Rahmen vom Scanner stammt (`zuschnittVeraltet`), einen Einband dann, wenn
nur das Bild darauf ausgeschnitten war. Für die beste Auflösung (12 MP
statt Videobild) am iPhone *Foto mit der Kamera-App* nehmen.


Jede Seite wird nach dem Zuschnitt aufbereitet (`lib/scan/aufbereitung.ts`),
im Hintergrund, gut eine Drittelsekunde je Seite:

- **Beleuchtung:** Fotos sind am Bund und an den Rändern dunkler als in der
  Mitte. Je Feld (1/90 der Seite) gilt das hellste Zehntel als Papier;
  Abbildungen und Farbe zählen nicht und werden aus dem Papier ringsum
  ergänzt. Eine Abbildung ist ein Rechteck: Helle, glatte Flächen in ihr
  (Himmel, Pergament, Fassade) sehen aus wie Papier, zählen aber zur
  Abbildung, sobald sie von Bildfeldern umschlossen sind – in ihrer Zeile
  links und rechts, in ihrer Spalte oben und unten. Füllt eine Bildfläche
  ihr Rechteck zu mindestens 60 %, zählt das ganze Rechteck (Himmel oder
  Rauch am Bildrand). Bedeckt es mindestens 40 % der Seite und reicht fast
  bis an den Rand (Gemälde bis zum Rand), gehört auch der Streifen davor
  dazu, soweit er dunkler als Papier ist; ein heller Rand bleibt Papier.
  Sonst würden diese Flächen weiss gewaschen. Ein Feld, das nur dunkler
  ist, als die Beleuchtung es erwartet (sonst ohne Merkmal einer
  Abbildung), zählt nur, wenn es an eine sichere Abbildung grenzt: Für sich
  allein ist es ein Schatten im Rand (Ecke am Bund, Daumen). Auch dunkle
  Stücke im Randband und die Kante der Blätter darunter machen einen
  Schatten nicht zum Bild (`abbildungsFelder`). Reicht ein Schatten vom
  Seitenrand bis an eine Abbildung, trennt ihn sein weicher Verlauf ins
  Papier von ihr (`schattenFelder`); sonst stünde neben dem Bild ein grauer
  Kasten. Im Mittel dunkler als gut die Hälfte des Papiers ist es kein
  Schatten, sondern der glatte Grund eines Fotos. Vergilbtes Pergament ist
  so hell wie Papier, eine graue Steinwand nur etwas dunkler: Beide zählen
  als Abbildung, wenn die Fläche ein volles Rechteck auf weissem Grund ist
  (`blasseAbbildungen`); flache Streifen wie getönte Tabellenzeilen nicht. Das Bild wird durch diese Papierhelligkeit
  geteilt: Papier überall weiss, Schrift überall gleich dunkel. Schwarz wird das dunkelste
  Prozent der Seite – blasse Seiten werden so kräftiger.
- **Lage:** Die Tinte steht in Zeilen; quer zu ihnen hat ihr Profil scharfe
  Spitzen. Laufen die Zeilen senkrecht, wird die Seite um 90° gedreht (ob
  sie dann auf dem Kopf steht, prüft die Texterkennung und dreht zurück).
  Auch Türme, Gerüste und Tabellenspalten geben solche Spitzen; gedreht wird
  nur, wenn die Zeilen auf der gedrehten Seite in gleichem Abstand
  wiederkehren (`stehtQuer`). Quer gedruckte Tabellen mit Gitter erkennt
  danach die Schärfeprüfung an ihrer Schrift und stellt sie auf.
  Eine Schräglage bis 5° wird gerade gedreht. Auf Seiten mit Abbildungen
  zählt dafür nur der Text daneben: Siegelreihen oder Bildkanten sind keine
  Zeilen. Bleibt daneben kaum Text (unter 1 % Tinte) oder stehen seine
  Zeilen nicht deutlich, gilt die Schräglage der ganzen Seite, gedreht
  um 90° wird dann nicht. Eine leere Seite wird nicht gerade gedreht: Gemessen
  würde nur eine Kante oder ein Schatten am Rand.
- **Bildseiten** (Karten, Tafeln, Einbände, viel Farbe) bleiben farbig und
  werden nur sanft aufgehellt, mit Weissabgleich am Papier; keine Stelle
  wird stärker aufgehellt als das Papier. Zum Lesen
  bekommt die Texterkennung eine graue, ausgeglichene Fassung. Farbig
  bleibt auch jede Seite mit einer farbigen Abbildung, selbst wenn sie nur
  einen Teil der Seite füllt und eine Bildunterschrift hat (Uniformtafel):
  Gezählt werden deutlich farbige Punkte im Inneren der Seite nach
  Weissabgleich (`farbAnteil`). Text- und Tabellenseiten liegen bei 0,0 bis
  0,1 %, auch vergilbte und mit getönten Tabellenzeilen; ab 0,3 % bleibt
  die Seite farbig, eine kleine Tafel auf dem Rückumschlag hat 3,8 %.
  Matte Farben (Aquarell, nachgedunkeltes Gemälde) fallen dabei durch; sie
  zeigen sich im Mittel kleiner Felder innerhalb der erkannten Abbildung
  (`farbigeAbbildung`: Schwarzweissbilder bis 10, matte Gemälde ab 20,
  Grenze 14).
- **Farbiges Blatt:** Der vergilbte Grund eines randlosen Aquarells sieht für
  sich allein aus wie Papier in warmem Licht und würde weiss. Die
  Nachbarseite verrät es: Licht ändert sich über den Bund hinweg sanft, eine
  bedruckte Seite springt (`papierfarbe.ts`; gleiches Papier bis 0,03,
  farbiges ab 0,10). Dann gilt das weisse Papier der Nachbarseite als
  Massstab, das Bild wird weder geweisst noch gedreht, und als Finger zählt
  nur, was auf seinem weissen Rand liegt. Ein leeres getöntes Vorsatzblatt
  zählt nicht dazu und wird weiss.
- **Text oder Bild?** Deutliche Zeilen über die ganze Seite (`textLage`,
  ab 2) heissen Text. Gewölbte Seiten, zwei ungleiche Spalten oder Tabellen
  erreichen das nicht; dann zählt `zeilenAnteil` (`textzeilen.ts`), in wie
  vielen bedruckten Feldern (80 × 180 Punkte bei 800 Breite) sich Zeilen in
  gleichem Abstand wiederholen. Gemessen an 113 Seiten aus zehn Büchern:
  Textseiten 0,67–1, Karten, Fotos und Zeichnungen 0–0,34, dazwischen
  Seiten mit Text und grossen Abbildungen. Ab 0,6 ist es eine Textseite;
  unter 0,3 eine Bildseite, wenn schon ein Teil als Abbildung erkannt ist.
  Zeilen ohne dunkle Tinte (unter 0,4 %) sind keine leere Seite, sondern so
  stark verwackelt, dass die Schrift grau verschwimmt: Sie gilt als unscharf.
- **Abbildungen auf grauen Textseiten** (Fotos, Porträts, Stiche): Die
  Textseite wird auf Schwarz und Weiss getrimmt; in den erkannten
  Bildrechtecken gilt stattdessen die schonende Aufbereitung der Bildseiten,
  in Grau. So behalten Gesichter und Himmel ihre Grautöne. Schmale Streifen
  (Schatten am Bund, Schnitt) zählen nicht als Abbildung; eine
  Strichzeichnung (fast nur Papier und Linie) bleibt schwarzweiss. Das
  Rechteck wächst, solange daneben noch getöntes Bild mit Linien liegt, aber
  nicht ins Randband.
- **Papierkanten neben der Seite** (`buchblock.ts`): In einem dicken Buch
  liegt aussen neben der aufgeschlagenen Seite der Stapel der übrigen
  Blätter, so hell wie die Seite selbst, und der Rahmen um das Buch
  schliesst ihn ein (gemessen 8–10 % der Breite neben linken Seiten). Gesucht
  wird vor dem Aufhellen am äusseren Viertel: Die Kanten sind Linien, die
  dicht an dicht vom Bildrand her von oben nach unten laufen, mindestens
  drei nebeneinander; die innerste, neben der innen leeres Papier liegt, ist
  die Kante der Seite. Liegt nur ein Blatt darunter (Vorsatz), zählt eine
  einzelne Linie über fast die ganze Höhe. Wo der Daumen auf dem Stapel
  liegt oder eine Abbildung bis an den Rand reicht, gilt die Kante der
  Zeilen darüber und darunter. Kein Stapel ist es, wenn aussen die dunkle
  Unterlage liegt, wenn innen kein Papier folgt oder wenn die Linien auch
  waagerechte Kanten haben (Schrift, Bild). Der Stapel bekommt die Farbe des
  Papiers daneben, und der Rand wird bis zur Kante abgeschnitten. Gesucht
  wird, bevor der Finger entfernt wird: An seinem Ansatz am Bildrand wird
  er erkannt.
- **Dunkle Ränder** (Scannerdeckel, Buchschnitt, Streifen der
  Nachbarseite, Ecken nach dem Geradedrehen) werden mit der Papierfarbe
  übermalt – nur, was den Rand berührt und ganz in einem schmalen Band
  (6 %) liegt; eine Abbildung bis an den Rand bleibt, auch dort, wo sie
  am Rand kurz hell wird (sonst blieben weisse Zacken im Bild), und in den
  erkannten Bildrechtecken wird nichts übermalt als lange, dünne Linien
  am Rand (der Schnitt). Ein schmaler weisser
  Keil vom Geradedrehen zählt nicht als Abstand. Die Kanten der übrigen
  Blätter am Schnitt zerfallen nach dem Weissen oft in kurze Striche hinter
  einem Streifen Papier: Stehen sie frei (keine Schrift dicht daneben) und
  übereinander, zusammen über ein Fünftel der Seite lang, fallen sie auch
  weg.
- **Graue Schatten am Rand** (`randSchattenWeissen`): die Falte am Bund, die
  Kante der Nachbarseite, Reste neben einem Finger. Weiss wird links und
  rechts ein Streifen, der ohne Lücke entlangläuft, und ein weicher Fleck
  ohne schwarze Striche, der den Rand berührt. Vor Buchstaben ist Schluss,
  auch wenn der Schatten bis an sie reicht. Dünnes Schwarz ohne grauen Hof
  ist gedruckt und bleibt: Die schrägen Linien einer Zeichnung liegen sonst
  wie ein Streifen am Rand. Auf Bildseiten muss der Streifen
  direkt am Bildrand liegen, an leeres Papier grenzen und ein Fünftel der
  Höhe lang sein, sonst fehlte ein Stück der Abbildung oder es blieben
  weisse Kästen im Schatten. Schwarze Striche im Streifen gehen mit, wenn in den
  Zeilen ringsum kein Wort daneben steht.
- **Abbildungen bis an den Seitenrand** (`abbildungenBisKante`): Bevor der
  Rand gesäubert wird, wachsen die Bildrechtecke bis an die gedruckte
  Bildkante, sonst fehlten ihnen am Rand Streifen und Kästchen. Schluss ist,
  wo eine Linie entlang der Kante zu drei Vierteln Papier zeigt oder glatt
  verläuft (Buchschnitt, Schatten).
- **Dunkle Seiten** (Einband, helle Schrift auf dunklem Grund) werden nicht
  aufgehellt; Tesseract dreht helle Schrift beim Lesen selbst um. Der
  Kontrast wird am dunkelsten und hellsten Farbkanal gestreckt, sonst würde
  einfarbiges Leinen grell. Eine Tafel über fast die ganze Seite ist genauso
  dunkel, hat aber auf mindestens drei Seiten einen hellen Papierrand
  (`papierRahmen`) und wird geweisst wie jede Seite.
- **Schärfe:** feldweise (30 × 30 Punkte auf 600 Punkten Breite), nur in
  Feldern mit Kontrast – Schrift und Konturen, nicht leeres Papier oder
  glatte Farbflächen: Varianz des Laplace-Filters geteilt durch die Varianz
  der Helligkeit. Textseiten zählen das obere Viertel der Felder (Grenze
  3700), Bildseiten das obere Zehntel, also Bildunterschrift und Konturen
  (Grenze 1800). Über die ganze Seite gemittelt galt vorher jede scharfe
  Farbtafel als unscharf und eine verwackelte nie. Stein: Text unscharf
  2967/3156, scharf 4311–5738; Tafel unscharf 519, scharf 3138–4468.
  Bleistiftzeichnungen, Fotos und weiche Lithografien messen aber auch
  scharf nur 690–1540 (Nassau-Band); deshalb warnt eine Bildseite erst
  unter 600, also nur bei grober Unschärfe.
- **Lesbarkeit (Textseiten):** Die Bildschärfe hängt an Schriftgrösse und
  Rauschen; an einem Band mit 748 Handyfotos übersah sie zwei Drittel der
  verwackelten Seiten. Deshalb liest Tesseract nach jeder Aufnahme zwei
  Streifen (28–46 % und 64–82 % der Höhe). Lesbarkeit = mittlere
  Sicherheit der Wörter aus mindestens drei Zeichen mit Buchstaben; der
  schlechtere Streifen zählt, unter 45 ist die Seite unscharf (scharf
  51–90, verwackelt 11–47). Dreht sich das Handy beim Auslösen, ist nur
  der linke oder rechte Teil verwischt, und im Schnitt fällt das nicht auf.
  Deshalb zählt auch jede von vier Spalten für sich (`einseitigUnscharf`):
  unter 50 ab 25 Wörtern oder unter 62 ab 50 Wörtern gilt die Seite als
  unscharf, wenn eine andere Spalte gut liest. Von 528 Seiten eines Bandes
  fand das alle vier so verwackelten Textseiten, ohne Fehlalarm. Haben beide Streifen keine 15 solcher Wörter,
  oder liest sich einer schlecht, wird die ganze Seite gelesen. Eine Seite
  mit wenig Text ist scharf, wenn mindestens fünf Wörter oder Zahlen sicher
  gelesen sind (ab 80) und ein Drittel der gefundenen ausmachen
  (`klarLesbar`): Linien einer Zeichnung und Tabellenzellen drücken sonst den
  Schnitt. Steht die Schrift erst um 90° oder 270° gedreht klar und
  waagrecht da (`querGedruckt`), wird die Seite aufgestellt und dabei nach
  ihren Zeilen gerade gerichtet. Findet die
  Erkennung bei viel Tinte kaum Wörter, ist die Seite unscharf, ausser ihre
  Kanten sind gestochen scharf (Zeichnung). Ohne Schrift fürs Buch versucht eine schlecht
  lesbare Seite auch Fraktur. Nach „Neu zuschneiden“ und dem Neurechnen
  älterer Aufnahmen wird neu gelesen. Textseiten ohne Wert (sehr alte
  Aufnahmen) bekommen auf dem Gerät keine Warnung; sie prüft der Server.
  Am Band fand das neun von zehn unscharfen
  Seiten; Fehlalarme gab es nur auf dicht gesetzten Registerseiten mit
  vielen Abkürzungen.

Gemessen am Buch „Stein: Uniformen der Armeen von Waterloo" (12 Seiten
als Regressionstest, darunter die schwierigen S. 14, 27, 30, 38, 46, 116):
erkannte Wörter 1922 → 3080. S. 46 („Husaren") hat jetzt den ganzen ersten
Absatz mit allen Zahlen, S. 14 liest „der Franzosen einige / Stunden lang".
Sauvola-Binarisierung in Tesseract brachte danach nichts mehr.

## Seiten im Schatten, Einbände

Rückmeldung vom Handy (Gleba, Klosterleben): Gut ging nur eine weisse
Einzelseite. Ein Buch auf dunklem Stoff, die linke Seite im warmen Schatten
(bräunlich), dazu der farbige Einband – daran scheiterten mehrere Schritte,
die alle „Papier ist hell und farblos“ voraussetzten:

- **Buch finden** (`seitenFinden.ts`): Neben dem hellen Papier gibt es den
  „Gegenstand“ – alles in der Bildmitte, was nicht die Farbe der Unterlage
  hat. Einband: Gegenstand statt „Kein Buch erkannt“. Liegt die helle Fläche
  ringsum mitten auf dem Gegenstand, ist sie das Bild auf einem Einband;
  dann gilt der Einband, und heller Tisch, der an ihm hängt, fällt über den
  Farbton weg (`nurEinbandfarbe`). Doppelseite: Der
  Gegenstand, der das Papier enthält, ist das ganze Buch (vorher sass der
  Rahmen mitten im Buch). Einzelseite: Liegt ein Teil der Seite im Schatten,
  wird vom Papier aus bis zur nächsten scharfen Stufe der Helligkeit
  erweitert (ein Schatten verläuft weich, der Bund nicht). Das Buch darf an
  zwei Bildrändern anliegen.
- **Farbstich des Lichts** (`aufbereitung.ts`, `farbstich`): eine glatte
  Fläche durch die Papierfarbe der Felder. Erst nach ihrem Abzug wird
  gefragt, ob etwas farbig ist. Vorher galt die Schattenseite als farbige
  Bildseite (`farbAnteil` 34 %) und wurde nicht geweisst.
- **Finger** (`finger.ts`): Papier im warmen Schatten hat Hautfarbe (Cr 149).
  Vorher wurde einer solchen Seite – und dem Einband – der ganze Rand
  übermalt. Jetzt: Farbstich abziehen, ein Finger muss röter sein als die
  Seite, ein Fleck über mehr als 40 % einer Seitenlänge ist keiner, und auf
  einer Seite mit viel Farbe (Einband, Tafel) bleibt alles, wie es ist.
- **Dunkler Rand** (`randSaeubern`): Die Unterlage rings um das Blatt hängt
  über die Ecken zusammen und fiel deshalb in kein einzelnes Randband – sie
  blieb als schwarzer Rahmen stehen. Jetzt Stelle für Stelle vom Bildrand her.
- **Texterkennung** (`ocr.ts`): Kleiner und grösser gelesen wird erst ab 4 %
  unsicheren Wörtern (mindestens acht) – acht waren auf einer vollen Seite
  der Normalfall, jede Seite wurde dreimal gelesen. Eine Lesung mit merklich
  weniger Wörtern (eine Zeile fehlt) gewinnt nicht mehr.

Geprüft an den vier Bildschirmfotos vom Handy und an einem nachgestellten
Foto (Textseite, schräg, Trapez, Schatten, zwei Daumen): Seite ganz gefunden,
Zeilen gerade, weiss, Daumen weg, 271 von 272 Wörtern richtig gelesen.

## Das PDF

- **Textebene zeilenweise**, in der Reihenfolge, in der Tesseract liest
  (Blöcke, Absätze, Zeilen): je Zeile ein Stück Text mit echten
  Leerzeichen auf der Grundlinie, so breit gezogen wie die Zeile im Bild.
  `pdftotext` und Kopieren liefern ganze Zeilen in richtiger Reihenfolge.
  Trennungen bleiben, wie gedruckt.
- **Schrift Noto Sans**, eingebettet als Teilmenge (`ocr-modelle/`, OFL):
  Auch Zeichen ausserhalb von Windows-1252 lassen sich suchen und kopieren.
- **Eine Seitengrösse** für alle Seiten (Median der Seitenverhältnisse,
  `buchformat.ts`). Fotografierte Seiten kommen oft seitlich gestaucht oder
  gestreckt aus der Aufbereitung (gewölbte Seite zum Bund hin, Zuschnitt bis
  an den Fotorand), der Zuschnitt ist aber vollständig: Der Satzspiegel nimmt
  überall denselben Anteil der Breite ein. Solche Seiten (bis Faktor 1,25
  vom Buchformat) füllen das Format ganz, die Textebene wird mitgezogen; die
  Seitenliste zeigt die Vorschaubilder genauso. Was stärker abweicht (Karte
  zum Ausklappen), steht mittig in eigenem Verhältnis; querformatige Seiten
  bleiben quer, in gleicher Höhe. Ist die Auflösung jeder Seite bekannt (Nachbearbeitung), steht das
  Bild in wahrer Grösse darauf statt aufs Format gezogen, und eine im Buch
  quer gedruckte Tafel bekommt das gedrehte Hochformat.
- **Grösse:** JPEG-Qualität 0,75; die ausgeglichenen Seiten mit weissem
  Papier sind etwa halb so gross wie vorher. Seiten über 2400 Punkte (Fotos
  aus der Kamera-App) werden fürs PDF auf 2400 verkleinert – gut 300 ppi bei
  A5. Ziel: unter 250 KB je Seite.
- **Angaben:** Titel, Autor, Thema, Stichwörter, Sprache `de-DE`, Erzeuger
  „DileHi Quellensammlung", Seitenbeschriftungen nach der Zählung des Buches.
  In der Nachbearbeitung: Autor aus dem Original oder aus einem Titel
  „Autor: Werk“ (bzw. einem Titel aus nur einem Namen), Thema das Werk,
  Stichwörter Epoche, Sprache und „Quellensammlung“. Die Zählung ergibt
  sich aus den erkannten Seitenzahlen (`zaehlungFinden`): Am Anfang oder
  Ende der Seitentexte steht eine Zahl, die zu „PDF-Seite + Versatz“ passt;
  der häufigste Versatz gilt, wenn er klar vorn liegt. Beim Einfügen einer
  Textebene wird nur ergänzt, was das Original nicht hat.
- **Blattangaben:** Das kursive v in „Fol. 31v“ liest die Erkennung oft als
  0. Nennt ein Buch viele Blätter unter 100 und kommt der Fehler mehrfach
  vor, macht der Server aus „Fol. 310“ wieder „Fol. 31v“
  (`blattangabenRichten`), im Suchtext und in der Textebene.

## Texterkennung

Tesseract im Browser, zwei Modelle:

| Schrift | Modell | Herkunft |
| --- | --- | --- |
| Antiqua | `deu` | npm-Paket `@tesseract.js-data/deu` |
| Fraktur | `frak2021` | UB Mannheim, liegt in `ocr-modelle/` |

Fürs Glätten kommen `uvdoc.onnx` (aus `ocr-modelle/`) und der Rechenkern von
onnxruntime-web dazu; Herkunft und Lizenzen in `ocr-modelle/README.md`.

Dazu **Latein, Französisch und Englisch** (`lat`, `fra`, `eng` aus
`@tesseract.js-data/…`) und die Mischung **Latein + Französisch** – für
Quelleneditionen wie Canivez (*Statuta capitulorum generalium ordinis
Cisterciensis*: lateinische Statuten, französische Einleitung und
Anmerkungen). Das richtige Wörterbuch zählt vor allem bei Akzenten und
abgenutztem Druck: Eine französische Probeseite las das deutsche Modell zu
81 % richtig, das französische zu 100 %.

*Schrift und Sprache: Automatisch* lässt Antiqua und Fraktur die erste Seite
lesen; das sicherere gilt (Fraktur nur mit fünf Punkten Vorsprung). Bei
Antiqua verrät der gelesene Text die Sprache – an den häufigen kleinen
Wörtern (der/und, et/ad/qui, le/les/des, the/of/and); ist es nicht Deutsch,
liest das passende Modell die Seite noch einmal. Liegen Latein und
Französisch beide bei mindestens einem Viertel, gilt die Mischung. Die Wahl
gilt dann für das ganze Buch; wer umstellt, lässt alle Seiten neu lesen.
Dasselbe gilt in „Quellen nachbearbeiten“.

Handschriften liest Tesseract nicht (dafür bräuchte es ein eigenes
Handschriftenmodell, etwa Kraken mit CATMuS Medieval); die Nachbearbeitung
erkennt sie an der geringen Sicherheit und lässt sie aus.

**Text auf dem Server** (Handy und Rechner gleich): Der Scanner liest nur
die ersten 16 Seiten – genug für Titel und Autor –, legt aber keinen Text
ins PDF. Baut der Server das PDF eines abgegebenen Buches, merkt er es in
`source_text_jobs` vor, und
„Quellen nachbearbeiten“ (Modus `auftraege`, angestossen gleich nach dem
Hochladen, sonst alle Viertelstunde) liest alle Seiten mit demselben
Werkzeug, setzt eine Textebene ins PDF (die Bilder bleiben), legt den
Suchtext und das Markdown ab. Scheitert das Lesen, versucht es der Lauf
erst am nächsten Tag wieder (`tried_at`). Ein Scan im Posteingang wartet,
bis er einer Quelle zugeordnet ist.

Dabei prüft der Server jede Seite: Lesbarkeit wie in der App (Mittel der
Sicherheit über Wörter aus mindestens drei Zeichen), je Seitenhälfte, die
schlechtere zählt; unter 45 ist sie unscharf. Wie in der App zählt auch
jede Spalte für sich (`einseitigUnscharf`). Findet er auf einer Seite mit
deutlichen Zeilen und viel Tinte kaum Wörter oder nur wenige unsichere
Bruchstücke, ebenfalls. Liest sich eine
Seite nur kopfüber, dreht der Server sie im PDF selbst um (`/Rotate`, das
Bild bleibt, wie es ist) und legt den Text passend darauf. Die unscharfen Seiten kommen in
`source_page_checks`, und die Quelle zeigt sie: „Neu fotografieren: S. 257,
362 unscharf“ mit *Jetzt fotografieren* (öffnet den Scanner zum Ersetzen
dieser Seiten, wie unten) und *Ausblenden* (etwa bei einem Fehlalarm auf
einem dicht gesetzten Register). Sind die Seiten ersetzt, prüft der Server
die neuen und nimmt sie aus der Liste.

Die ersten Seiten liest die App im Hintergrund, während weiter gescannt
wird – am Rechner gut zwei Sekunden je Seite, am Handy länger. Seiten schmaler als 2400 Punkte
werden für die Erkennung vergrössert; Tesseract liest am besten, wenn ein
kleiner Buchstabe gut 20 Punkte hoch ist.

Alle Dateien der Erkennung kommen vom eigenen Webspace (`/ocr/`, gefüllt
von `scripts/ocr-dateien.mjs` vor `dev` und `build`). Tesseract.js lädt sie
sonst von jsDelivr – jeder Scan meldete dann einem Dritten die Adresse des
Mitglieds.

Der Text wird gespeichert, wie er erkannt wurde, **mit langem ſ** – für
Zitate; in der Datenbank mit zusammengeführten Trennungen, damit „wurde"
auch das gedruckte „wur-⏎de" findet. Gesucht wird mit rundem s: „Gehorsam"
findet „Gehorſam". In der Textebene des PDF steht ebenfalls rundes s, damit
die Suche im PDF-Leser dasselbe findet.

Der gelesene Text merkt sich, zu welchem Bild er gehört: Wird eine Seite
gedreht oder ersetzt, während sie gelesen wird, wird das alte Ergebnis
verworfen und neu gelesen.

Erkannter Text ist ein Entwurf. Für den geprüften Wortlaut auf einer
Belegkarte bleibt der Blick auf das Seitenbild Pflicht.

## Vorhandene Quellen nachbearbeiten

Was beim Scannen greift, gilt auch für die Quellen, die schon in der
Sammlung liegen: GitHub-Action **„Quellen nachbearbeiten“**
(`.github/workflows/quellen.yml`, Skript `scripts/quellen-nachbearbeiten.ts`,
Edge Function `quellen-werkstatt`). Starten unter Actions → Quellen
nachbearbeiten → Run workflow.

- **pruefen:** nur nachsehen und berichten – je PDF, wie viele Seiten
  schon Text haben und wie viele Scans sind. Schreibt nichts.
- **text (Stufe 1):** jede Quelle durchsuchbar machen, ohne die Datei
  anzufassen. Seiten, die am Rechner entstanden sind, behalten ihren Text.
  Scan-Seiten (ein grosses Bild füllt die Seite) werden mit 300 dpi
  gerendert, wie ein Scan aufbereitet (Beleuchtung, Lage, Schräglage) und
  gelesen – Antiqua oder Fraktur entscheidet die Mehrheit der ersten drei
  Seiten mit Text (Sicherheit mal echte Wörter), die Sprache der Text
  selbst; steht eine Seite auf dem Kopf, wird sie gedreht gelesen. Hatte
  das PDF schon eine Textebene, gilt die bessere Lesung (`besserAlsAlt`:
  Anteil echter Wörter, bei gleichem Anteil die Menge). Der Text kommt in
  die Suche (`source_pages`).
  Liest eine Seite unter 70 % sicher, versucht es auch die andere deutsche
  Schrift. Besser ist sie, wenn sie sicherer liest und mehr echte Wörter
  findet; gelingt das auf drei Textseiten in Folge, gilt sie für den Rest
  des Buchs (`schriftwahl.ts`). Bildseiten und fast leere Seiten zählen dabei
  nicht mit.
- **auftraege mit „neu“ und genannten Quellen:** ein Buch aus dem Scanner
  noch einmal ganz lesen. Textebene, Suchtext, Markdown und die Hinweise
  „neu fotografieren“ werden ersetzt; die Bilder bleiben.

**Regeln für die Textebene im PDF** (aus der Prüfung einer Stichprobe):

1. **Nie stapeln.** Bekommt eine Seite unsere Textebene, kommt eine alte
   darunter weg (Textblöcke fremder Schriften; Bilder bleiben). Seiten mit
   fragwürdiger alter Erkennung (unter 75 % wortartig) werden mitgelesen
   und ersetzt, wenn unsere Lesung besser ist. Becker/Hefner 06 hatte die
   Fraktur-Erkennung von archive.org und unsere übereinander.
2. **Sprache und Schrift pro Werk erkennen**, nie aus dem Ordner; /Lang aus
   Stichproben über das ganze Werk (Canivez: deutsche Einleitung, Latein).
3. **Saubere Angaben:** Titel ohne „.pdf“ und als Unicode (kaputt kodierte
   wie „GerÃ¤thschaften“ werden repariert), /Lang auch bei übernommenen
   Ebenen, keine leeren Seitenlabels.

Gewölbte Handyfotos ohne Glätten („Klosterleben im Mittelalter“) liest
auch die beste Erkennung schlecht: neu und flach mit der App fotografieren.

- **aufraeumen:** von uns bearbeitete PDFs nach diesen Regeln nachbessern,
  ohne neue Erkennung (alte Ebene unter unserer entfernen, Angaben
  reparieren). *aufraeumen-probe* legt die Ergebnisse nur als Artefakt ab.

- **Stufe 2 wählt den Weg je PDF:** Handyfotos (JPEG, über 120 KB je
  Seite, nur Scan-Seiten) werden *neu gebaut* – aufbereitet und als JPEG
  werden sie besser und kleiner. Alles andere, vor allem Schwarzweiss-Scans
  (CCITT, JBIG2, wenige KB je Seite), bekommt nur eine **Textebene** auf die
  Seiten, die noch keinen Text haben; die Bilder bleiben unverändert, die
  Datei wächst nur um Schrift und Text. Diese Seiten werden ohne Drehen und
  Geraderichten gelesen, damit die Wörter auf dem Original liegen. Beim
  Neubau wird eine um 90° gedrehte Seite auch ungedreht gelesen; ungedreht
  gilt nur, wenn es dabei mindestens so viele echte Wörter gibt **und**
  diese waagrecht liegen – Tesseract liest Quertext auch ungedreht, dann
  aber Buchstabe für Buchstabe senkrecht (Stein S. 27). Eine Zeichnung mit
  senkrechten Messern (Schleswig S. 30) bleibt so aufrecht, eine im Buch
  quer gedruckte Tafel mit senkrechter Unterschrift (S. 29) wird gedreht.
  Bevor eine Seite als unscharf gilt, wird sie auch um 90° und 270° gedreht
  gelesen: Quer gedruckte Tabellen lesen sich aufrecht wie verwackelt.
  Liest sie sich quer klar, bekommt sie eine quer liegende Textebene, die
  Seite selbst bleibt, wie sie im Buch steht. Bei Tafeln,
  auf denen kaum ein klares Wort steht (`kaumAufrechterText`), sucht
  `tafelLesen` die Unterschrift eigens: aufrecht, um 90° und um 270°
  gedreht, Zeile für Zeile irgendwo im Bild statt nach Textspalten, und
  jeweils auch verkleinert, weil das Druckraster sonst manchmal stört. Es gilt
  die Lage mit den meisten klaren Wörtern (`unterschriftIn`), mindestens
  drei; falsch herum findet die Erkennung auf Tafeln höchstens eines. In
  den Text kommen nur die klaren Zeilen, nicht der Zeichenmüll aus dem
  Bild. Ganzseitige Bilder meldet
  der Server nie als unscharf: Aus Fenstern und Schraffuren liest die
  Erkennung nur Bruchstücke, ihre Schärfe hat schon das Gerät gemessen. Der
  erste Probelauf hatte alles neu gebaut: IR87 wurde von 15 auf 208 MB,
  Knötel von 31 auf 190 MB grösser – ersetzt wurde zum Glück nichts.
- **probe (Stufe 2 zum Ansehen):** Für reine Scans (jede Seite ein grosses
  Bild – gemischte PDFs bleiben, sonst würden am Rechner gesetzte Seiten zu
  Bildern) ein neues PDF bauen: aufbereitete Seiten, Textebene je Zeile,
  eine Seitengrösse, nicht feiner als das Bild im Original. Nur als
  Artefakt `quellen-neu` (14 Tage), nichts wird ersetzt.
- **verbessern (Stufe 2):** dasselbe, und ist das neue PDF besser
  (mindestens so viel echter Text, höchstens 5 % grösser), ersetzt es die
  Datei in SharePoint – dieselbe Datei, neue Fassung; die alte bleibt im
  Versionsverlauf (SharePoint: Datei → Versionsverlauf → Wiederherstellen).
  Der Text in der Suche wird mit ersetzt.
- **weg = textebene** (zu *probe*/*verbessern*): auch Handyfotos nicht neu
  bauen, nur die Textebene ergänzen – für PDFs, deren Neubau grösser würde
  (Cowgill, Medieval Horse, Schwabenspiegel …: vorher ohne jeden Text im
  PDF). Beim Ergänzen einer Textebene bricht ein Buch nicht mehr nach 12
  unsicheren Seiten als „nicht lesbar“ ab: Die Seiten ohne Text sind dort
  oft Tafeln und Titelblätter; schlechte Einzelseiten fallen einzeln weg,
  der Zeichensalat-Test bleibt.
- **austauschen:** einzelne Seiten einer Quelle ersetzen, etwa unscharf
  fotografierte. Für Mitglieder geht das ohne GitHub (siehe *Seiten neu
  fotografieren* unten); von Hand: die Seiten mit der App als kleinen Scan aufnehmen und in
  den **Posteingang** hochladen; dann den Lauf mit *quellen* (genau eine
  Quelle), *seiten* (die PDF-Seiten des Buches in der Reihenfolge des
  Scans, etwa `26,38,72`) und *eingang* (Name der Datei; leer = die
  neueste) starten. Jede Seite wird aufbereitet, gelesen und in der Grösse
  der alten Seite eingesetzt; die übrigen Seiten, Seitenbeschriftung und
  Angaben bleiben, der Text der Seiten kommt in die Suche. Die alte Fassung
  bleibt im Versionsverlauf. Mit *austauschen-probe* nur als Artefakt zum
  Ansehen. Danach kann das PDF im Posteingang gelöscht werden.
  Gelesen wird in der echten Grösse des Fotos (nicht hochgerechnet), und
  hat eine Seite unsichere Wörter, zusätzlich ×0,8 und ×1,2 – die Lesung
  mit den wenigsten unsicheren Wörtern gilt (Stein S. 26). Die Bilder der
  herausgenommenen Seiten fallen aus der Datei.
- **angaben:** Titel, Autor, Jahr, Thema und Seitenbeschriftung ins PDF
  genau einer Quelle schreiben, ohne die Seiten anzufassen. *angaben* etwa
  `titel=Napoleons Verbündete in Deutschland, Band 2: Nassau und
  Oldenburg; autor=Otto von Pivka; jahr=1979; zaehlung=auto`. Mit
  `zaehlung=auto` wird die Zählung aus den gedruckten Seitenzahlen
  bestimmt, auch in Abschnitten: eingeschobene Bildtafeln heissen
  „Tafel 1, 2 …“, danach geht die Zählung weiter. `zaehlung=5:1` heisst
  „PDF-Seite 5 ist Seite 1“. Neue Fassung, die alte bleibt im
  Versionsverlauf.
- **zurueck:** für die unter *quellen* genannten Quellen die letzte Fassung
  vor dem Zeitpunkt *vor* wieder zur aktuellen machen (SharePoint legt dafür
  eine neue Fassung an, nichts geht verloren). So wurden Stein, Pivka und
  drei weitere zurückgeholt, nachdem im ersten Neubau farbige Tafeln grau
  geworden waren.

Am Stein-Auszug: 7,5 MB → 3,5 MB, echte Wörter im PDF 1506 → 2677.

Quellen mit Text in der Suche werden übersprungen (ausser mit *neu*); ein
abgebrochener Lauf macht beim nächsten Mal dort weiter. *grenze* begrenzt
die Zahl der Quellen je Lauf, *quellen* wählt einzelne aus. Der Bericht
(Seiten, aus dem PDF, gelesen, leer, unsicher, Wörter, Schrift, Dauer) steht
in der Zusammenfassung des Laufs und als Artefakt `quellen-bericht`.

Einzurichten: das Secret `QUELLEN_TOKEN`, **derselbe Wert** in GitHub
(Settings → Secrets and variables → Actions) und bei Supabase (Edge
Functions → Secrets). Ein eigenes Geheimnis, nicht das der Sicherung.

Am Stein-Buch (12 Seiten): alle als Scans erkannt und neu gelesen, 2948
Wörter, S. 14 vollständig, die quer liegende S. 27 aufrecht; ein am
Rechner erstelltes PDF behält seinen Text, ohne gelesen zu werden.

## Kleine Fassung fürs Handy

Ein Buch mit 700 Seiten hat rund 500 MB; am Handy lädt das schlecht. Der Lauf
„Quellen nachbearbeiten“ legt deshalb zu jedem PDF ab 40 MB eine kleinere
Fassung daneben (`Quellensammlung/Lesefassungen`, Tabelle
`source_reading_copies`). **Das Original bleibt unverändert.**

- Nur die Bilder werden kleiner gerechnet (`lesefassung.ts`: längste Seite
  1600 Punkte, JPEG 60). Textebene, Drehung, Seitenzahlen und Angaben
  bleiben. Vor dem Hochladen prüft das Skript, dass Seitenzahl und Text
  gleich sind.
- Eigene Scans kommen so auf rund ein Drittel. Wird die Datei nicht
  mindestens 40 % kleiner (Schwarzweiss-Scans sind es meist nicht), gibt es
  keine; auch das ist vermerkt, damit der Lauf es nicht jedes Mal versucht.
- `of_size` ist die Grösse des Originals. Sind Seiten ersetzt oder ist die
  Datei sonst neu, passt sie nicht mehr: Die App nimmt das Original, und der
  nächste Lauf baut die kleine Fassung neu.
- Im Lauf alle Viertelstunde höchstens drei; alle auf einmal mit dem Modus
  **lesefassungen**. Ein Fehler steht in `error`, neuer Versuch nach 7 Tagen.
- **In Teilen:** Neben der kleinen Fassung liegt das Buch noch einmal in
  Stücken unter 9 MB (`Quellensammlung/In Teilen/<Titel>`, `pdfTeile.ts`),
  geteilt an vollen Zehnern der PDF-Seiten. Programme wie Claude öffnen über
  SharePoint nur Dateien bis 10 MB. Geteilt wird die kleine Fassung, wo es
  keine gibt das Original. `parts_of_size` gilt wie `of_size`.
- Ghostscript wäre einfacher, zerstört aber unsere Textebene (die Suche im
  PDF findet danach nichts mehr).

## Seiten neu fotografieren

Ist eine Seite einer Quelle schlecht (unscharf, Finger, abgeschnitten),
fotografiert man sie neu – ohne GitHub und ohne Kennungen:

1. In der Quellensammlung die **Vorschau** der Quelle öffnen. Unter dem
   PDF steht „Seite schlecht? PDF-Seite [ ] **Neu fotografieren**“ – für
   den, der die Quelle angelegt hat, und die Dateiablage-Verwaltung (wie
   Umbenennen; die Datenbank prüft das beim Auftrag). Die
   Nummer ist die der Vorschau (PDF-Seite), nicht die gedruckte; aus einer
   Fundstelle der Volltextsuche ist sie schon eingetragen. Mehrere Seiten
   gehen auch: `26, 38` oder `26-27`.
2. Der Scanner öffnet sich mit dem Auftrag („Jetzt Seite 26 fotografieren,
   1 von 2“). Doppelseite ist nur eingeschaltet, wenn die Seiten paarweise
   nebeneinander liegen. Ziel, Titel und Texterkennung gibt es hier nicht;
   den Text liest der Server beim Einsetzen. Am Handy schliesst sich die
   Kamera, sobald alle Seiten da sind.
3. **Seiten ersetzen** lädt die Fotos als kleines PDF in den Posteingang
   (der Eingangskorb zeigt es nicht) und trägt den Auftrag in
   `source_page_jobs` ein. Passt die Zahl der Fotos nicht, bleibt der
   Knopf aus und ein Hinweis sagt, was fehlt oder zu viel ist.
4. Die App stösst „Quellen nachbearbeiten“ gleich an (Edge Function
   `quellen-anstossen`, Modus `auftraege`); der Zeitplan alle
   Viertelstunde ist nur der Rückhalt, denn GitHub startet geplante Läufe
   oft Stunden zu spät. Der Lauf setzt die Seiten ein wie *austauschen*, löscht das
   PDF im Posteingang und den Auftrag. An der Quelle steht bis dahin
   „Seite 26 wird gerade ersetzt“. Scheitert es (etwa: die Seite gibt es
   im PDF nicht), steht der Grund an der Quelle, und der Lauf versucht es
   nicht noch einmal; wer bestellt hat, kann den Hinweis ausblenden.

Liegt im Scanner noch ein anderes, nicht hochgeladenes Buch, fragt er
zuerst, ob das fertig gemacht oder verworfen werden soll.

## Volltextsuche

Die Suche der Quellensammlung zeigt unter den Titeln **„Im Text der
Quellen"**: je Quelle die Fundseiten mit Ausschnitt, über alle Epochen.
Ein Klick öffnet die Vorschau; die Seite steht im Titel (die Vorschau von
SharePoint springt nicht von selbst dorthin).

Datenbank: Tabelle `source_pages` (Text je Seite), `source_text_save()`
zum Ablegen, `source_text_search()` zum Suchen
(Migration `20261119100000_quelltext.sql`). Der Text hängt an der **Datei**
(Kennung in SharePoint), nicht an der Quelle: Ein Scan im Posteingang hat
noch keine Quelle, sein Text liegt trotzdem bereit und gehört ab dem
Zuordnen im Eingangskorb zur Quelle. Wird die Quelle gelöscht, geht ihr
Text mit. Der Server schreibt neuen Text in Paketen von höchstens 50 Seiten
über den alten (`_shared/suchtext.ts`): Nach 8 Sekunden bricht die Datenbank
eine Anfrage ab, und der alte Text bleibt stehen, bis der neue da ist.

## Zwischenspeicher

Jede Aufnahme liegt sofort im Browser (IndexedDB), bis das Buch an den
Server gegeben ist. Ein Absturz, ein gesperrtes Handy oder ein geschlossener Reiter kosten
also nichts; beim nächsten Öffnen von *Scannen* geht es weiter. Der Scanner
bittet den Browser, diesen Speicher nicht von sich aus zu leeren. Nimmt er
nichts mehr an oder scheitert die Verarbeitung, steht das auch über dem
Kamerabild. Solange die Kamera im Vollbild läuft, bleibt der Bildschirm an;
nach einem Anruf oder einer anderen App öffnet sie sich von selbst wieder.
Stürzt die Bildverarbeitung ab, beginnt sie neu und rechnet die Aufnahme
noch einmal. Scheitert
das Hochladen auf halbem Weg, merkt sich die Seite, was schon geschafft ist,
und lädt beim zweiten Versuch nicht noch einmal hoch.

Wird die Bildverarbeitung besser (`VERARBEITUNG_STAND` in
`verarbeitungKern.ts`), rechnet der Scanner ältere Aufnahmen von selbst aus
ihrem Foto neu – eine nach der anderen, nur wenn gerade keine neue Aufnahme
wartet, am Handy nicht bei offener Kamera. Die Seiten behalten ihre Kennung
und ihren gelesenen Text; eine von Hand gedrehte Seite bleibt, wie sie ist,
ausser die neue Fassung stellt sich als quer gedruckte Tabelle selbst auf. Nach
dem Drehen von Hand wird die Schärfe neu geprüft.
Über der Seitenliste steht, wie viele Aufnahmen noch offen sind.
So lange wartet auch der Knopf „Fertig“: Der Server nähme sonst die alten
Bilder. Schneidet der neue Stand eine Aufnahme anders zu und wird die Seite
dabei geschlossen, holt der Scanner es beim nächsten Öffnen nach.

Ein Buch mit 200 Doppelseiten aus einer 4K-Kamera braucht im Browser grob
300–500 MB. Das schaffen Rechner und aktuelle Handys; bei sehr dicken
Büchern lieber in Bänden scannen.

## Sicherung in SharePoint, Buch fortsetzen

Jede Aufnahme geht zusätzlich gleich nach SharePoint, in den Ordner
`Scanner/<Kennung>`: das Originalfoto (`<rohId>.jpg`), die fertigen Seiten
(`<bildId>.jpg`), der gelesene Text (`t-<seitenId>.json`) und zuletzt der
Stand der Sitzung (`sitzung.json`). Das läuft im Hintergrund, drei Dateien
zugleich; ohne Netz versucht es die Sicherung alle 30 Sekunden
wieder. Unter der Seitenzahl steht, ob alles oben ist. Am Handy geht das
über mobile Daten, wenn kein WLAN da ist.

- Welche Bücher offen sind, steht in der Tabelle `scan_projects`
  (Titel, Seitenzahl, Gerät, letzte Änderung). Jeder sieht nur seine eigenen.
- Öffnet man *Scannen* auf einem Gerät ohne angefangenes Buch, stehen dort
  die **angefangenen Bücher** mit „Weitermachen“. Geholt werden der Stand,
  die Seiten und der Text; die Originalfotos erst, wenn eine Seite neu
  zugeschnitten wird. Fehlt eine Seite hier (das andere Gerät lud sie beim
  Fortsetzen noch hoch), holen Vorschau und Texterkennung sie nach.
- **Handy und Rechner zugleich:** Beide können am selben Buch arbeiten. Vor
  jedem Sichern des Standes und solange die Seite offen ist jede Minute sieht
  das Gerät nach, ob der Eintrag in `scan_projects` noch sein eigener ist
  (`updated_at`). Ist er es nicht, holt es den Stand des anderen und führt
  beide zusammen (`zusammenfuehren.ts`), verglichen mit dem letzten
  gemeinsamen Stand:
  - Neue Aufnahmen beider Geräte bleiben; haben beide hinten angehängt,
    stehen die schon gesicherten zuerst.
  - Weg ist nur, was jemand gelöscht oder ersetzt hat (`geloescht` in der
    Sitzung). Fehlt eine Aufnahme aus einem anderen Grund, kommt sie zurück.
  - Je Aufnahme und je Angabe gilt, wer sie geändert hat. Haben es beide, geht
    ein Zuschnitt von Hand dem neu Gerechneten vor.
  - Den Eintrag ändert ein Gerät nur, wenn noch der Zeitpunkt darin steht, den
    es gelesen hat. Sichern beide im selben Augenblick, führt das zweite noch
    einmal zusammen.
- Ist das Buch fertig oder auf dem anderen Gerät verworfen, sagt die Seite es
  und bietet an, die Seiten hier zu entfernen oder neu zu sichern.
- Beim Holen bleibt der bisherige Stand liegen, bis der neue vollständig da
  ist; bricht das Netz ab, ist nichts verloren.
- Die Bewegung des Rahmens in der Kamera (Zuschnitt der nächsten Aufnahme)
  allein lädt nichts hoch.
- Hat der Server das PDF gebaut und eingetragen oder wird das Buch
  verworfen, verschwinden Ordner und Eintrag. Ein abgegebenes Buch steht
  bis dahin unter *Angefangene Bücher* mit „Der Server macht das PDF“. Der
  Ordner `Scanner` erscheint nicht im Eingangskorb.
- Für die Fehlersuche liegen dort die Originalfotos so, wie die Kamera sie
  geliefert hat.

Edge Function `sharepoint-files`, Aktionen `scan-hochladen`, `scan-dateien`,
`scan-loeschen` (nur für eigene Bücher); den Auftrag „PDF bauen“ arbeitet
`quellen-werkstatt` ab (`buecher`, `buch-dateien`, `buch-hochladen`,
`buch-hochgeladen`, `buch-fertig`, `buch-fehler`). Der Nutzer darf in
`scan_projects` nur Titel, Seitenzahl, Gerät und den Auftrag schreiben,
nie die Datei des PDFs. Code in `src/lib/scan/sicherung.ts`
und `src/daten/scanBuecher.ts`.

## Aufbau für gute Ergebnisse

- **Kamera senkrecht über dem Buch**, nicht schräg vom Monitor: Das Buch
  soll das Bild füllen. In 4K sind das bei einer Doppelseite gut 200 dpi.
- **Dunkle Unterlage**, gleichmässiges Licht ohne Spiegelung. Ein weisser
  Tisch mit Licht von hinten überstrahlt die Seiten.
- **Schärfe festhalten** (wenn die Kamera es anbietet), sonst springt der
  Autofokus beim Umblättern. Geht es im Browser nicht, bei Logitech in
  Logi Tune feststellen.
- Unter der Vorschau steht, welche Auflösung die Kamera wirklich liefert.

## Code

`src/pages/intern/Scannen.tsx`, `src/components/scan/`, `src/lib/scan/`
(Geometrie, Rand finden, Glätten, Finger, Aufbereitung, Prüfung, Ordner,
Auslöser, Texterkennung, PDF, Zwischenspeicher, Abschluss),
Tests in `src/test/scanGeometrie.test.ts`, `src/test/scanPdf.test.ts`,
`src/test/quelltext.test.ts`, `src/test/scanOrdner.test.ts`,
`src/test/scanFinger.test.ts`, `src/test/scanRand.test.ts`,
`src/test/scanDrehen.test.ts`, `src/test/scanLage.test.ts`, `src/test/scanErsetzen.test.ts`,
`src/test/scanBuchblock.test.ts`,
`src/test/scanAufbereitung.test.ts`, `src/test/scanText.test.ts`,
`src/test/scanSicherung.test.ts`, `src/test/scanZusammenfuehren.test.ts`,
`src/test/scanVerarbeitung.test.ts`, `src/test/lesefassung.test.ts`.

## Später

- Ausschnitte aus einer Seite an eine Belegkarte der Wissensbibliothek
  (`bilder/<quellen-id>/sNNN_aN.jpg`).
- Vorhandene PDFs nachträglich durchsuchbar machen: Text aus PDFs lesen, die
  schon eine Textebene haben, und Scans ohne Text im Browser erkennen lassen.
