import { useEffect, useLayoutEffect } from "react";
import { vorabzug } from "@/lib/vorabzug";
import { useQuery } from "@tanstack/react-query";
import { woerter, type Words } from "@/lib/organisationsform";
import { einstellungSchluessel, ladeErscheinungsbild } from "@/daten/einstellungen";
import { surfaceColors, hexToHsl, hslToTokens, isDark, readableInk } from "@/lib/farben";
import { loadFonts, schriftStapel } from "@/lib/schriften";
import { iconLinks } from "@/lib/zeichen";
import { galerieAdresse } from "@/daten/ablage";

export interface Branding {
  /** Verein, e. V. oder Interessengemeinschaft – bestimmt die Wortwahl. */
  org_form: string;
  /** Wann der geführte Einrichtungsprozess beendet wurde; null = noch offen. */
  setup_done_at: string | null;
  org_name: string;
  org_short_name: string;
  org_tagline: string | null;
  /** Claim in der Fußzeile des Mitgliederbereichs; ohne ihn steht dort der Untertitel. */
  org_claim?: string | null;
  logo_path: string | null;
  /** Kleines Zeichen für die Kopfleiste; ohne es steht dort das Logo. */
  emblem_path?: string | null;
  /** Der Vereinsname als gezeichneter Schriftzug; ohne ihn steht in der Kopfleiste die Kurzform als Text. */
  wordmark_path?: string | null;
  favicon_path: string | null;
  /** Steht das Logo neben dem Vereinsnamen in der Kopfzeile? */
  logo_in_header: boolean;
  /** Verlinkt {{satzung}} im Aufnahmeantrag auf das hinterlegte Dokument. */
  statutes_link: boolean;
  color_primary: string;
  color_surface: string;
  color_dark: string;
  /** Eigener Ton für gedämpfte Flächen; ohne Angabe aus `color_surface` abgeleitet. */
  color_muted?: string | null;
  /** Schriftfarbe für Hervorhebungen auf hellem Grund; ohne Angabe die Vereinsfarbe. */
  color_accent_text?: string | null;
  seo_description: string | null;
  seo_image_path: string | null;
  website_url: string | null;
  font_headings: string;
  font_body: string;
  // Pflichtangaben fuer Impressum und Datenschutzerklaerung: hier und nicht in
  // app_settings, weil beide Seiten oeffentlich sind.
  org_street: string | null;
  org_zip: string | null;
  org_city: string | null;
  org_country: string | null;
  org_email: string | null;
  org_phone: string | null;
  board_members: string | null;
  register_court: string | null;
  register_number: string | null;
  vat_id: string | null;
  privacy_contact: string | null;
  privacy_officer: string | null;
  hosting_provider: string | null;
  hosting_address: string | null;
  // Beschriftungen im Fussbereich, der auf jeder oeffentlichen Seite steht.
  footer_navigation_label: string;
  footer_legal_label: string;
  /** Welche Gestaltung Besucher der Website sehen: "bisher" oder "neu". */
  website_design?: string;
}

/**
 * Fällt der Aufruf aus, bleibt die Seite benutzbar – nur ohne Namen, damit
 * keine Installation den Namen eines anderen Vereins zeigt. „Verein“ ist
 * dieselbe Vorgabe wie in den Edge Functions (marke() in _shared/einstellungen.ts).
 */
const VORGABE: Branding = {
  org_form: "club",
  // Ohne Antwort keine Aufforderung: Ein Hinweis „richte erst ein“ auf einer
  // laufenden Installation wäre schlimmer als keiner.
  setup_done_at: new Date(0).toISOString(),
  org_name: "Verein",
  org_short_name: "Verein",
  org_tagline: null,
  logo_path: null,
  favicon_path: null,
  logo_in_header: true,
  statutes_link: true,
  color_primary: "#dd9933",
  // Genau das Grau aus index.css, damit sich ohne Einstellung nichts aendert.
  color_surface: "#f4f2ee",
  color_dark: "#1c1917",
  color_muted: null,
  color_accent_text: null,
  seo_description: null,
  seo_image_path: null,
  website_url: null,
  font_headings: "DM Serif Display",
  font_body: "Inter",
  org_street: null,
  org_zip: null,
  org_city: null,
  org_country: null,
  org_email: null,
  org_phone: null,
  board_members: null,
  register_court: null,
  register_number: null,
  vat_id: null,
  privacy_contact: null,
  privacy_officer: null,
  hosting_provider: null,
  hosting_address: null,
  footer_navigation_label: "Navigation",
  footer_legal_label: "Rechtliches",
};

