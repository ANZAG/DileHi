# Wissensbibliothek – Standard

Die Wissensbibliothek ist das Nachschlagewerk eines Vereins für seine
Rechercheergebnisse. Sie liegt im Mitgliederbereich (`/intern/bibliothek`) und
richtet sich an zwei Gruppen: an Einsteiger, die einen erzählenden Leitfaden
lesen, und an Erfahrene, die auf einer Veranstaltung in wenigen Minuten einen
Beleg zeigen wollen. Beim Nachschlagen sind weder Bücher noch Dateiordner zur
Hand. Deshalb stehen Fundstelle, geprüfter Wortlaut und Seitenbild in der
Bibliothek selbst.

Diese Datei ist der Standard für Aufbau, Dateiformat und Einpflegen. Ändert
sich der Standard, wird er hier geändert.

## 1 Aufbau

| Bereich | Inhalt | Stand |
|---|---|---|
| Start | Suche über alles (Themenseiten zuerst) mit „Häufig gesucht“, drei Einstiege (nachsehen, Darstellung erkunden, Ausrüstung prüfen), Darstellungen mit Bild, offene Fragen, zuletzt ergänzte Karten, die drei Belegstufen | da |
| Darstellungen | je Darstellung zehn Kapitel mit Themenseiten; als Kapitelbuch; daneben die Ansichten Belege (Karten nach Sachbereich), Bildtafeln, Quellen, Was wir noch nicht wissen; Schalter „Ich stelle dar“ und Prüfliste je Rolle | da |
| Quellen | gemeinsames Register aller Werke, Archivalien und Bildtafeln, filterbar nach Darstellung und Rechtsstatus | da |
| Methode | freie Seiten (`seiten/*.md`): Belegstufen, Zitierstandard, Prüfregeln, Rechte | da, Inhalt fehlt noch |
| Begriffe | gemeinsames Glossar mit Namensfallen | später |
| Leitfaden als PDF, Am Lagerplatz | je Darstellung | später |

### Zwei Schichten je Darstellung

1. **Themenseiten** sind die Navigation und der Lesetext. Wer etwas sucht,
   landet zuerst hier. Jede Seite trennt Quellen, Befund und unsere
   Darstellung.
2. **Belege** sind Belegkarten (eine Aussage, Fundstelle, Seitenbild) und
   Bildtafeln. Die Themenseite verweist auf sie; jede Karte zeigt umgekehrt,
   zu welchen Themenseiten sie gehört.

### Die zehn Kapitel

Nummer und Name sind in allen Darstellungen gleich, damit sich alle Bände auf
dieselbe Weise lesen. Was das Kapitel in der einzelnen Darstellung enthält, sagt
der Satz `text` in `kapitel`, nicht der Name.

| Nr. | Kapitel | Beispiel Pi 21 |
|---|---|---|
| 1 | Region | Nassau 1916/17, Garnison, Heimatfront |
| 2 | Zeitgeist | Kriegswinter, Versorgung, Stimmung |
| 3 | Weg in die Rolle | Wehrpflicht, Ausbildung, Ersatzweg |
| 4 | Rollen und Ränge | Dienstgrade, Funktionen, Abzeichen |
| 5 | Gliederung | Armee bis Kompanie, mit Gliederungsbaum |
| 6 | Sonderformen | Ersatz-, Reserve-, Landwehr-, Festungspioniere |
| 7 | Eigenheiten | Pioniere gegen Infanterie |
| 8 | Kleidung und Ausrüstung | je Stück, von Kopf bis Fuß; hier greift der Rollenfilter |
| 9 | Dienst und Alltag | Stellungsbau, Lager, Verpflegung |
| 10 | Nebeninfos | häufige Irrtümer, Namensfallen, kleines Wörterbuch |

### Die neun Sachbereiche der Karten

Sie sind nicht mehr der Einstieg, bleiben aber als Feld und Filter (Reiter
„Belege“). Sie haben in jeder Darstellung dieselbe Nummer und denselben Namen
(`bereiche`).

| Nr. | Bereich |
|---|---|
| 1 | Rahmen: wer, wann, wo |
| 2 | Personen und Rollen |
| 3 | Kleidung |
| 4 | Ausrüstung, Gerät, Waffen |
| 5 | Tätigkeit |
| 6 | Alltag |
| 7 | Ordnung und Umgang |
| 8 | Begriffe und Fallen |
| 9 | Darstellung |

## 2 Wo was liegt

**Gepflegt wird ein Ordner in SharePoint.** Er liegt auf einer
SharePoint-Website des Vereins – auf einer eigenen oder auf der der
Quellensammlung – und ist auf die Rechner der Pflegenden synchronisiert. Karten schreiben, Ausschnitte
ablegen, Quellen eintragen: alles im Explorer, wie bei jedem anderen Ordner.
SharePoint führt dabei einen Versionsverlauf je Datei.

**„Aus SharePoint einlesen" bringt ihn in die Bibliothek.**

- **Texte** (Kopfdaten und Text der Markdown-Dateien) kommen in die Datenbank
  des Vereins, Tabellen `library_*`. Dort laufen Suche, Rechte und Verlauf
  (`library_history`, mit altem und neuem Stand; unverändertes Einlesen
  hinterlässt nichts).
- **Bilder bleiben in SharePoint**, bis auf kleine Vorschaubilder. Die Datenbank merkt sich nur, welche Datei
  zu welchem Bildpfad gehört (`library_images`). Angezeigt werden sie über
  Adressen, die die Edge Function `library-files` ausstellt und die nur kurz
  gelten. Die ganze Datei lädt erst, wer ein Bild öffnet.
- **Vorschaubilder** (800 px, WebP) sind Kopien in der nicht öffentlichen
  Ablage `library-previews` bei Supabase. Die GitHub-Action „Vorschaubilder der
  Bibliothek“ legt sie nach dem Einlesen zu neuen und geänderten Bildern an
  (notfalls beim nächsten geplanten Lauf) und löscht überflüssige; bis dahin zeigt die Seite die Vorschau von SharePoint. Adressen
  stellt `library-files` nach derselben Prüfung der Rechte aus. Sie gelten
  höchstens einen Tag und werden so lange wiederverwendet, damit der Browser
  ein Bild nicht zweimal lädt. In der Sicherung fehlen die Kopien, sie
  entstehen neu. Wo sie liegen, steht nur in `_shared/vorschaubilder.ts`.
- **3D-Modelle** bleiben ebenso in SharePoint und stehen auch in
  `library_images`. Ihre Datei reicht `library-files` selbst durch, erst wenn
  jemand das Modell öffnet und nach derselben Prüfung der Rechte.
- **Nichts davon steht im Repository oder im Build.** Was im Build steckt,
  liegt ohne Anmeldung auf dem Webspace und ist per Adresse abrufbar, auch
  wenn die Seite in der App hinter dem Login liegt.

Lesen darf, wer das Recht `library.read` hat (bei der Einrichtung alle
Rollen). Pflegen darf, wer `library.manage` hat (bei der Einrichtung die
Leitung). Die Edge Function gibt Bildadressen nur heraus, wenn die Person die
Bibliothek lesen darf, und nur für Dateien, die im Ordner der Bibliothek
liegen.

## 3 Der Ordner

```
Bibliothek/                         Name frei wählbar, eingetragen unter Pflege → Ablage
  darstellungen/<Kürzel>.md         eine Datei je Darstellung
  seiten/<name>.md                  freie Seiten; „start" erscheint auf der Startseite
  quellen/<quellen-id>.md           Quellenregister, gemeinsam für alle Darstellungen
  themen/<Kürzel>/<id>.md           Themenseiten
  karten/<Kürzel>/<Kürzel>-NNNN.md  Belegkarten
  kapitel/<Kürzel>/<Kürzel>-kapitel-N.md
                                    ausgearbeitete Kapitel; 0 ist der Einstieg in den Band
  bilder/<quellen-id>/sNNN.jpg      Seitenbild (ganze Seite oder Doppelseite)
  bilder/<quellen-id>/sNNN_aN.jpg   Zeigebild (Ausschnitt, Stelle rot markiert)
  bilder/<Kürzel>/<Kürzel>-Tnn.md   Bildtafel mit den fünf Angaben
  bilder/<Kürzel>/Tnn.jpg           Bild der Tafel, Ausschnitte als Tnn_aN.jpg
  bilder/<Kürzel>/Tnn_mN.glb        3D-Modell zur Tafel, Fassungen durchgezählt
  _arbeit/<Kürzel>/                 Arbeitsstände, Aufträge, Teil-PDFs, alte Fassungen;
                                    übergangen wie alles, was mit _ beginnt
  _themen_entwurf/<Kürzel>/         Entwürfe von Themenseiten; übergangen, ausser
                                    beim Einlesen mit „Entwürfe mit einlesen“
```

