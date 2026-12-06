/**
 * Adressen, die nach draußen gehen.
 *
 * Kalender-Abos und Einbindungen stehen in fremden Geräten und Seiten. Zeigten
 * sie direkt auf die Edge Functions, gingen sie mit jedem Umzug der Datenbank
 * unbemerkt kaputt. Deshalb laufen sie über die eigene Seite (`/kalender/…`,
 * `/einbindung/…`); die Weiterleitung steht in `public/.htaccess` (Apache) und
 * `public/_redirects` (Netlify, Cloudflare Pages), ihr Ziel setzt der Build ein
 * (vite.config.ts).
 */

/** Die Stelle in .htaccess, robots.txt und _redirects, die der Build füllt. */
export const FUNCTIONS_PLACEHOLDER = "__FUNCTIONS_URL__";

export const CALENDAR_PUBLIC_PATH = "/kalender/veranstaltungen.ics";
export const CALENDAR_PERSONAL_PATH = "/kalender/meine-termine.ics";
export const EMBED_PATH = "/einbindung";
/** Sitemap und llms.txt liegen an ihren üblichen Adressen, werden aber aus der Datenbank gebaut. */
export const SITEMAP_PATH = "/sitemap.xml";
export const LLMS_PATH = "/llms.txt";

/** Die Adresse der Edge Functions eines Projekts. */
export function functionsUrl(supabaseUrl: string): string {
  return `${supabaseUrl.replace(/\/$/, "")}/functions/v1`;
}

/** Setzt die Adresse der Funktionen in .htaccess oder robots.txt ein. */
export function fillFunctionsUrl(text: string, supabaseUrl: string): string {
  return text.split(FUNCTIONS_PLACEHOLDER).join(functionsUrl(supabaseUrl));
}

export interface CalendarUrls {
  /** webcal:// öffnet das Kalenderprogramm und richtet das Abo ein. */
  subscribe: string;
  /** https:// zum Herunterladen – webcal:// taugt dafür nicht. */
  download: string;
}

/**
 * Adressen des öffentlichen und, mit `token`, des persönlichen Kalenders.
 *
 * Das `.ics` am Ende ist Pflicht: Outlook nimmt keine Abo-Adresse ohne diese Endung an.
 */
export function calendarUrls(origin: string, token?: string | null): {
  public: CalendarUrls;
  personal: CalendarUrls | null;
} {
  const base = origin.replace(/\/$/, "");
  const webcal = base.replace(/^https?:\/\//, "webcal://");
  const pair = (path: string): CalendarUrls => ({ subscribe: `${webcal}${path}`, download: `${base}${path}` });
  return {
    public: pair(CALENDAR_PUBLIC_PATH),
    personal: token ? pair(`${CALENDAR_PERSONAL_PATH}?token=${encodeURIComponent(token)}`) : null,
  };
}

/** Die Adresse einer Einbindung, ohne Endung (.js, .html) und ohne Parameter. */
export function embedUrl(origin: string, resource: string): string {
  return `${origin.replace(/\/$/, "")}${EMBED_PATH}/${resource}`;
}
