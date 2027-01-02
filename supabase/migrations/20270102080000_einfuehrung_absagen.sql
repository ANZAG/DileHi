-- Die Einführung zu den Veranstaltungen nennt auch das Absagen: Es geht jetzt
-- bei jedem Termin, nicht nur bei denen mit Anmeldeformular.
--
-- Hat der Verein den Text selbst geändert, bleibt seiner stehen; er bekommt nur
-- den neuen Auslieferungszustand zum Zurückholen.
UPDATE public.onboarding_steps
SET text = CASE WHEN onboarding_steps.text IS NOT DISTINCT FROM defaults->>'text' THEN neu.text ELSE onboarding_steps.text END,
    defaults = jsonb_set(defaults, '{text}', to_jsonb(neu.text))
FROM (VALUES (
  'Ein Tipp genügt, und ändern kannst du deine Antwort jederzeit. Sag auch ab, wenn du nicht kommst: Dann weiß die Leitung, dass du den Termin gesehen hast. Will der Verein vorher etwas wissen, heißt der Knopf „Anmelden“ und führt dich durch die Fragen.'
)) AS neu (text)
WHERE key = 'v_zusagen';