Seitenbilder liegen bei ihrer **Quelle**, nicht bei der Darstellung: Das
Register ist gemeinsam, und eine Seite, die zwei Darstellungen zitieren, liegt
so nur einmal da. Karten und Bildtafeln liegen je **Darstellung**.

Neue Themenseiten entstehen in `_themen_entwurf/<Kürzel>/` und kommen nach der
Freigabe nach `themen/<Kürzel>/`. Eine Seite liegt immer nur an einem der beiden
Orte. Weitere Ordner mit `_` direkt unter `Bibliothek/` werden nicht angelegt.

Die README und alle anderen Dateien werden übergangen.

## 4 Einträge und Kopfdaten

Jeder Eintrag ist eine Markdown-Datei mit Kopfdaten (YAML zwischen `---` und
`---`). Der Text darunter erscheint unter dem Eintrag. Kennungen darin werden
zu Links: Karten (`PI21-0042`, beim Antippen eine Vorschau mit Kernsatz, Stufe
und Zeigebild), Bildtafeln (`PI21-T27`) und Themenseiten
(`PI21-ausruestung-kopfbedeckung`). Tabellen im Markdown werden dargestellt.
Schlüssel und Werte sind deutsch.

### Darstellung (`darstellungen/PI21.md`)

| Feld | Pflicht | Inhalt |
|---|---|---|
| `id` | ja | Kürzel, Grossbuchstaben und Ziffern, 2–10 Zeichen (`PI21`, `ZIS`) |
| `titel` | ja | |
| `epoche`, `zeitraum` | | |
| `ebenen` | | Ebenen-Vokabular von allgemein nach konkret; die `ebene` jeder Karte muss daraus stammen |
| `bereiche` | | die neun Sachbereiche mit den Namen aus Abschnitt 1, `1: "…"` bis `9: "…"` |
| `kapitel` | | die zehn Kapitel mit den Namen aus Abschnitt 1: `- {nr: 3, titel: "Weg in die Rolle"}`; fehlende Kapitel bekommen den Namen von selbst. Sind Kapitel angegeben, darf eine Themenseite nur diese benutzen |
| `kapitel` (Fortsetzung) | | je Kapitel freiwillig `status` und `text`: `- {nr: 6, titel: "Sonderformen", status: nicht-relevant, text: "Pi 21 war ein aktives Bataillon."}`. `status` ist `bereit`, `entwurf`, `recherche` oder `nicht-relevant`; angezeigt als „Bereit“, „Im Entwurf“, „Recherche geplant“, „Für diese Darstellung nicht relevant“ |
| `rollen` | | Rollen für „Ich stelle dar“: `- {id: pionier, titel: "Pionier", text: "…"}`; `id` aus Kleinbuchstaben, Ziffern, `-`, `_` |
| `bild` | | Bild für die Startseite, Pfad wie bei Fundstellen (`PI21/T27.jpg`). Nur eine Tafel mit `rechte_status: frei` oder ein eigenes Foto; liegt das Bild nicht im Ordner, ist das eine Warnung |
| `stand` | | Datum `JJJJ-MM-TT` |

`zeitraum` dient auch der Zählung (Abschnitt 7): Alle vierstelligen Jahre darin
ergeben den Darstellungszeitraum, ein Jahr Luft auf jeder Seite.

Der Text unter den Kopfdaten hat zwei Teile:

- **Beschreibung:** alles vor der ersten Überschrift `## Kapitel`. Sie steht
  oben im Kapitelbuch neben dem Bild.
- **Einleitungen der Kapitel:** je Kapitel ein Abschnitt `## Kapitel <nr>`,
  `nr` von 1 bis 10. Ein Titel nach der Nummer ist erlaubt und wird ignoriert
  (`## Kapitel 8: Kleidung und Ausrüstung`); der Name kommt aus `kapitel`. Zwei bis vier
  Absätze, Markdown wie auf Themenseiten. Die Einleitungen zusammen erzählen
  die Darstellung Kapitel für Kapitel (Abschnitt 7, Kapitel).

```markdown
Wir stellen Pioniere der 3. Kompanie dar …

## Kapitel 1: Region

Das Bataillon stand in Mainz und Kastel in Garnison (PI21-0042). …

**Offen:** Wo lag das Ersatz-Bataillon im Winter 1916/17?

**Arbeitsliste:** Garnisonsliste 1914 beschaffen.
```

In einer Einleitung gilt dieselbe Regel wie im Historischen Hintergrund einer
Themenseite: Jeder Satz nennt eine Karte oder Tafel oder trägt „(Einordnung)“
(oder steht in einem Absatz, der mit `**Einordnung:**` beginnt). Ein Absatz,
der mit `**Offen:**` beginnt, ist eine offene Frage; einer, der mit
`**Arbeitsliste:**` beginnt, eine Recherche-Aufgabe nur für Pflegende. Für
beide gilt die Regel nicht.

Beim Einlesen sind Hinweise: Sätze ohne Karte und ohne Einordnung, unbekannte
Karten, Tafeln oder Themenseiten im Text, `## Kapitel <nr>` mit `nr` ausserhalb
1–10 (dieser Text erscheint nicht) und andere `##`-Überschriften (sie bleiben
im Text, in dem sie stehen).

### Quelle (`quellen/hiss-ir116-1924.md`)

| Feld | Pflicht | Inhalt |
|---|---|---|
| `id` | ja | sprechender Schlüssel, Kleinbuchstaben, Ziffern, Bindestrich; zugleich Name des Bildordners |
| `titel` | ja | |
| `rechte_status` | ja | `frei`, `intern` oder `offen`. Ohne Rechtsstatus keine Quelle und damit keine Bilder |
| `art`, `ort_verlag`, `jahr`, `hinweis`, `vorlage`, `ebene`, `rechte`, `ausgewertet`, `titelblatt` | | freier Text |

Zwei freiwillige Verbindungen setzt man auf der Seite der Quelle, nicht in der
Datei: zum Buch in der **Quellensammlung** (wo die geteilte Datei liegt) und zur
Angabe auf der **öffentlichen Epochenseite**. Ein erneutes Einspielen der Datei
lässt beide stehen.

### Bildtafel (`bilder/PI21/PI21-T27.md`)

| Feld | Pflicht | Inhalt |
|---|---|---|
| `id` | ja | `<Kürzel>-T<Nummer>` |
| `darstellung` | ja | Kürzel |
| `titel` | ja | |
| `rechte_status` | ja | wie bei der Quelle |
| `datei` | | Bilddatei im selben Ordner (`T27.jpg`) |
| `objekt`, `datierung`, `reproduktion`, `ablesbar`, `nicht_ablesbar` | | die fünf Angaben |
| `einheit`, `rechte`, `stand` | | |
| `jahr` | | Aufnahmejahr als Zahl, nur wenn belastbar |
| `datierung_herkunft` | | `rueckseite`, `aufschrift`, `poststempel`, `beschriftung`, `dateiname`, `objekt`, `literatur` oder `keine`. `objekt` heisst: datiert nur durch ein abgebildetes Stück (Stahlhelm → frühestens 1916). `literatur` heisst: die Datierung steht in Katalog oder Fachbuch (Buchmalerei „um 1230“). In der Zähltabelle zählen beide nicht |
| `lage` | | `front`, `ruhe`, `heimat`, `uebungsplatz`, `atelier` oder `unbekannt` |
| `zeigt` | | was die Tafel für welche Themenseite zeigt: `- {thema: PI21-ausruestung-kopfbedeckung, merkmal: "Stahlhelm ohne Überzug", anzahl: 3}`; `anzahl` freiwillig |
| `modelle` | | 3D-Modelle zur Tafel, in der Reihenfolge der Auswahl: `- {datei: T54_m1.glb, titel: "Bleigriffel"}` (Abschnitt 5) |

