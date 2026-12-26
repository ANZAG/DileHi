# Hinweise für die Arbeit am Code

## Arbeitsweise

1. **Fehlendes früh nachfordern.** Fehlen Ziel, Abnahmekriterium, Zugang,
   Testdaten oder eine fachliche Entscheidung, gleich zu Beginn gebündelt danach
   fragen, mit einer Empfehlung je Frage. Was der Code oder die Dokumentation
   beantwortet, selbst nachsehen. Was nicht blockiert, annehmen und die Annahme
   nennen.
2. **Prüfen, bevor etwas fertig heißt.** Vor dem Commit den Skill `verify`
   ausführen und das Ergebnis nennen, auch das, was offen blieb.
3. **Aus Korrekturen lernen.** Wird ein Fehler korrigiert, der wieder passieren
   kann, eine kurze Regel für diese Datei vorschlagen. Lässt sie sich maschinell
   prüfen, lieber als Lint-Regel, Test oder Hook.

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
