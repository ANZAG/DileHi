/**
 * So lang muss ein neues Passwort mindestens sein. Durchgesetzt wird es von
 * Supabase Auth; derselbe Wert steht dafür in `.github/workflows/supabase.yml`
 * („Anmeldung einstellen“). Ältere, kürzere Passwörter gelten weiter.
 */
export const PASSWORT_LAENGE = 8;
