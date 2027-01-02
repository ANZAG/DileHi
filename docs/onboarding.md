# Erste Schritte

Was jemand sieht, der zum ersten Mal im Mitgliederbereich steht. Die Texte
beschreiben die neue Ansicht (`src/neu`). In der bisherigen, zu der man im
Kontomenü zurückwechseln kann, wird keine Einführung angeboten: Ihre Knöpfe
liegen woanders, und die Erklärung zeigte ins Leere.

| Datei / Tabelle                    | Inhalt                                             |
| ---------------------------------- | -------------------------------------------------- |
| `onboarding_steps`                 | Die Inhalte. Pflegbar unter Verwaltung → System.    |
| `onboarding_help`                  | Die Erklärungen hinter dem Fragezeichen am Feld.    |
| `onboarding_completed_tasks()`     | Woran die Anwendung erkennt, dass etwas getan ist.  |
| `useOnboarding.ts`                 | Der Stand für die angemeldete Person.               |
| `NeuHier.tsx`                      | Das Angebot als Streifen, und das Fragezeichen.     |
| `OnboardingTour.tsx`               | Die Führung mit Hervorhebung.                       |
| `ErsteSchritte.tsx`                | Die Aufgabenliste im Profil.                        |
| `Hilfe.tsx`                        | Das Fragezeichen am Feld.                           |

## Zwei Ebenen

**Der Rundgang** (`tour = 'start'`) geht einmal über die Startseite, in der
Reihenfolge der Leiste (`BEREICHE` in `useBereiche.ts`), mit ein bis drei Sätzen
je Bereich. Danach kommen Verwaltung, Kontomenü und der eigene Beitrag, der nur
im Kontomenü steht; die Führung öffnet es dafür. Er wechselt die Seite
nicht — wer zwölfmal umgeleitet wird, hat danach keinen Überblick, sondern
Kopfschmerzen. Der letzte Schritt springt ins Profil, weil das der erste
sinnvolle Handgriff ist.

**Die Bereichstouren** erklären, wie man in einem Bereich arbeitet, und laufen
nur dort:

| Tour              | Wo                        | Für wen                       |
| ----------------- | ------------------------- | ----------------------------- |
| `veranstaltungen` | Veranstaltungen           | alle                          |
| `versammlungen`   | Versammlungen, sobald eine angesetzt ist | alle           |
| `anmeldeformular` | Formularbauer             | wer den Termin leitet         |
| `auswertung`      | Planung einer Veranstaltung | alle, die sie sehen; zwei Schritte nur mit `events.moderate` |
| `abstimmungen`    | Abstimmungen              | `elections.manage`            |
| `verwaltung`      | Verwaltung                | `admin.access` und mehr       |
| `seiten`          | Seiteneditor              | `site.content_edit`           |

Was selbsterklärend ist, bekommt keine eigene Tour. Forum, Abstimmungen und
Bibliothek nennt der Rundgang, Dokumente, Quellen und Mitgliederkarte nicht.

Ihre Schritte haben **keine Route**. Eine Bereichstour läuft dort, wo sie
gestartet wurde; mit einer Route hätte der Schritt über die Speicherleiste den
Formularbauer verlassen, in dem er gerade erklärt, worauf man beim Speichern
achten muss. Navigieren ist Sache des Rundgangs, und selbst der tut es nur
einmal, ganz am Ende.

## Erklärt wird am Bildschirm, nicht an Bildern

Die Veranstaltungstour öffnet den obersten echten Termin und erklärt daran.
Ein Bildschirmfoto wäre einfacher gewesen und dreimal falsch: Es veraltet mit
der nächsten Änderung, zeigt unsere Farben statt der des Vereins und unsere
Beispieldaten statt seiner.

Damit ein Anker sichtbar wird, der hinter einem Reiter oder in einem
zugeklappten Eintrag liegt, sagt die Führung vorher an, worauf sie zielt (siehe
unten). Die Terminliste hört zu und klappt den obersten Termin auf, die
Verwaltung öffnet die passende Gruppe, das Kontomenü geht auf.

Die erste Fassung hatte beides in einer Kette: dreißig Schritte quer durch die
Anwendung. Schritt 2 war eine Aufgabe im Profil, Schritt 3 eine
Bereichsvorstellung, Schritt 5 wieder eine Aufgabe im Profil. Jeder Schritt war
für sich richtig, und niemand hatte die Reihenfolge je als Erzählung gelesen.

## Wie eine Tour angeboten wird

Nichts startet von selbst. Stattdessen steht über dem Inhalt ein Streifen:

```tsx
<NeuHier tour="veranstaltungen" text="Neu hier? Zwei Minuten, dann weisst du, wie das läuft." />
```

Er erscheint nur, solange die Tour unberührt ist. Wer einen Schritt gesehen
oder das Angebot weggeklickt hat, bekommt ihn nicht wieder. Erreichbar bleibt
die Tour über das Fragezeichen im Kopf des Bereichs:

```tsx
<TourKnopf tour="veranstaltungen" />
```

Ändert sich ein Bereich so, dass auch Erfahrene einen Blick brauchen, bekommt
der Streifen einen `anlass`. Dann erscheint er jedem einmal, auch wenn die Tour
schon bekannt ist. So kündigt die Startseite die neue Ansicht an.

Ein Streifen fragt, ein Overlay übernimmt. Wer gerade etwas vorhatte, soll
weiterarbeiten können.