Unbekannte Werte bei `jahr`, `datierung_herkunft` und `lage` lehnt das
Einlesen ab; eine unbekannte Themenseite in `zeigt` ist eine Warnung.

### Belegkarte (`karten/PI21/PI21-0042.md`)

| Feld | Pflicht | Inhalt |
|---|---|---|
| `id` | ja | `<Kürzel>-NNNN`. Die Nummer enthält bewusst nicht die Gliederung: Wandert die Karte in einen anderen Bereich, bleibt sie gültig |
| `darstellung` | ja | Kürzel; muss zum Anfang der `id` passen |
| `bereich` | ja | 1–9 |
| `kernsatz` | ja | die Sachaussage in einem Satz. Faustregel 120–180 Zeichen; ab 250 Zeichen gibt das Einlesen einen Hinweis (kein Fehler) |
| `stufe` | ja | `Q` Belegt, `F` Forschungsmeinung oder `A` Annahme oder Analogie (Abschnitt 7, Belegstufen) |
| `stufe_hinweis` | | wenn die Stufe einer Erklärung bedarf („A eng an Q: …“) |
| `ebene` | | aus dem Vokabular der Darstellung |
| `gilt_stand` | | auf welchen Stand sich der Beleg bezieht („1910 (Vorkriegsvorschrift)“) |
| `schlagworte` | | Liste; Zahlen in Anführungszeichen (`"21"`) |
| `status` | | `entwurf` (Vorgabe), `geprüft`, `bild-fehlt`, `bild-ersetzen` |
| `thema` | | Liste von Themenseiten, auf die die Karte zeigt; eine Karte kann auf mehrere Seiten gehören. Unbekannte Seiten sind eine Warnung |
| `rollen` | | nur, wenn der Beleg nur für bestimmte Rollen gilt (z. B. Unteroffiziersborte); leer heisst: für alle |
| `stand` | | Datum |
| `fundstellen` | ja, mindestens eine | siehe unten |

Jede Fundstelle nennt **genau eins**: `quelle` (Schlüssel aus dem Register)
oder `bild` (Kennung einer Bildtafel). Dazu:

| Feld | Inhalt |
|---|---|
| `seite` | Druckseite, auch mit Zusatz („118, Beilage 1, IV. Pioniere“); in Anführungszeichen |
| `pdf_seite` | Seite in der PDF-Vorlage, als Zahl |
| `wortlaut` | geprüfter Wortlaut, ohne Anführungszeichen; `null` bei Bildern |
| `wortlaut_hinweis` | wo genau und wie zu lesen (Tabellenkopf, Transkription …) |
| `zeigebild` | `<ordner>/<datei>`, z. B. `becher-2018/s29_a1.jpg` |
| `seitenbild` | `<ordner>/<datei>`, z. B. `becher-2018/s29.jpg` |

Der Text unter den Kopfdaten trägt die Einschränkung, Gegenpositionen und
Bezugspunkte, jeweils mit fettem Stichwort am Absatzanfang
(`**Einschränkung:** …`). Die Stichwörter sind in allen Darstellungen gleich:
Einschränkung, Gegenposition, Falle, Bezugspunkte, Für die Darstellung, Offen;
bei einer Abweichung der Gruppe dazu Soll, Ist und Begründung.

### Themenseite (`themen/PI21/PI21-ausruestung-kopfbedeckung.md`)

| Feld | Pflicht | Inhalt |
|---|---|---|
| `id` | ja | `<Kürzel>-<sprechender-name>` in Kleinbuchstaben, Ziffern und Bindestrichen, z. B. `PI21-ausruestung-kopfbedeckung`; eindeutig |
| `darstellung` | ja | Kürzel; muss zum Anfang der `id` passen |
| `titel` | ja | beginnt mit dem allgemeinen Wort, ohne Artikel, Einzelheiten nach dem Doppelpunkt: „Kopfbedeckung: Tschako, Bärenmütze, Zeltkappe“. Das alte Fachwort steht auch in `suchbegriffe` |
| `kapitel` | ja | 1–10, aus der Darstellung |
| `eltern` | | `id` der übergeordneten Themenseite; leer heisst: oben im Kapitel. Fehlt die Elternseite, ist das eine Warnung, und die Seite steht so lange oben. Ein Kreis (A unter B unter A) wird abgelehnt |
| `reihenfolge` | | ganze Zahl für die Sortierung unter der Elternseite, je Elternseite nur einmal vergeben |
| `gruppe` | | Zwischentitel in der Kapitelübersicht. In Kapitel 8 überall dieselben vier, in dieser Reihenfolge: „Kleidung“, „Lederzeug und Gepäck“, „Waffen und Gerät“, „Persönliches“; was eine Darstellung nicht hat, entfällt. Seiten derselben Gruppe stehen beieinander; Seiten ohne Gruppe vorne |
| `suchbegriffe` | | Liste; Schreibweisen, unter denen man die Seite sucht („Helm Bezug“, „Krätzchen“). Ein Treffer hier stellt die Seite an die Spitze der Suche |
| `rollen` | | Rollen-ids der Darstellung; leer heisst: für alle. Wirkt in Kapitel 8 |
| `karten` | | Karten-ids in der Reihenfolge der Anzeige |
| `tafeln` | | Tafel-ids |
| `baum` | | Gliederungsbaum, nur für Kapitel 5 (Abschnitt 7) |
| `rahmen` | | Darstellungsrahmen: was wir wie darstellen, Zeile für Zeile (Abschnitt 7). Daraus entsteht die Prüfliste |
| `stand` | ja | Datum |

Der Text hat feste Abschnitte, in dieser Reihenfolge; jeder darf fehlen. Neue
Seiten nehmen die kurzen Überschriften. Die längeren gelten beim Einlesen weiter
und meinen denselben Abschnitt:

| Überschrift | gleichwertig | Inhalt |
|---|---|---|
| `## Kurzantwort` | | drei Sätze für den Besucher. Steht oben, hervorgehoben; erscheint auch in der Suche und in der Prüfliste |
| `## Historischer Hintergrund` | | Zusammenhang für Einsteiger; steht unter der Kurzantwort, eingeklappt. Regel unten |
| `## Unsere Darstellung` | `## Was das für uns heißt` | Folgerung, Soll, Abweichungen. Mit `rahmen` steht darüber die Tabelle; der Text ergänzt sie |
| `## Quellen` | `## Was die Quellen sagen` | Vorschrift, Regel, Literatur |
| `## Befund` | `## Was sich in der Realität findet` | Fotos, Funde, Häufigkeit; darüber die Zähltabelle (Abschnitt 7) |
| `## Offen` | `## Offene Fragen` | was nicht belegt ist, eine Frage je Absatz oder Listenpunkt, so formuliert, dass ein Mitglied sie versteht. Erscheint als „Was wir noch nicht wissen“ auf der Seite, in der Darstellung und auf der Startseite |
| `## Arbeitsliste` | | Recherche-Aufgaben: beschaffen, am Seitenbild prüfen, Druckseite bestimmen. Nur für Pflegende sichtbar, eingeklappt am Ende der Seite |

Andere Überschriften zeigt die Seite an, das Einlesen gibt aber einen Hinweis.
Die Seite ordnet nach Antwort → Erklärung → Nachweis: Kurzantwort, Hintergrund,
unsere Darstellung, dann Quellen, Befund, Offen und die Belege.

