# Die neue Website vorbereiten und freischalten

Die öffentliche Website kann in einer zweiten Fassung vorbereitet werden,
während die bisherige unverändert online bleibt. Umgeschaltet wird mit einem
Knopf, zurück ebenso.

## Für alle, die Seiten pflegen

**Verwaltung → Öffentliche Website → Neue Website** zeigt, was vorbereitet ist.

- **Vorschau ansehen** öffnet die neue Website im Ganzen. Sehen kann sie nur,
  wer angemeldet ist und Seiten bearbeiten darf oder das Recht „Neue Website
  vorab ansehen“ hat, zu Beginn der ganze Vorstand; oben steht ein Hinweis.
- **Bearbeiten** führt je Seite in den gewohnten Editor. „Übernehmen“ sichert
  den Stand für die neue Website, veröffentlicht ihn aber nicht.
- **Termine** erscheinen auf der Startseite nur, solange öffentliche Termine
  anstehen. Sonst fehlt der Abschnitt samt Überschrift.
- `{{mitglieder}}`, `{{beitrag}}` und `{{zeiten}}` im Text werden beim Anzeigen
  zu aktuellen Werten: Mitglieder mit Rolle ohne Ausgetretene, Jahresbeitrag und
  Zahl der Kategorien unter Verwaltung → Kategorien.
- **Übersetzungen nachziehen** übersetzt nur, was sich im Deutschen seit der
  letzten Übersetzung geändert hat. Durchgesehene Sätze bleiben stehen.
- **Für alle freischalten** muss gehalten werden. Danach baut der Server die
  Website neu; bis Suchmaschinen und Linkvorschauen den neuen Stand sehen,
  vergehen einige Minuten.
- **Zur bisherigen Website zurück** stellt den alten Stand wieder her, mit allen
  Texten und Übersetzungen.

Freischalten und zurückschalten verlangt das Recht „Seitenaufbau und Menü ändern“.

## Für alle, die eine Installation betreuen

- Die vorbereiteten Seiten liegen in `site_pages` unter `neu/<adresse>`. Beim
  Umschalten tauscht `switch_website_design()` die Adressen in einem Schritt:
  Aus `verein` wird `bisher/verein`, aus `neu/verein` wird `verein`.
  Eine Prüfung der Tabelle verhindert, dass Seiten unter `neu/` oder `bisher/`
  veröffentlicht werden.
- Seiten ohne neues Gegenstück (Impressum, Datenschutz) behalten ihren Inhalt
  und bekommen nur die neue Gestaltung.
- Bilder der neuen Website haben `site_images.design = 'neu'`. Bis zum
  Umschalten liefert die Datenbank sie nur an Berechtigte aus.
- Die geltende Fassung steht in `app_settings.website_design`.
- Der Neubau läuft über die Edge Function `website-bauen`. Sie braucht dasselbe
  GitHub-Geheimnis wie `quellen-anstossen`. Fehlt es, erledigt es der
  nächtliche Lauf.
- Seiten, Bilder und Übersetzungen lassen sich über den MCP-Zugang einspielen:
  `seitenentwurf_speichern` mit einer Adresse unter `neu/` liefert eine zwölf
  Stunden gültige Ablageadresse. Die Aufträge beschreibt
  `supabase/functions/datei/website.ts`.