## Warum eine Aufgabe kein Kästchen hat

Ein Schritt mit `task` ist etwas, das jemand tut. Ob es getan ist, weiß die
Datenbank: Der Name steht da, ein Zelt ist eingetragen, es gibt eine Zusage.
`onboarding_completed_tasks()` sieht nach.

Deshalb gibt es dort nichts zum Anklicken. Ein Häkchen, das man setzen kann,
ohne die Sache getan zu haben, wäre nur eine höflichere Diashow.

Wen eine Aufgabe nicht betrifft, der blendet sie aus. Die Aufgabenliste steht
im Profil, nicht auf der Startseite: Die meisten Punkte erledigt man genau
dort, und die Startseite soll den Überblick zeigen und keine Hausaufgaben.

Die **Einrichtungsaufgaben** eines frisch aufgesetzten Vereins — Logo, Name,
erste Seite, erstes Mitglied — stehen bewusst nicht in dieser Liste. Das ist
die Installation und nicht die Sache eines Mitglieds; sie bekommt einen
eigenen Ablauf.

## Einen Schritt hinzufügen

Eine Zeile in `onboarding_steps`:

| Spalte       | Bedeutung                                                         |
| ------------ | ----------------------------------------------------------------- |
| `tour`       | Zu welcher Führung er gehört: `start` oder ein Bereichsname.       |
| `permission` | Nur mit diesem Recht sichtbar. Leer = für alle.                    |
| `module`     | Nur bei eingeschaltetem Modul. Leer = immer.                       |
| `anchor`     | Das Element mit `data-tour="<anchor>"` wird hervorgehoben.          |
| `route`      | Auf welcher Seite der Schritt liegt.                               |
| `task`       | Gesetzt = echte Aufgabe. Braucht einen Zweig in `onboarding_completed_tasks()`. |

Es gibt **keine** Rollenabfrage. Wer eine eigene Rolle „Zeugwart" anlegt und
ihr das passende Recht gibt, bekommt den Schritt.

Bei Aufgaben lieber großzügig prüfen. Eine Aufgabe, die sich nie abhaken lässt,
weil ein selten benutztes Feld fehlt, ist schlimmer als gar keine.

## Einen Anker setzen

`data-tour="..."` an das Element, das gemeint ist. Findet die Führung den Anker
nicht, steht die Karte in der Mitte — ein fehlender Anker ist ein
Schönheitsfehler, kein Fehler.

Liegt das Ziel hinter etwas Zugeklapptem (die Gruppen der Verwaltung am Handy),
muss es sich öffnen. Dafür sagt die Führung vorher an, worauf sie zielt:

```ts
window.dispatchEvent(new CustomEvent("tour-anker", { detail: { anker } }));
```

Wer das Ziel zeigen kann, hört zu und öffnet es. Nach dem Schritt kommt dasselbe
Ereignis mit `anker: null`; was nur dafür offen war, geht dann wieder zu.

## Hilfe am Feld

```tsx
<Label>Zeltmasse <Hilfe k="zeltmasse" /></Label>
```

Zwei Sätze dort, wo die Frage entsteht. Gibt es zum Schlüssel keinen Text,
erscheint gar nichts: Ein Fragezeichen, das nichts erklärt, ist schlimmer als
keines.

Der Unterschied zur Einführung: Eine Einführung ruft man beim fünften Mal nicht
mehr auf. Das Fragezeichen steht dort, wo die Frage entsteht, und bleibt dort.

Ein Test prüft beide Richtungen — jedes Fragezeichen hat einen Text, und jeder
Text wird auch irgendwo gezeigt. Sonst gibt es entweder ein Fragezeichen, das
sich nicht öffnet, oder einen Text, den nur die Verwaltung kennt.

## Was gemerkt wird, und wo

Alles in `user_tours`, also in der Datenbank und nicht im Browser. Ein
Gerätewechsel soll die Einführung weder zurückholen noch verlieren.

| Schlüssel         | Bedeutung                                    |
| ----------------- | -------------------------------------------- |
| `<key>`           | Diesen Schritt hat die Person gesehen.       |
| `aufgabe:<key>`   | Diese Aufgabe betrifft sie nicht.            |
| `streifen:<tour>` | Das Angebot in diesem Bereich ist weg.       |

## Warum die Inhalte in der Datenbank stehen

Solange die Texte im Quelltext standen, war die Einführung für jeden anderen
Verein falscher Inhalt: unsere Formulierungen über unsere Bereiche.

Nicht anpassbar sind `tour`, `permission`, `module`, `anchor`, `route` und `task`.
Das sind Verkabelungen zum Programm, keine Inhalte — ein Anker, den jemand
umbenennt, zeigt auf nichts mehr. Zu jedem Text gibt es einen Weg zurück auf
den Auslieferungszustand.

## Was der Test prüft

`src/test/onboarding.test.ts` vergleicht die Migration mit dem Markup: zu jedem
Anker ein Element, zu jeder Aufgabe ein Zweig in `onboarding_completed_tasks()`, zu
jedem Zeichennamen ein Zeichen. Dazu zwei Dinge, die nicht zurückkommen
sollen: kein Start von selbst, kein Abhaken von Hand — und dass der Rundgang
die Kacheln in genau der Reihenfolge hervorhebt, in der sie auf der Startseite
stehen.

Siehe auch [module.md](module.md) — ein Schritt zu einem abgeschalteten Modul
wird nicht gezeigt.