**Schreiben für Mitglieder.** Die Themenseite ist Lesetext für Mitglieder,
nicht Arbeitsstand. Der erste Satz beantwortet die Frage, mit der jemand
kommt: was trage ich, was tue ich, was sage ich am Stand. Angesprochen wird
mit „du“, die Gruppe und ihre Entscheidungen mit „wir“. Ein Gedanke je Satz,
möglichst unter 20 Wörtern; ein Fachwort (Kukulle, Verdeckband, Grangie) wird
beim ersten Vorkommen in einem Halbsatz erklärt. Kartennummern stehen in
Klammern am Satzende, dann zeigt die Seite sie als Fußnote. Tafeln in
Klammern werden ebenso zu Fußnoten, auch gemischt mit Karten
(`(PI21-T25, PI21-0085)`); statt der Belegstufe trägt die Fußnote ein kleines
Bildzeichen, der Tipp zeigt Titel und Datierung der Tafel. Entscheidungen der
Gruppe stehen mit Datum unter „Unsere Darstellung“. Was jemand noch
beschaffen oder prüfen muss, gehört in die Arbeitsliste, nicht unter „Offen“.

**Historischer Hintergrund: keine neuen Fakten ohne Karte.** Jeder Satz nennt
eine Karte oder Tafel (`PI21-0042`, `PI21-T27`) oder ist als redaktionelle
Einordnung gekennzeichnet: entweder mit „(Einordnung)“ am Satzende (vor oder
nach dem Satzzeichen) oder als Absatz, der mit `**Einordnung:**` beginnt.
Sätze ohne beides meldet das Einlesen als Hinweis. Lesende sehen beide
Kennzeichen nicht; Pflegende sehen „(Einordnung)“ zurückgenommen im Text.

Unter dem Text zeigt die Seite ihre Unterseiten und die Belege: zuerst die
Karten aus `karten`, dann weitere Karten, die über `thema` auf die Seite
zeigen, dann die Tafeln aus `tafeln` und die, deren `zeigt` auf die Seite
verweist.

### Ausgearbeitetes Kapitel (`kapitel/PI21/PI21-kapitel-9.md`)

Ein ausgearbeitetes Kapitel erzählt selbst, mit Bildern im Text. Es steht an der
Stelle der kurzen Einleitung aus der Darstellung; Themenseiten und Karten folgen
darunter. Gibt es keines, bleibt es bei Einleitung und Bild.

```yaml
---
id: PI21-kapitel-9          # Kürzel, "kapitel", Nummer; 0 = Einstieg vor dem Verzeichnis
darstellung: PI21
kapitel: 9
status: entwurf             # entwurf: nur für Pflegende zu sehen · bereit: für alle
rechte: nicht für Gäste     # dann fehlt das Kapitel samt Bildern in jedem Freigabelink
rechte_status: intern       # frei · intern · offen
stand: 2027-01-01
nur_intern: [PI21/foto.jpg] # einzelne Bilder, die Gäste nicht bekommen
---
```

Im Text stehen Zwischenüberschriften (`### …`, zugleich Sprungziele im
Verzeichnis), Absätze mit Belegen in Klammern (`(PI21-0042)`, am Rand erscheint
die Quelle) und diese Blöcke, je Zeile ein Eintrag, Felder durch `|` getrennt:

| Block | Zeile | Zeigt |
|---|---|---|
| ```` ```bilder ```` | Bild, Unterschrift, Quelle, Vorlesetext | Bilder nebeneinander; ein Wort hinter `bilder` stellt sie anders, siehe unten |
| ```` ```zeitleiste ```` | Wann, Text | senkrechte Zeitleiste |
| ```` ```meldungen ```` | Wann, Text | kurze Meldungen |
| ```` ```vergleich ```` | Name, Bild, Text | zwei Bilder mit Schieber, genau zwei Zeilen |
| ```` ```stellen ```` | zuerst Bild, Unterschrift, Quelle, Vorlesetext; dann je Stelle `x y`, Name, Text | ein Bild mit Nummern zum Antippen; `x y` in Prozent von links und oben |
| ```` ```stufen ```` | `Name: Text`, mehrere auf einer Stufe durch `\|` getrennt | wer über wem steht; `**Name**` hebt hervor, `–` hält einen Platz frei, damit die nächste Stufe am Mittleren hängt |
| ```` ```anzahl ```` | Name, ganze Zahl | so viele Zeichen nebeneinander |
| ```` ```hinweis ```` | Text | ein kleiner grauer Satz unter einer Zeichnung oder Tabelle |
| ```` ```spalten ```` | kurze Listen, jede mit `#### …` darüber | Listen nebeneinander |
| ```` ```kette ```` | Name, Text, Teile durch ` / ` getrennt | vom Großen ins Kleine; je Glied ist genau ein Teil mit `**` hervorgehoben und öffnet sich zum nächsten. Eine Zahl hinter einem Teil ist seine Breite |
| ```` ```figur ````, ```` ```auslage ````, ```` ```liste ````, ```` ```blaetter ````, ```` ```uebungen ```` | leer | was in den Kopfdaten unter demselben Namen steht |
| ```` ```modelle ```` | leer oder je Zeile die `id` einer Gruppe | die Modelle aus den Kopfdaten; mit Kennungen nur diese Gruppen, so stehen Modelle beim passenden Text |
| ```` ```spiel ```` | je Zeile die `id` eines Spiels aus den Kopfdaten (`spiele`) | Anleitung zum Zusehen, Rätsel, Partie am Gerät und Druckblätter; mehrere Zeilen stehen zur Auswahl in einem Kasten |

Ein Bild ist die Kennung einer Bildtafel (`PI21-T27`) oder ein Pfad unter
`bilder/` (`PI21/mantel.webp`).

| Hinter `bilder` | So stehen die Bilder |
|---|---|
| `rand` | am Rand des nächsten Absatzes |
| `neben` | neben den Listen, die folgen |
| `frei`, `karte`, `stueck`, `schnitt` | neben Überschrift und Text darüber: freigestelltes Bild, Landkarte, einzelnes Stück, Schnittzeichnung |
| `schmal`, `klein`, `gross` | schmal, als kleine Zeichnungen, über die volle Breite. Bei `klein` steht der Name als `**Name**` vor dem Text, das Eigene als `***Name***` farbig |
| `figuren` | nebeneinander, darunter Name und Merkmale: `**Name** eins / zwei / drei` |
| `erkennen` | nebeneinander, mit einem hohen Bild am Ende |
| `wenden` | zum Umdrehen; die fünfte Angabe ist das Bild der Rückseite |
| `zeilen` zusätzlich | auf dem Handy Bild und Text je Zeile nebeneinander |

In den Kopfdaten stehen außerdem:

- `titelbild` (nur Kapitel 0): `bild`, `satz` (unter dem Titel), `text` (Unterschrift), `alt`, `ausschnitt` („66 40“: welche Stelle immer zu sehen bleibt).
- `linien`: Linien, die beim Scrollen entstehen. `bild` ist das fertige Bild, wie es im Text steht, `ohne` dasselbe ohne die Linien, `feld` das Maß der Zeichnung (links, oben, Breite, Höhe), `wege` je Linie `d` (wie in SVG) und `breite`.
- `handybilder`: zu Bildern mit kleiner Schrift die Fassung fürs Handy, `PI21/karte.webp: PI21/karte-handy.webp`.

