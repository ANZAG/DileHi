import type { useErscheinungsbild } from "./useErscheinungsbild";

/** Eine Zeile app_settings, so wie diese Seite sie pflegt. */
export interface Einstellungen {
  org_name: string;
  org_short_name: string;
  org_tagline: string | null;
  org_street: string | null;
  org_zip: string | null;
  org_city: string | null;
  org_email: string | null;
  org_phone: string | null;
  website_url: string | null;
  logo_path: string | null;
  favicon_path: string | null;
  logo_in_header: boolean;
  color_primary: string;
  color_surface: string;
  color_dark: string;
  color_muted: string | null;
  color_accent_text: string | null;
  font_headings: string;
  font_body: string;
  seo_description: string | null;
  mail_from_address: string | null;
  mail_from_name: string | null;
  mail_reply_to: string | null;
  mail_transport: string;
  file_storage: "supabase" | "sharepoint";
  sharepoint_site_url: string | null;
  is_nonprofit: boolean;
  tax_office: string | null;
  tax_number: string | null;
  exemption_notice_kind: "exemption" | "assessment_60a" | null;
  exemption_notice_date: string | null;
  exemption_notice_period: string | null;
  tax_purposes: string | null;
  fees_deductible: boolean;
  volunteer_allowance: number;
  trainer_allowance: number;
  calendar_timezone: string;
  contribution_model: string;
  contribution_retention_years: number;
  bank_recipient: string | null;
  bank_iban: string | null;
  bank_bic: string | null;
}

/** Was die Abschnitte von der Seite bekommen: Zustand, Entwurf und die Helfer dazu. */
export type Erscheinungsbild = Omit<ReturnType<typeof useErscheinungsbild>, "entwurf"> & {
  entwurf: Einstellungen;
  setze: (patch: Partial<Einstellungen>) => void;
  ungespeichert: boolean;
  bildAdresse: (pfad: string | null) => string | null;
};
