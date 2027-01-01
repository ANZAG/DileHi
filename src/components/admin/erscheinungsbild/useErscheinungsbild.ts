import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { beitragsstufenSchluessel } from "@/daten/beitragsstufen";
import { aendereEinstellungen, einstellungSchluessel, ladeEinstellungen } from "@/daten/einstellungen";
import { fristSchluessel } from "@/daten/fristen";
import { useToast } from "@/hooks/use-toast";
import { useBranding, useWoerter } from "@/hooks/useBranding";
import { useAuth } from "@/hooks/useAuth";
import { invokeFunction } from "@/lib/functionError";
import { type Einstellungen } from "./typen";
import { sichererName } from "@/lib/dateiname";
import { legeDateiAb } from "@/daten/ablage";
import { fehlermeldung } from "@/lib/fehlermeldung";

/** Was die Abschnitte von der Seite bekommen: Zustand, Entwurf und die Helfer dazu. */
export type Erscheinungsbild = Omit<ReturnType<typeof useErscheinungsbild>, "entwurf"> & {
  entwurf: Einstellungen;
  setze: (patch: Partial<Einstellungen>) => void;
  ungespeichert: boolean;
  bildAdresse: (pfad: string | null) => string | null;
};

/**
 * Die Felder, die diese Maske pflegt — und nur die.
 *
 * Der Entwurf kommt aus `select("*")` und enthält auch Spalten, die anderswo
 * gepflegt werden (Organisationsform, Einrichtungsstand); ganz gespeichert,
 * schriebe er dort veraltete Werte zurück.
 */
const FELDER: (keyof Einstellungen)[] = [
  "org_name", "org_short_name", "org_tagline", "org_claim",
  "org_street", "org_zip", "org_city", "org_email", "org_phone", "website_url",
  "logo_path", "emblem_path", "wordmark_path", "favicon_path", "logo_in_header",
  "color_primary", "color_surface", "color_dark", "color_muted", "color_accent_text",
  "font_headings", "font_body",
  "seo_description",
  "mail_from_address", "mail_from_name", "mail_reply_to", "mail_transport",
  "is_nonprofit", "tax_office", "tax_number",
  "exemption_notice_kind", "exemption_notice_date", "exemption_notice_period",
  "tax_purposes", "fees_deductible", "volunteer_allowance", "trainer_allowance",
  "calendar_timezone",
  "contribution_model", "contribution_retention_years",
  "bank_recipient", "bank_iban", "bank_bic",
];

/** Die Bilder dieser Maske: wo der Pfad steht und wie die Erfolgsmeldung das Bild nennt. */
const BILDER = {
  logo: { spalte: "logo_path", name: "Logo" },
  zeichen: { spalte: "emblem_path", name: "Zeichen" },
  schriftzug: { spalte: "wordmark_path", name: "Schriftzug" },
  favicon: { spalte: "favicon_path", name: "Symbol" },
} as const;
type Bildart = keyof typeof BILDER;