**Modelle zum Drehen** (`modelle`): `titel`, `text`, `standbild` und `gruppen` mit
`stuecke`. Ein Stück hat `id`, `name`, `text`, `angaben`, `tafel` (Quellen),
`teile` (`name`, `knoten`, `mass`, `anzahl`, `herkunft`) und `ansichten`. Eine
Ansicht nennt `modell` (GLB) und wahlweise `gestalt`, `schilder`, `vorn`,
`laengs` (fast von der Seite, für Langes wie ein Gewehr), `fuellt`, `auf`
(`[0.2, 0.7, 0.5]`: welche Stelle in der Bildmitte steht, als Anteile der Länge,
Höhe und Tiefe) und `verborgen`. Eine Gruppe kann ein eigenes `standbild`
haben; es gilt, wenn ein Block nur sie zeigt. Stücke gleichen Namens mit
`fassung` („Knöchellang“, „Dreiviertellang“) teilen sich einen Reiter, unter dem
Modell stehen Knöpfe zum Wechseln; `fassungen` an der Gruppe sagt, worin sie sich
unterscheiden („Länge der Tunika“). Hat ein Band nur eine Gruppe, bleiben Ansicht
und Fassung beim Wechsel des Stücks gewählt; die Ansichten müssen dafür überall
gleich heißen. Ansichten mit derselben Datei gehen ineinander über.
Dafür trägt der oberste Knoten im GLB unter `extras` die `gestalten`
(`{genaeht: {ablauf: 2}}`: bei welcher Zeit welcher Animation sie erreicht ist).
Knoten mit `blende` (`{ablauf: [[0, 1], [2, 0]]}`) werden unterwegs durchsichtig.
Ist die Tafel eines Modells für Gäste gesperrt, fehlt es auch in den Kapiteln
anderer Bände.

**Zeichenblätter** (`blaetter`): `titel`, `text` und `gruppen` mit `blaetter`
(`nr`, `titel`, `text`, `tafel`, `angaben`, `schritte` aus `bild` und `text`).

**Übungen zum Ansehen** (`uebungen`): `titel`, `text`, `standbild`, `lagen`,
`hinweise` (`name`, `text`) und `gruppen` mit `uebungen`. Eine Übung hat `id`,
`name`, `modell` (GLB), `schritte` und wahlweise `animation` (Name der Bewegung
im GLB, sonst die `id`), `leute`, `text`, `tafel`, `quelle` (Fundstellen, gern mit
Link auf die Seite im Digitalisat) und `luecke` (was das Modell nicht zeigt). Ein Schritt ist ein Kommando:

```yaml
schritte:
  - kommando: "Präsentirt’s — Gewehr!"
    franzoesisch: "Présentez — vos armes."
    text: "Das Gewehr kommt senkrecht vor die Mitte des Leibes."
    von: 0.5        # Sekunden im GLB; hier wird gerufen
    los: 1.25       # hier beginnt die Bewegung
    bis: 4.7
    bewegungen: [{von: 1.25, bis: 2.1}, {von: 2.5, bis: 3.4}]
```

Die Sätze unter `lagen` (`ruf`, `bewegung`, `stellung`, `ablauf`) stehen beim
Abspielen unter dem Bild und sagen, was belegt und was angenommen ist. Der
oberste Knoten im GLB trägt unter `extras` je Bewegung `rahmen` (`x`, `y`, `z`,
`hoch`, `halb` in Zentimetern: was im Bild sein soll; `folge`: die Kamera geht
mit; `schritt`: Kreuze am Boden in diesem Abstand) und `rauch` (Zeit, Mündung,
Pfanne, Richtung). Jeder Mann trägt `mann: true`.

**Spiele** (`spiele`): Liste der Anleitungen, auf die der Block `spiel` verweist.
Jede hat `id`, `name`, `text`, `schritte` und wahlweise

- `regeln`: welches Spiel das Gerät kennt und mitspielt (Namen in
  `src/lib/spiele/index.ts` und `wuerfelspiele.ts`), zu zweit, gegen das Gerät
  oder zu viert und zu siebt. Ohne Angabe gibt es nur die Anleitung. Auch eine
  Fassung unter `varianten` kann `regeln` haben, dann steht sie zur Wahl.
- `brett`: nur ohne `regeln` nötig. `muehle-klein`, `muehle`, `alquerque`,
  `zabel`, `zabel-28`, `schach`, `kurier`, `schach-12`, `schach-vier`, `welt`,
  `sphaeren`, `planeten`, dazu die freien Flächen `platz` (draußen) und `tisch`.
  `boden` zeichnet darauf Linien, Ringe, Gruben, Beete und Wörter.
- `bild`: eine Bildtafel statt eines gezeichneten Bretts, für das ganze Spiel
  oder einen einzelnen Schritt. Dort bewegt sich dann nichts.
- `angaben` und `herkunft` (je `name`, `text`), `ziel`, `varianten`, `fragen`
  (`frage`, `antwort`), `leitung` (Sätze für die Spielleitung), `figuren`
  (Zugschule beim Schach) und `aufgaben` (Schachrätsel mit `stellung`, `zuege`,
  `tipp`, `loesung`).

Ein Schritt hat `titel`, `text`, wahlweise `stellung` und `ablauf`. Die
Schreibweise, Orte heißen auf dem Brett `a1`, auf freien Flächen `20-60` (Abstand
von links und oben, Fläche 200 breit und 130 hoch):

```yaml
schritte:
  - titel: Setzen
    text: "Setzt abwechselnd einen Stein. (SPIEL-0134)"
    stellung: "hell: hand x3; dunkel: hand x3"
    ablauf: ["hell setzt a1 | Hell beginnt.", "dunkel setzt b2"]
  - titel: Werfen
    text: "Wirf ihm den Ball zu."
    stellung: "hell: Mensch=anna 20-60, Ball=ball 26-60; dunkel: Kind=ben 90-60"
    ablauf: ["ball nach 86-60", "ben nach 100-40, ball nach 96-40"]
```

Farben sind `hell` und `dunkel`, zu viert `grün`, `rot`, `schwarz`, `weiß`, auf
den Planetenbrettern `saturn` bis `mond`. Häuser heißen `1`, `2` und so weiter,
Felder des Sphärenschachs `saturn-74`. Jeder Schritt bekommt einen `ablauf`:
Ein Schritt ohne Bewegung wirkt, als fehle sie.

Im `ablauf` gelten: `a1 nach a4`, `hell setzt b2`, `hell setzt 6 x5`, `c3 weg`, `c3 wartet`,
`c3 hinaus`, `a8 wird Königin`, `wurf 3 5`, `zeige a1 b2`, `ziele d1`. Mehreres
zugleich trennt ein Komma, hinter `|` steht ein kurzer Satz. Was sich nicht
ausführen lässt, meldet das Einlesen mit Spiel und Schritt.

Jedes Brett gibt es gezeichnet und in 3D, beides entsteht aus denselben Angaben.
Zu zweit und gegen das Gerät lässt sich um Spielmünzen ohne Wert spielen, mit
Mitgehen, Nachsetzen und Aufgeben; dafür braucht der Band keine Angaben.

**Figur zum Ankleiden** (`figur`): `modell` (GLB) und `standbild` (gleiche
Haltung, durchsichtiger Grund; das Modell lädt erst, wenn man in seine Nähe kommt), `koerper`
(Knoten, der immer zu sehen ist), `blicke` (`ganz`, `zerlegt`), `stuecke` in der
Reihenfolge des Anziehens, `wahl` (andere Ausführungen mit Urteil je Anlass) und
`regeln` (wann ein Stück eine andere Form annimmt). Im Modell heißen die Knoten
`<stück>/<form>`, etwa `kopf/stahlhelm`. Maße in Zentimetern: rechts, hoch, vor.
**Auslage** (`auslage`): Stücke auf einem Tisch, mit Lage für breite und schmale
Bildschirme (Mitte x, Mitte y, Breite in Tausendsteln, Drehung). **Liste**
(`liste`): Zeilen zum Abhaken; die Haken bleiben auf dem Gerät.

### Seite (`seiten/methode.md`)

| Feld | Pflicht | Inhalt |
|---|---|---|
| `id` | ja | Kleinbuchstaben. Alle Seiten ausser `start` erscheinen als Link auf der Startseite, `methode` zuerst |
| `titel` | ja | |
| `reihenfolge` | | Zahl |
| `haeufig` | | nur bei `start`: Liste der Begriffe unter „Häufig gesucht“, z. B. `[Stahlhelm, Helmüberzug, Feldmütze]` |

Der Text von `start` erscheint nicht mehr auf der Startseite (Z0, 10.11.2026);
was dort stand, gehört nach `methode`.

## 5 Bilder

