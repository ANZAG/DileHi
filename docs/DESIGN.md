# Gestaltung und Sprache

Die Werte selbst stehen in `src/index.css` und `tailwind.config.ts`. Hier steht,
wie sie verwendet werden.

## Farben und Schrift

- **Nur über Variablen.** Farben und Schriften kommen aus den Vereinsdaten.
  Feste Farbwerte passen zu keinem zweiten Verein.
- **Vereinsfarbe als Schrift** ist `text-primary`, als Fläche `bg-primary`. Das
  sind zwei Töne, weil eine helle Vereinsfarbe als Schrift oft unlesbar ist.
- **Zustände** (`zustand-gut`, `-warnung`, `-fehler`, `-info`) immer als Satz aus
  Schrift, Fläche und Rand. Der Kontrast von 4,5 : 1 wird getestet.
- **Hell und dunkel** gehören beide zur Prüfung.
- Zustände nie allein durch Farbe zeigen, immer auch durch Text oder Symbol.

## Bausteine

Vorhandenes aus `src/components/ui` verwenden, bevor etwas Neues entsteht:

| Wofür | Baustein |
|---|---|
| Beschriftung mit Eingabefeld | `Feld` |
| Nachfrage vor dem Löschen | `rueckfrage.tsx` |
| Erklärung ohne Platz | `InfoKnopf`, nicht `title` |
| Ein- und ausklappen | `wegklappen.tsx` |
| Reihenfolge ändern | `sortierbar.tsx` |

## Bedienung

- Alles geht mit Tastatur, Finger und Screenreader. Der Fokus bleibt sichtbar.
- Ab 390 px Breite ohne seitliches Schieben.
- Bewegung ist kurz (200 bis 300 ms), erklärt einen Wechsel und entfällt bei
  `prefers-reduced-motion`.
- Leere Listen sagen, was hier stehen wird und wie man anfängt.
- Eine Rückfrage nennt den betroffenen Eintrag und was mit ihm verschwindet.

## Was nach Baukasten aussieht

Vermeiden: Farbverläufe ohne Anlass, Karten in Karten, ein Symbol vor jeder
Überschrift, drei gleiche Kästen nebeneinander als Füllung, überall Schatten und
große Rundungen. Fotos des Vereins und echte Inhalte tragen die Seite.

## Sprache

- **Anrede:** Mitglieder und Interessierte mit Du, Veranstalter mit Sie.
- **Konkret statt feierlich.** Jahr, Ort, Gegenstand und Tätigkeit statt
  „Leidenschaft“, „erlebbar machen“ oder „eine Brücke schlagen“.
- **Muster maschineller Texte weglassen:** „nicht nur …, sondern auch“,
  Dreierreihungen, Gedankenstriche als Bindemittel, rhetorische Fragen als
  Einstieg, Schlusssätze, die den Absatz wiederholen.
- **Knöpfe** sagen, was passiert: „Termin zusagen“, nicht „Absenden“.
- **Fehlermeldungen** sagen, was los ist und was hilft, ohne Schuldzuweisung.

| So nicht | Sondern |
|---|---|
| Wir machen Geschichte mit Leidenschaft lebendig. | Wir stellen Menschen aus dem Nassauer Land um 1300, 1815 und 1916/17 dar. |
| Entdecke spannende Einblicke! | Unsere nächsten öffentlichen Auftritte |

Neue sichtbare Texte mit dem Skill `humanizer` gegenlesen. Fakten, Zitate und
Quellenangaben bleiben dabei unverändert.

## Auffindbarkeit

- Jede öffentliche Seite hat `<SEO />` mit eigenem Titel und eigener
  Beschreibung, genau eine Hauptüberschrift und Bilder mit Alternativtext.
- Der Titel sagt, was auf der Seite steht, in Worten, nach denen jemand sucht.
- Mitgliederbereich und Anmeldung gehören nicht in Suchmaschinen.
- `npm run seo:check` prüft die Grundlagen. Inhalt und Suchabsicht prüfen die
  Skills von `searchfit-seo`.