const oeffentlicheAdresse = (pfad: string | null) => (pfad ? galerieAdresse(pfad) : null);

/**
 * Vereinsname, Logo und Farben aus der Datenbank.
 *
 * Die Abfrage geht über public_branding(), nicht direkt auf app_settings: Dort
 * stehen auch Anschrift und Absenderadressen, und die Startseite muss ohne
 * Anmeldung funktionieren.
 */
export function useBranding() {
  const { data } = useQuery({
    queryKey: einstellungSchluessel.erscheinungsbild(),
    queryFn: async (): Promise<Branding> => {
      const row = await ladeErscheinungsbild();
      return row ? { ...VORGABE, ...row } : VORGABE;
    },
    // Der Stand vom Bauen, damit die Seite nicht mit den Vorgaben beginnt.
    // Als veraltet markiert: Abgefragt wird trotzdem sofort.
    initialData: () => {
      const b = vorabzug()?.branding;
      return b ? ({ ...VORGABE, ...b } as Branding) : undefined;
    },
    initialDataUpdatedAt: 0,
    // Ändert sich praktisch nie und wird auf jeder Seite gebraucht.
    staleTime: 60 * 60 * 1000,
    retry: 1,
  });

  const branding = data ?? VORGABE;
  return {
    ...branding,
    logoUrl: oeffentlicheAdresse(branding.logo_path),
    zeichenUrl: oeffentlicheAdresse(branding.emblem_path ?? branding.logo_path),
    schriftzugUrl: oeffentlicheAdresse(branding.wordmark_path ?? null),
    faviconUrl: oeffentlicheAdresse(branding.favicon_path),
    // Das Bild, das bei einem geteilten Link erscheint. Ohne Eintrag keines –
    // besser gar keins als das eines fremden Vereins.
    seoImageUrl: oeffentlicheAdresse(branding.seo_image_path),
  };
}

/**
 * Die Wörter dieser Installation.
 *
 * `const w = useWoerter();` und dann `w.dokumente` statt „Vereinsdokumente“.
 * Kommt aus derselben Abfrage wie Name und Farben, kostet also nichts.
 */
export function useWoerter(): Words {
  return woerter(useBranding().org_form);
}

/**
 * Setzt die Farben und das Symbol im Browsertab.
 *
 * Einmal im Layout aufgerufen. Die Variablen landen am <html>-Element und
 * überschreiben damit die Vorgaben aus index.css – für beide Modi, hell wie
 * dunkel, weil sie eine Stufe spezifischer sind als `:root` bzw. `.dark`.
 */