- **Seitenbild:** die ganze Seite oder Doppelseite.
  **Zeigebild:** der Ausschnitt mit der Stelle, rot markiert.
- JPEG, PNG oder WebP. Was im Ordner liegt, wird so gezeigt; für das Handy
  reichen Seitenbilder mit etwa 2000 px an der langen Seite (300 dpi, 0,5–1 MB).
  Originalscans mit 3–4 MB gehen auch, laden am Lagerplatz aber spürbar länger,
  wenn jemand die ganze Seite öffnet.
- Ein Bild liegt im Ordner seiner Quelle oder seiner Darstellung. Gibt es
  keine Quelle bzw. Darstellung dieses Namens, wird es nicht verzeichnet, denn
  es hätte keinen Rechtsstatus. Die Pflegeseite meldet das.
- Wird eine Datei überschrieben, behält sie in SharePoint ihre Kennung; die
  Karte zeigt nach dem nächsten Einlesen das neue Bild.

### 3D-Modelle

Ein Modell gehört immer zu einer Bildtafel, meist zu der Zeichnung desselben
Stücks. Auf der Tafel und an jeder Fundstelle, die sie nennt, erscheint dann
„In 3D ansehen“; Karten und Themenseiten brauchen keinen eigenen Eintrag.

- **Ort und Name:** neben dem Bild der Tafel, `bilder/NHT/T54_m1.glb`. Weitere
  Fassungen heißen `T54_m2.glb`, `T54_m3.glb`; auch ein einzelnes Modell trägt
  `_m1`. Ein anderer Name wird abgelehnt.
- **Eintrag:** in der Tafel unter `modelle`, je Modell `datei` und `titel`. Bei
  mehreren ist der `titel` Pflicht, weil man danach auswählt; ein einzelnes
  heißt sonst wie die Tafel.
- **Ohne Bild:** Gibt es zu dem Stück keine Zeichnung, bekommt das Modell eine
  eigene Tafel ohne `datei`.
- **Rechte:** die der Tafel, auch beim Freigabelink. Hat das Modell andere
  Rechte als das Bild, bekommt es eine eigene Tafel.
- **Datei:** GLB (glTF 2.0) in Metern, Y zeigt nach oben. Texturen sind
  eingebettet, fremde Adressen werden nicht geladen. Keine Kompression mit
  Draco, Meshopt oder KTX2; die Anzeige kann sie nicht lesen. Möglichst unter
  5 MB.
- **Farben:** `baseColorFactor` ist im GLB linear, nicht sRGB. Wer einen Farbwert
  wie `#C49862` nur durch 255 teilt (so schreibt es auch trimesh), bekommt ein
  ausgeblichenes Modell. Je Kanal `c = Wert / 255` umrechnen:
  `c / 12.92` bis 0,04045, sonst `((c + 0.055) / 1.055) ** 2.4`.

## 6 Einpflegen

### Einmalig: Website und Freigabe

1. Den Ordner `Bibliothek` in die **Dokumente** einer SharePoint-Website legen,
   etwa der Website der Quellensammlung. Mit
   **Synchronisieren** erscheint er im Explorer, etwa unter
   `D:\Diu lebendec Histôrje e.V\<Website> - Dokumente\Bibliothek`.
2. Ist es nicht die Website der Quellensammlung: die Website für DING
   freigeben. Das ist derselbe Schritt wie bei der
   Quellensammlung (docs/sharepoint.md, Schritt 5), nur mit der Adresse dieser
   Website: im Graph Explorer die Kennung der Website holen und für die
   Anwendung „DING Dateiablage" `write` eintragen. Eine neue App-Registrierung
   oder neue Geheimnisse braucht es nicht. (`read` genügte auch; `write` hält
   die Tür offen, falls DING später etwas ablegen soll.)
3. In DING unter **Wissensbibliothek → Pflege → Ablage in SharePoint** die
   Adresse der Website und den Ordner eintragen, **Speichern**, **Verbindung
   prüfen**.

### Einlesen

**Wissensbibliothek → Pflege → Aus SharePoint einlesen.** Neues kommt dazu,
Geändertes wird ersetzt. Was abgelehnt wird, steht mit Grund in der Liste.
Die Seite zeigt ausserdem, wo Bilder fehlen, welche Karten nicht geprüft sind,
welche Themenseiten keine Kurzantwort haben, welche Karten auf keiner
Themenseite vorkommen („verwaiste Belege“) und was zuletzt geändert wurde.

Die Seite bleibt offen, bis das Ergebnis dasteht: Bilder und 3D-Modelle kommen
als Letztes. Geladen wird nur, was sich in SharePoint geändert hat; das erste Mal
dauert deshalb am längsten. Bricht es ab – etwa weil das Handy die Seite anhält –,
einfach noch einmal einlesen: Was schon geladen ist, bleibt gemerkt. Meldet die
Liste „Inhalt nicht lesbar“, hat SharePoint die Datei auch nach mehreren
Versuchen nicht geliefert; auch dann noch einmal einlesen.

**Fehler** halten einen Eintrag auf: doppelte Kennung, fehlendes Pflichtfeld,
ein Kapitel, das die Darstellung nicht hat, ein Kreis in `eltern`. **Hinweise**
lassen ihn durch und stehen aufklappbar darunter: unbekannte Karten, Tafeln
oder Themenseiten in Text, `karten`, `tafeln`, `baum.belege`, `thema` und
`zeigt.thema`; eine fehlende Elternseite; Rollen, die die Darstellung nicht
kennt; Ebenen im Baum ausserhalb des Vokabulars; Abschnitte ausserhalb der
fünf festen; ein 3D-Modell, das im Ordner fehlt, auf keiner Tafel steht oder
größer als 5 MB ist.

**Entwürfe ansehen:** Mit „Entwürfe aus `_themen_entwurf` mit einlesen“ kommen
die Seiten aus dem Entwurfsordner herein, als lägen sie in `themen/`. So lässt
sich eine Musterseite am Handy prüfen, bevor sie verschoben wird. Beim
nächsten normalen Einlesen erscheinen sie unter „nicht mehr im Ordner“ und
lassen sich dort wieder entfernen.

**Entwürfe von Mitgliedern:** Über den Claude-Zugang kann jedes Mitglied mit
Leserecht eigene Themenseiten schreiben. Sie landen in `_themen_entwurf`, mit
`angelegt_von` in den Kopfdaten. Ändern kann sie über Claude nur, wer sie
angelegt hat, auch nach dem Verschieben nach `themen/`; massgeblich ist der
Eintrag in `library_topic_authors`, nicht das Feld in der Datei.

Gelöschtes wird nicht von selbst entfernt: Was in der Bibliothek steht, aber
nicht mehr im Ordner, listet die Seite auf. Entfernt wird es erst mit
**Aus der Bibliothek entfernen**. Eine Datei, die nur gerade nicht
synchronisiert ist, soll keine Karte mitnehmen. Ist eine Datei nicht lesbar,
bietet die Seite gar nichts zum Entfernen an, weil sie deren Kennung nicht
kennt.

Bilder, die im Ordner fehlen, werden dagegen sofort ausgetragen: Sie sind nur
ein Verweis, und die Karte zeigt dann „Bild fehlt".

**Bände aus der Bücherwerkstatt** liest Claude selbst ein, Kapitel für Kapitel
(docs/buecherwerkstatt.md). Bis zur Veröffentlichung sehen sie nur die
Beteiligten, auch wenn ihr Status `bereit` ist. Das Einlesen auf dieser Seite
ändert daran nichts.

### Per SQL, etwa aus einem Claude-Chat mit Supabase-Konnektor

Für Texte geht es auch ohne Ordner: Kopfdaten als JSON, Text als dritter
Wert. Reihenfolge: Darstellung, Quelle, Bildtafel, Themenseite (Art `thema`),
Karte. **Aber:** Beim
nächsten Einlesen gilt der Ordner. Was nur per SQL eingetragen wurde,
erscheint dann unter „nicht mehr im Ordner". Für Dauerhaftes also die Datei
in den Ordner legen.

