# Sicherheit

Was geschützt wird, vor wem, und welche Regeln beim Ändern gelten. Welche Daten
wozu verarbeitet werden, steht in der
[Datenschutz-Checkliste](datenschutz-checkliste.md).

## Was geschützt wird

1. **Mitgliederdaten:** Anschrift, Geburtsdatum, Beitragsstand, Allergien,
   Dokumente. Allergien sind Gesundheitsdaten und besonders heikel.
2. **Abstimmungen:** Eine Stimme zählt richtig, und niemand sieht, wer wie
   gestimmt hat.
3. **Rechte:** Niemand gibt sich selbst mehr, als ihm zusteht.
4. **Dienstschlüssel und Geheimnisse:** Der Service-Role-Schlüssel umgeht alle
   Regeln der Datenbank.
5. **Website und Postfach:** keine fremden Inhalte, kein Versand für Fremde.

## Vor wem

| Wer | Was er kann |
|---|---|
| Besucher ohne Konto | alle öffentlichen Adressen und die Datenbank-Schnittstelle mit dem öffentlichen Schlüssel aufrufen |
| Mitglied | dasselbe mit eigener Anmeldung, auch an der Oberfläche vorbei |
| Mitglied mit Teilrechten | seinen Bereich verwalten, aber nicht mehr |
| Bots | Formulare und Mailversand in großer Zahl auslösen |
| Fremde Inhalte | über Forum, Formulare, Import oder Scans Text und HTML einschleusen |

Nicht abgedeckt: Zugriff auf das Supabase-, GitHub- oder Hosting-Konto selbst.
Diese Konten brauchen eine Anmeldung in zwei Schritten.

## Grenzen

- **Die Oberfläche schützt nichts.** Versteckte Knöpfe und Routen sind Komfort.
  Geprüft wird in der Datenbank oder in der Edge Function.
- **Datenbank:** Zeilenregeln (RLS) auf jeder Tabelle. Rechte fragt
  `has_permission()` ab, nie eine Rollenliste im Code.
- **Edge Functions:** `anmeldung()` und `requirePermission()` aus
  `_shared/authz.ts`. Funktionen mit `verify_jwt = false` in
  `supabase/config.toml` sind von außen offen und prüfen selbst.
- **Automatische Aufrufe** haben je Zweck ein eigenes Geheimnis (Sicherung,
  Tagesmail, Quellen, Einrichtung).

## Regeln beim Ändern

**Datenbank**
- Neue Tabelle: RLS in derselben Migration einschalten, Regeln je Aktion
  schreiben, Rechte von `anon` und `authenticated` auf das Nötige beschränken.
- `SECURITY DEFINER` nur mit festem `search_path`, eigener Rechteprüfung und
  `REVOKE ALL … FROM PUBLIC`.
- Eine Regel für „eigene Zeile ändern“ gilt für alle Spalten. Spalten, die nur
  die Verwaltung ändern darf, brauchen einen Trigger.
- Zählen und Begrenzen mit Sperre in einer Funktion. Eine Zeilenregel sieht
  gleichzeitige Anfragen nicht.

**Edge Functions**
- `alsNutzer` ist der Normalfall. `admin` erst nach der Rechteprüfung und nur,
  wo die Regeln der Datenbank im Weg stehen.
- Offene Funktionen begrenzen Größe und Häufigkeit (`anfrageErlaubt`) und
  verraten nicht, ob es ein Konto gibt.
- Inhalte einer Mail kommen aus der Datenbank oder gehen durch `escapeHtml`.

**Oberfläche**
- HTML aus der Datenbank nur nach DOMPurify ausgeben. Wer den Editor im Forum
  erweitert, erweitert die Erlaubnisliste in `sanitize.ts` mit.
- Alles in `VITE_…` ist öffentlich.

**Geheimnisse**
- Nie ins Repository, in Protokolle oder Fehlermeldungen. Höchstens der Name
  eines fehlenden Geheimnisses wird angezeigt.
- Dieses Repository ist öffentlich. Auch Beispieldaten dürfen keine echten
  Personen enthalten.

## Prüfen

Für jede Änderung an Rechten oder Tabellen drei Fragen mit einem Test
beantworten: Was sieht jemand ohne Konto? Was kann ein einfaches Mitglied direkt
über die Schnittstelle? Was passiert bei zwei gleichzeitigen Anfragen?

## Lücke gefunden

Nicht als öffentliches Issue melden, sondern direkt an die Betreiber der
betroffenen Installation (Impressum).