export function useBrandingAnwenden() {
  const branding = useBranding();
  const { color_primary, color_dark, color_surface, color_muted, color_accent_text, favicon_path, faviconUrl, org_name, org_short_name, font_headings, font_body } = branding;

  // `useLayoutEffect`: vor dem ersten Zeichnen, sonst stünde die Seite einen
  // Augenblick in den Vorgabefarben da.
  useLayoutEffect(() => {
    const wurzel = document.documentElement;
    const primaer = hexToHsl(color_primary);

    if (primaer) {
      const wert = hslToTokens(primaer);
      // Alles, was im Stylesheet denselben Ton benutzt, zieht mit. Sonst
      // bliebe etwa der Fokusrahmen im alten Orange stehen.
      for (const name of ["--primary", "--accent", "--ring", "--sidebar-primary", "--sidebar-ring"]) {
        wurzel.style.setProperty(name, wert);
      }
      const schrift = readableInk(color_primary);
      for (const name of ["--primary-foreground", "--accent-foreground", "--sidebar-primary-foreground"]) {
        wurzel.style.setProperty(name, schrift);
      }
    }

    // Die Vereinsfarbe als Schrift (`text-primary`): Ohne eigenen Ton steht
    // dort die Vereinsfarbe selbst. Ein kräftiges Orange bleibt als Schrift auf
    // hellem Grund blass – wer das ändern will, trägt in der Verwaltung einen
    // eigenen Ton ein. Der gilt nur im hellen Modus: Auf dunklem Grund ist die
    // Vereinsfarbe als Schrift ohnehin kräftig genug, ein abgedunkelter Ton
    // wäre dort zu dunkel.
    const istHell = !wurzel.classList.contains("dark");
    const eigeneSchrift = istHell && color_accent_text ? hexToHsl(color_accent_text) : null;
    const schriftton = eigeneSchrift ?? primaer;
    if (schriftton) wurzel.style.setProperty("--primary-text", hslToTokens(schriftton));

    // Der dunkle Ton ist die Schrift im hellen Modus. Er gilt nur, wenn er
    // wirklich dunkel ist und die Flaeche hell – sonst waere die Schrift
    // unlesbar, und bei dunkler Flaeche entscheidet die Flaeche.
    const dunkel = hexToHsl(color_dark);
    const flaecheIstDunkel = isDark(color_surface);
    if (dunkel && isDark(color_dark) && !flaecheIstDunkel) {
      wurzel.style.setProperty("--foreground", hslToTokens(dunkel));
    } else if (flaecheIstDunkel) {
      wurzel.style.setProperty("--foreground", readableInk(color_surface));
      wurzel.style.setProperty("--muted-foreground", readableInk(color_surface));
    }

    // Aus einer Angabe Kasten, Grund, gedaempfte Flaeche und Rahmen. Der
    // dunkle Modus staffelt andersherum, sonst saehe die Seite aus wie ein Negativ.
    const istDunklerModus = wurzel.classList.contains("dark");
    const flaechen = surfaceColors(color_surface, istDunklerModus, color_muted);
    if (flaechen) {
      for (const [name, wert] of Object.entries(flaechen)) {
        wurzel.style.setProperty(name, wert);
      }
      // Schrift auf den Flaechen: Was auf dem Kasten lesbar ist, ist es auch
      // auf dem Grund – die beiden liegen nur zwei Helligkeitsstufen
      // auseinander.
      const schrift = readableInk(color_surface);
      for (const name of ["--card-foreground", "--popover-foreground", "--secondary-foreground"]) {
        wurzel.style.setProperty(name, schrift);
      }
    }
  }, [color_primary, color_dark, color_surface, color_muted, color_accent_text]);

  useLayoutEffect(() => {
    loadFonts([font_headings, font_body]);
    const wurzel = document.documentElement;
    // Geladene Schriften in Anführungszeichen, Systemschriften mit ihrer
    // Ausweichkette – beides regelt `schriftStapel`.
    wurzel.style.setProperty("--schrift-ueberschrift", schriftStapel(font_headings));
    wurzel.style.setProperty("--schrift-text", schriftStapel(font_body));
  }, [font_headings, font_body]);

  // Alle Icon-Links werden ersetzt, nicht einer umgebogen: Sonst stünde neben
  // dem hochgeladenen Bild das mitgelieferte zur Auswahl, und der Browser entschiede.
  // Steht das aktuelle Symbol schon im HTML, bleibt es bei dessen festen Adressen:
  // Suchmaschinen erwarten, dass sich die Adresse eines Symbols nicht ändert.
  useEffect(() => {
    if (favicon_path && vorabzug()?.symbol === favicon_path) return;
    document.querySelectorAll("link[rel~='icon']").forEach((el) => el.remove());
    for (const z of iconLinks(faviconUrl)) {
      const el = document.createElement("link");
      el.rel = z.rel;
      el.href = z.href;
      if (z.type) el.type = z.type;
      document.head.append(el);
    }
  }, [favicon_path, faviconUrl]);

  // Wie die Anwendung heisst, wenn jemand sie auf den Startbildschirm legt.
  // Das Manifest ist eine feste Datei und kennt den Verein nicht; auf dem
  // iPhone zaehlt ohnehin dieses Meta-Feld.
  useEffect(() => {
    const name = (org_short_name || org_name || "").trim();
    if (!name) return;
    const meta = document.querySelector<HTMLMetaElement>(
      "meta[name='apple-mobile-web-app-title']"
    );
    if (meta) meta.content = name;
  }, [org_short_name, org_name]);

  return { ...branding, org_name };
}