```sql
select public.library_import('karte', $json${
  "id": "PI21-0042", "darstellung": "PI21", "bereich": 1, "stufe": "Q", "ebene": "Regiment",
  "kernsatz": "Die 3./Pi 21 half dem IR 116 von Januar bis März 1917 beim Stellungsbau.",
  "fundstellen": [{ "quelle": "hiss-ir116-1924", "seite": "130",
                    "wortlaut": "trotz der wackeren Hilfe der 3. Pi. 21",
                    "zeigebild": "hiss-ir116-1924/s130_a1.jpg", "seitenbild": "hiss-ir116-1924/s130.jpg" }],
  "status": "bild-fehlt", "stand": "2026-11-09"
}$json$::jsonb, $text$**Einschränkung:** belegt die 3. Kompanie, nicht die 2.$text$);
```

### Teilen über einen Freigabelink

Wer die Bibliothek pflegt, findet auf der Startseite und auf jeder Darstellung
den Knopf **Teilen**. Der Link gilt für die ganze Bibliothek oder eine
Darstellung, auf Wunsch bis zu einem Tag. Wer ihn öffnet, liest ohne Konto mit.
**Beenden** macht ihn sofort ungültig.

Gäste sehen alles, was in der Bibliothek steht, auch Bilder mit dem Status
`intern` oder `offen`. Wer beim Erstellen „Nur freie Bilder“ wählt, zeigt nur
Bilder von Tafeln und Quellen mit `rechte_status: frei`. Das gilt in allen
Darstellungen gleich. Nicht zu sehen sind die Quellensammlung, die Abschnitte
„Arbeitsliste“ und die Angabe „Vorlage“ einer Quelle, die den Ablageort nennt.

**Einzelne Bilder zurückhalten:** Steht im Feld `rechte` einer Bildtafel oder
Quelle „nicht für Gäste“, sehen Gäste ihre Bilder nicht, egal was beim Link
gewählt ist. Beides gilt genauso für 3D-Modelle. Ausgearbeitete Kapitel sehen
Gäste erst mit `status: bereit` und ohne „nicht für Gäste“; bis dahin lesen sie
die kurze Einleitung.

### Verlauf

```sql
select changed_at, table_name, operation, old_row, new_row
from public.library_history where entry_id = 'PI21-0042' order by id;
```

## 7 Themenseiten im Einzelnen

### Zähltabelle

Unter „Befund“ zählt die Seite alle Tafeln, deren
`zeigt` auf sie verweist: Merkmal × Lage, Anzahl der **Tafeln** (nicht der
Personen auf einem Foto). Gezählt werden nur Tafeln mit `datierung_herkunft`
`rueckseite`, `aufschrift`, `poststempel` oder `beschriftung`. Ein Schalter
wechselt zwischen „nur Darstellungszeitraum“ (Jahr nötig) und „alle“.
Darunter steht fest: „Gezählt sind nur belastbar datierte Fotos unserer
Sammlung; die Auswahl ist zufällig und nicht repräsentativ.“ Die übrigen
Tafeln stehen aufklappbar unter „Nicht gezählt“, mit Grund. Eine Handtabelle
im Text wird damit überflüssig.

### Gliederungsbaum (Kapitel 5)

`baum` ist eine Liste von Knoten:

| Feld | Inhalt |
|---|---|
| `id` | eindeutig im Baum |
| `titel` | |
| `ebene` | aus dem Ebenen-Vokabular der Darstellung (sonst Hinweis) |
| `stufe` | `Q`, `F`, `A` oder `offen` |
| `text` | |
| `belege` | Karten-ids |
| `kinder` | Knoten darunter |
| `darstellung: true` | unsere Einheit, hervorgehoben |
| `fremd: true` | nicht Teil des eigenen Verbands, gestrichelt |

Die Seite zeigt ihn als aufklappbare Kästen von oben nach unten: oberste
Ebene offen, darunter zu, der Weg zur eigenen Einheit von Anfang an offen. Jeder
Kasten trägt die Stufe als Abzeichen und die Belege als Links mit Vorschau.

### Darstellungsrahmen (`rahmen`)

Was wir wie darstellen, als Liste von Zeilen:

```yaml
rahmen:
  - lage: Winter, Stellung
    gegenstand: Stahlhelm M16 mit Überzug
    status: bevorzugt
    karten: [PI21-0042, PI21-0051]
  - gegenstand: Feldmütze
    status: variante
    text: In Ruhe und hinter der Front.
    karten: [PI21-0044]
  - gegenstand: Pickelhaube
    status: nicht-empfohlen
    karten: [PI21-0047]
```

| Feld | Pflicht | Inhalt |
|---|---|---|
| `gegenstand` | ja | was |
| `status` | ja | `pflicht`, `bevorzugt`, `variante`, `offen` oder `nicht-empfohlen` |
| `lage` | | wann oder wo; frei, z. B. „Winter“, „Stellung“, „Ruhe“, „Heimat“ (ein eigener Status „situativ“ entfällt) |
| `text` | | kurze Erläuterung |
| `karten` | | Belege; unbekannte Karten sind eine Warnung |
| `rollen` | | nur für diese Rollen; leer heisst: für alle |
| `stufe` | | überschreibt die Stufe der Zeile |

Die Stufe einer Zeile ist die **schwächste** ihrer Karten (A vor F vor Q),
ausser `stufe` ist gesetzt. Bewusste Abweichungen der Gruppe (Karten aus
Bereich 9, z. B. PI21-0078 Tombakschloss) stehen als `variante` mit Verweis
auf die Abweichungskarte. Varianten sind zulässig, keine Fehler.

### Längenrechner

Rechnet alte Längenmaße um und zeigt dieselbe Länge an anderen Orten. Er
steht als Block im Text, am besten unter „Unsere Darstellung“, und braucht
kein eigenes Feld in den Kopfdaten:

````markdown
```laengenrechner
auswahl: Musterstadt, Werkschuh
menge: 12
einheit: fuss
vorbehalt: Vorschlag, für 1300 nur angenommen.
masse:
  - ort: Musterstadt, Werkschuh
    gebiet: Nassau
    fuss: 28.75
    elle: 55.55
    zeit: Holzmuster von 1807
    stufe: Q
    quelle: Mustermann 1830, S. 346
    karten: [NHT-0103]
```
````

| Feld | Pflicht | Inhalt |
|---|---|---|
| `masse` | ja | Liste der Maße |
| `auswahl` | | `ort`, der am Anfang gewählt ist; sonst der erste |
| `menge`, `einheit` | | Anfangswert; `einheit` ist `fuss`, `elle`, `zoll`, `hand`, `finger`, `m` oder `cm`. Sonst 1 Fuß |
| `vorbehalt` | | steht bei jedem Ergebnis. Nötig, wenn ein Maß nicht aus der dargestellten Zeit stammt |

Je Maß:

| Feld | Pflicht | Inhalt |
|---|---|---|
| `ort` | ja | Name in der Auswahl, je Block nur einmal |
| `fuss` | ja | Zentimeter, mit Punkt |
| `elle` | | Zentimeter; fehlt sie, sagt der Rechner das |
| `gebiet` | | Herrschaft |
| `zeit` | ja | wofür der Beleg gilt |
| `stufe` | ja | `Q`, `F` oder `A`, für die genannte Zeit |
| `quelle` | ja | Fundstelle in Kurzform |
| `karten` | | Belege. Ein Maß ohne Karte erscheint, das Einlesen gibt aber einen Hinweis |

Ein Fuß hat im Rechner immer 12 Zoll, 4 Handbreit oder 16 Finger. Dezimal
geteilte Maße des 19. Jahrhunderts gehören deshalb nicht hinein. Was an
einem Block nicht stimmt, meldet das Einlesen als Hinweis.

### Belegstufen

| Stufe | Name | wann |
|---|---|---|
| Q | Belegt | Quelle oder Literatur mit Fundstelle |
| F | Forschungsmeinung | ein Autor schätzt es veröffentlicht so ein |
| A | Annahme oder Analogie | Rückschluss, Analogie, kein Beleg für unsere Einheit selbst |

