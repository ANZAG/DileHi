# Hinweise für die Arbeit am Code

## Arbeitsweise

1. **Fehlendes früh nachfordern.** Fehlen Ziel, Abnahmekriterium, Zugang,
   Testdaten oder eine fachliche Entscheidung, gleich zu Beginn gebündelt danach
   fragen, mit einer Empfehlung je Frage. Was der Code oder die Dokumentation
   beantwortet, selbst nachsehen. Was nicht blockiert, annehmen und die Annahme
   nennen.
2. **Prüfen, bevor etwas fertig heißt.** Vor dem Commit den Skill `verify`
   ausführen und das Ergebnis nennen, auch das, was offen blieb.
3. **Vorher lesen:** [docs/PRODUCT.md](docs/PRODUCT.md) bei neuen Funktionen,
   [docs/DESIGN.md](docs/DESIGN.md) bei Oberfläche und Texten,
   [docs/SECURITY.md](docs/SECURITY.md) bei Datenbank, Rechten und Edge Functions.
4. **Texte klingen nach Mensch, Seiten werden gefunden.** Sichtbare Texte mit dem
   Skill `humanizer` durchsehen, öffentliche Seiten mit den Skills von
   `searchfit-seo`.

## Kommentare

1. **Code erklärt sich selbst.** Namen von Variablen, Funktionen und Typen sagen,
   was etwas ist und tut. Ein Kommentar, der nur wiederholt, was im Code steht,
   entfällt.
2. **Kommentare erklären das Warum** – kurz, und nur dort, wo es sich aus dem Code
   nicht ergibt: eine fachliche Regel, eine Grenze der Datenbank oder eines
   Dienstes, ein Fall, der sonst schiefginge.
3. **Keine Historie, keine Personen.** Kein „Vorher stand hier …“, kein „Seit
   Oktober …“, kein „wie im Probelauf aufgefallen“, keine Namen. Wie es früher
   war, steht in der Git-Historie.
4. **Dokumentation nach Art von JavaDoc** an allem, was exportiert wird und nicht
   selbsterklärend ist:

   ```ts
   /**
    * Liest die Seite zu einer Adresse – mit Übersetzung, wenn es eine gibt.
    *
    * @param slug    Adresse ohne führenden Schrägstrich, z. B. "epochen/1815".
    * @param sprache Zielsprache; ohne Angabe die Ausgangssprache.
    * @returns Die Seite oder `null`, wenn sie nicht veröffentlicht ist.
    */
   ```

   - Erster Satz: was die Funktion, Komponente oder der Typ leistet.
   - `@param`, `@returns`, `@throws` nur, wenn sie etwas sagen, was Name und Typ
     nicht schon sagen.
   - Komponenten: wofür sie da ist; Props werden am Typ beschrieben, wo nötig.
   - Felder eines Typs: ein kurzer `/** … */` direkt darüber.
5. **Innerhalb von Funktionen** `//` für das Warum einer einzelnen Stelle. Keine
   Abschnitts-Überschriften für Dinge, die eine eigene Funktion sein könnten.
6. Sprache: Deutsch, wie im übrigen Code.

Migrationen (`supabase/migrations`) sind eingespielte Geschichte und werden
nicht nachträglich umgeschrieben.

## Compounding Engineering

Wenn ich dich korrigiere oder einen Fehler bei dir sehe:
1. Frag am Ende der Aufgabe: „Soll ich das in die CLAUDE.md aufnehmen?“
2. Wenn ja: Leg einen kurzen Stichpunkt unter `## Lessons learned` an
3. Halte den Lessons-Abschnitt knapp, höchstens 1 Zeile pro Lektion

## CLAUDE.md kurz halten

Diese Datei darf höchstens 80 Zeilen lang werden. Wenn sie zu lang wird:
- Ähnliche Lektionen zusammenfassen
- Veraltete Einträge entfernen
- Kürzungen vorschlagen, direkt löschen ist tabu
