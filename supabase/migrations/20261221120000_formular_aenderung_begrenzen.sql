-- Änderungen an einer Formular-Anmeldung bekommen dieselben Grenzen wie die
-- Anmeldung selbst (20261123230000_formulare_bremsen.sql). Die Funktion ist
-- ohne Anmeldung aufrufbar; wer ein Bearbeitungstoken hat, konnte bisher
-- beliebig viele und beliebig grosse Antworten hineinschreiben.

CREATE OR REPLACE FUNCTION public.update_response_by_edit_token(_edit_token text, _name text, _email text, _answers jsonb)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  _response_id uuid;
  _answer jsonb;
BEGIN
  IF length(COALESCE(_name, '')) > 200 OR length(COALESCE(_email, '')) > 320 THEN
    RAISE EXCEPTION 'Name oder E-Mail zu lang';
  END IF;
  IF _answers IS NULL OR jsonb_typeof(_answers) <> 'array'
     OR jsonb_array_length(_answers) > 300 OR pg_column_size(_answers) > 200000 THEN
    RAISE EXCEPTION 'Antwort zu umfangreich';
  END IF;
  -- Großzügiger als bei neuen Anmeldungen: Wer korrigiert, speichert oft
  -- mehrmals hintereinander.
  IF NOT public.anfrage_erlaubt('formular-aendern', 60, interval '1 hour') THEN
    RAISE EXCEPTION 'Zu viele Änderungen in kurzer Zeit – bitte später noch einmal versuchen';
  END IF;

  SELECT r.id INTO _response_id
  FROM event_form_responses r
  JOIN event_forms f ON f.id = r.form_id
  WHERE r.edit_token = _edit_token AND f.is_open = true;

  IF _response_id IS NULL THEN
    RAISE EXCEPTION 'Anmeldung nicht gefunden oder Formular geschlossen';
  END IF;

  UPDATE event_form_responses SET respondent_name = _name, respondent_email = _email, updated_at = now()
  WHERE id = _response_id;

  DELETE FROM event_form_answers WHERE response_id = _response_id;

  FOR _answer IN SELECT * FROM jsonb_array_elements(_answers)
  LOOP
    INSERT INTO event_form_answers (response_id, field_id, value)
    VALUES (_response_id, (_answer->>'field_id')::uuid, _answer->'value');
  END LOOP;
END;
$function$;