Interpretationen zählen nur dann als F, wenn sie veröffentlicht sind.
Deutungen der Gruppe oder einer KI sind A. Eigene Befunde der Gruppe kommen
nur mit Fundstelle (Foto, Fundstück, Dokument) in eine Karte, sonst als Frage
unter „Offen“. Das gilt auch für Material aus OneNote: Es wird nicht
übernommen, sondern geprüft und mit Fundstelle neu als Karte angelegt.

### Kapitel

Die Darstellung zeigt die zehn Kapitel als ruhige Liste: Nummer, Name, der
Arbeitsstand in Worten (`status`) und ein Satz (`text`), wenn gesetzt;
daneben die Themenseiten, nach `gruppe` geordnet. Ein Kapitel ohne Seite heisst
nie „fehlt“.

**Einleitung.** Hat ein Kapitel eine Einleitung (Abschnitt 4, Darstellung),
steht sie unter Nummer und Name, vor der Liste der Themenseiten, und ersetzt
dort den Satz aus `text`; auf der grossen Karte der Startseite bleibt der Satz.
Sobald ein Kapitel eine Einleitung zeigt, läuft das Kapitelbuch in einer
Spalte: Wer es von vorn liest, bekommt die Erzählung Kapitel für Kapitel.

- Karten und Tafeln in Klammern werden wie auf Themenseiten zu Fußnoten;
  Themenseiten (`PI21-ausruestung-mantel`) zu Links. „(Einordnung)“ sehen
  nur Pflegende.
- Ein Absatz `**Offen:** …` erscheint wie „Was wir noch nicht wissen“.
- Ein Absatz `**Arbeitsliste:** …` sehen nur Pflegende, eingeklappt.
- Die Einleitung eines Kapitels mit `status: bereit` sehen alle. Bei jedem
  anderen Status (auch ohne Status) nur Pflegende, die im Kapitelbuch
  „Entwürfe zeigen“ einschalten. So lässt sich eine Einleitung schreiben und
  ansehen, bevor das Kapitel freigegeben ist.

Die Einleitungen ersetzen den geplanten Rundgang: Eine eigene Rundgang-Seite
gibt es nicht.

### Rollen

Auf dem Reiter „Themen“ einer Darstellung steht „Ich stelle dar: …“ mit den
Rollen aus der Darstellung. Die Wahl merkt sich der Browser je Darstellung.
Mit gewählter Rolle blendet Kapitel 8 Themenseiten, Karten und
Rahmenzeilen aus, deren `rollen` die Rolle nicht enthalten (leer heisst:
immer sichtbar).

### Prüfliste

Die Prüfliste zeigt alle Themenseiten aus Kapitel 8 in ihrer Reihenfolge.
Hat eine Seite einen `rahmen`, ist jede Zeile ein Punkt mit Kästchen, Status
und Stufe; `nicht-empfohlen` steht als Warnung ohne Kästchen da. Seiten ohne
Rahmen erscheinen mit Kurzantwort und „Unsere Darstellung“ und einem Kästchen
für die ganze Seite. Oben steht „x von y abgehakt“ und der Schalter „Alle ·
Noch offen“. Abgehakt wird **nur auf dem Gerät** (Browser), je Darstellung und
Rolle; nichts geht in die Datenbank. Druckbar auf A4.

### Suche

- Themenseiten stehen vor Karten, Tafeln und Quellen. Ein Treffer in
  `suchbegriffe` stellt die Seite an die Spitze, mit ihrer Kurzantwort.
- Verglichen wird gefaltet: Kleinschreibung, Umlaute ausgeschrieben
  (ü = ue), ß = ss, Leerzeichen, Bindestriche und Satzzeichen zählen nicht.
  „Helm Bezug“, „Helm-Bezug“ und „Helmbezug“ sind gleich, ebenso „Überzug“
  und „Ueberzug“.
- Daneben die deutsche Volltextsuche mit Wortanfängen und gebeugten Formen.
- Wer nur eine Nummer eingibt („0042“, „T27“), bekommt zuerst die Karte oder
  Tafel, nicht die Seiten, die sie nennen.
- Der Suchtext jedes Eintrags liegt fertig in `library_search_docs`; Auslöser
  halten ihn aktuell. Neu aufbauen:
  `select library_index(k) from unnest(array['topic','card','source','plate']) k`.
- Grenze: Verschiedene Wörter werden nicht gleichgesetzt. „Helm Bezug“ findet
  „Helmüberzug“ nur, weil die Seite „Helm Bezug“ unter `suchbegriffe` führt.

## 8 In der Datenbank

| Tabelle | Inhalt |
|---|---|
| `library_presentations` | Darstellungen |
| `library_sources` | Quellenregister (`rights_status`: `free`, `internal`, `open`) |
| `library_plates` | Bildtafeln |
| `library_cards` | Belegkarten (`status`: `draft`, `checked`, `image_missing`, `image_replace`) |
| `library_findings` | Fundstellen, je Karte in Reihenfolge |
| `library_images` | welcher Bild- oder Modellpfad zu welcher Datei in SharePoint gehört, mit Grösse |
| `library_pages` | freie Seiten |
| `library_history` | Verlauf, nur für die Pflege lesbar |
| `library_settings` | Adresse der SharePoint-Website und Ordner; dazu das Laufwerk, das `library-files` sich merkt |
| `library_shares` | Freigabelinks: Umfang, Ablauf, Auswahl der Bilder, zuletzt geöffnet; nur für die Pflege lesbar |
| `library_file_texts` | Zwischenspeicher der Texte aus SharePoint, nur für den Server; darf geleert werden |
| `library_chapters` | ausgearbeitete Kapitel (`status`: `draft`, `ready`; `data`: Figur, Auslage, Liste) |
| `library_topics` | Themenseiten; `summary` ist die herausgezogene Kurzantwort |
| `library_search_docs` | Suchtext je Eintrag, aus den Einträgen berechnet |
| `library_list_versions` | Stand jeder Liste, von Auslösern geschrieben; daran erkennt der Browser, ob seine gemerkten Listen noch gelten |

Darstellungen tragen `chapters` (mit `status`, `text`), `roles` und
`image`, Themenseiten `grp` und `frame`, Seiten `frequent`, Karten `topics` und `roles`,
Tafeln `year`, `dating_origin`, `situation` und `shows` (Werte wie in den
Kopfdaten).

Funktionen: `library_import(art, kopfdaten, text)`, `library_import_batch(einträge)`
(mehrere auf einmal), `library_search(begriff)`
(Abschnitt 7), `library_section(text, überschrift)`, `library_fold(text)`,
`library_version()` (je Liste ein Kennzeichen, das sich mit jeder Änderung
ändert). Der Browser hebt die Listen der Bibliothek auf dem Gerät auf und lädt
nur neu, was sich danach geändert hat; beim Abmelden löscht er sie. Bei Gästen
bleibt nichts auf dem Gerät.
Gäste lesen nur über `library_share_open(schlüssel)` und
`library_share_read(schlüssel, teil, filter)`; an die Tabellen kommen sie nicht.
Edge Function `library-files`: `status`, `scan` (Ordner lesen, auf Wunsch mit
Entwürfen), `urls` (Bildadressen). Migrationen:
`supabase/migrations/20261109100000_wissensbibliothek.sql`,
`supabase/migrations/20261110100000_wissensbibliothek_themen.sql`,
`supabase/migrations/20261110120000_wissensbibliothek_rahmen.sql`.

## 9 Später

- PDF-Fassung von Nachschlagewerk und Leitfaden, wenn die Inhalte zu etwa 95 %
  stehen. Erzeugt wird sie aus der Datenbank, nicht aus Dateien.
- Leitfaden als PDF: Themenseiten in Kapitelreihenfolge, Karten als Anhang mit
  Zeigebild.
- Glossar (Begriffe mit Epoche, Namensfallen markiert), Antwortkarten „Am
  Lagerplatz“.
- Offline am Lagerplatz deckt erst die PDF-Fassung ab.
