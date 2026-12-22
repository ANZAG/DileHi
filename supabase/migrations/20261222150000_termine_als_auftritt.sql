-- Vergangene öffentliche Termine, bei denen der Verein mitgewirkt hat, zeigt
-- der Baustein „Auftritte“ auf der Website. Ein Haken am Termin genügt; ob
-- ein öffentlicher Termin ein Auftritt war oder nur ein Messebesuch, weiss
-- nur, wer ihn einträgt.
ALTER TABLE public.events
  ADD COLUMN als_auftritt boolean NOT NULL DEFAULT false,
  ADD COLUMN veranstalter text,
  ADD COLUMN veranstalter_url text;

-- Die Adresse wird auf der Website zum Link; javascript: und Ähnliches
-- gehören nicht hinein, auch wenn jemand am Formular vorbei schreibt.
ALTER TABLE public.events
  ADD CONSTRAINT events_veranstalter_url_form CHECK (veranstalter_url ~* '^https?://');

-- Die Website liest ohne Anmeldung; was sie sehen darf, regelt weiter
-- „Anyone can view public events“.
CREATE INDEX IF NOT EXISTS events_auftritte_idx
  ON public.events (start_date DESC) WHERE is_public AND als_auftritt;

INSERT INTO public.onboarding_help (key, text, title, defaults) VALUES (
  'termin_auftritt',
  'Der Termin erscheint, sobald er vorbei ist, auf der Website in der Liste „Wo wir schon waren“ – mit Jahr, Ort und Veranstalter. Nur ankreuzen, wenn der Verein dort mitgewirkt hat, nicht bei einem Besuch.',
  'Als Auftritt zeigen',
  '{"text": "Der Termin erscheint, sobald er vorbei ist, auf der Website in der Liste „Wo wir schon waren“ – mit Jahr, Ort und Veranstalter. Nur ankreuzen, wenn der Verein dort mitgewirkt hat, nicht bei einem Besuch.", "titel": "Als Auftritt zeigen"}'
) ON CONFLICT DO NOTHING;