/** Zustand und Speichern der Seite „Vereinsangaben und Erscheinungsbild“. */
export function useErscheinungsbild() {
  const { hasPermission } = useAuth();
  const { toast } = useToast();
  const woerter = useWoerter();
  // Die Form kommt aus dem Branding, nicht aus dem Entwurf dieser Maske: Sie
  // wird nebenan sofort gespeichert, und was hier im Entwurf liegt, wäre eine
  // Minute später falsch.
  const marke = useBranding();
  const queryClient = useQueryClient();
  const [entwurf, setEntwurf] = useState<Einstellungen | null>(null);
  const [laedtBild, setLaedtBild] = useState<Bildart | null>(null);

  const { data, isLoading } = useQuery({
    queryKey: einstellungSchluessel.vereinsangaben(),
    queryFn: ladeEinstellungen,
    // Ablage und Art des Bescheids sind in der Datenbank Text mit festem
    // Wertevorrat. Nur hier so gelesen; im Zwischenspeicher liegt die Zeile,
    // wie sie auch Menü und Satzung lesen.
    select: (zeile): Einstellungen | null =>
      zeile && {
        ...zeile,
        file_storage: zeile.file_storage as Einstellungen["file_storage"],
        exemption_notice_kind: zeile.exemption_notice_kind as Einstellungen["exemption_notice_kind"],
      },
  });

  useEffect(() => {
    if (data) setEntwurf(data);
  }, [data]);

  const speichern = useMutation({
    mutationFn: async (werte: Einstellungen) => {
      const { file_storage, sharepoint_site_url, ...rest } = werte;
      // Die Dateiablage geht über die Edge Function, die beim Umschalten auf
      // SharePoint erst die Verbindung prüft. Zuerst, damit bei einem Fehler
      // der Rest nicht halb gespeichert ist.
      const ablageGeaendert =
        !!data &&
        (file_storage !== data.file_storage || (sharepoint_site_url ?? "") !== (data.sharepoint_site_url ?? ""));
      if (ablageGeaendert) {
        await invokeFunction("sharepoint-files", {
          body: { action: "settings", fileStorage: file_storage, siteUrl: sharepoint_site_url ?? "" },
        });
      }
      // Feld für Feld statt Object.fromEntries: So bleibt je Spalte ihr Typ
      // erhalten, und der Compiler prüft das Ganze gegen die Tabelle.
      const patch: Partial<Einstellungen> = {};
      const uebernehmen = <K extends keyof typeof rest>(f: K) => { patch[f] = rest[f]; };
      for (const f of FELDER) {
        if (f !== "file_storage" && f !== "sharepoint_site_url") uebernehmen(f);
      }
      await aendereEinstellungen(patch);
    },
    onSuccess: () => {
      toast({ title: "Gespeichert" });
      // Alle Einstellungsabfragen: Erscheinungsbild und Module hängen daran,
      // und die Gemeinnützigkeit schaltet Bereiche frei oder ab.
      queryClient.invalidateQueries({ queryKey: einstellungSchluessel.alle });
      // Die Aufbewahrungsfrist bestimmt, ab wann eine Beitragsstufe endgueltig
      // weg darf – die Verwaltung zeigt diese Jahreszahl an.
      queryClient.invalidateQueries({ queryKey: beitragsstufenSchluessel.status() });
      queryClient.invalidateQueries({ queryKey: fristSchluessel.bescheid() });
    },
    meta: { fehler: "Nicht gespeichert" },
  });

  const bildHochladen = async (art: Bildart, datei: File | undefined) => {
    if (!datei || !entwurf) return;
    setLaedtBild(art);
    try {
      // Nicht nach WebP umwandeln: Ein .ico oder SVG verliert dabei, was es
      // zum Favicon macht, und pdf-lib bettet für den Aufnahmeantrag nur PNG
      // und JPEG ein.
      const pfad = `branding/${art}-${Date.now()}_${sichererName(datei.name)}`;
      await legeDateiAb("gallery", pfad, datei);

      const { spalte, name } = BILDER[art];
      setEntwurf({ ...entwurf, [spalte]: pfad });

      // Sofort sichern: Ein Hochladen wirkt abgeschlossen, und ohne
      // „Speichern“ läge die Datei sonst verweislos im Speicher. Nur diese
      // eine Spalte, damit andere offene Änderungen unberührt bleiben.
      await aendereEinstellungen({ [spalte]: pfad });

      queryClient.invalidateQueries({ queryKey: einstellungSchluessel.vereinsangaben() });
      queryClient.invalidateQueries({ queryKey: einstellungSchluessel.erscheinungsbild() });
      toast({ title: `${name} gespeichert` });
    } catch (err) {
      toast({
        title: "Hochladen fehlgeschlagen",
        description: fehlermeldung(err),
        variant: "destructive",
      });
    } finally {
      setLaedtBild(null);
    }
  };

  /** Entfernen wirkt sofort – aus demselben Grund wie das Hochladen. */
  const bildEntfernen = async (art: Bildart) => {
    if (!entwurf) return;
    const { spalte } = BILDER[art];
    setEntwurf({ ...entwurf, [spalte]: null });
    try {
      await aendereEinstellungen({ [spalte]: null });
    } catch (err) {
      toast({ title: "Nicht entfernt", description: (err as Error).message, variant: "destructive" });
      return;
    }
    queryClient.invalidateQueries({ queryKey: einstellungSchluessel.vereinsangaben() });
    queryClient.invalidateQueries({ queryKey: einstellungSchluessel.erscheinungsbild() });
  };

  return { hasPermission, toast, woerter, marke, queryClient, entwurf, setEntwurf, laedtBild, data, isLoading, speichern, bildHochladen, bildEntfernen };
}
