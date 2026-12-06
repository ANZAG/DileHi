import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { beitragsstufenSchluessel } from "@/daten/beitragsstufen";
import { aendereEinstellungen, einstellungSchluessel, ladeEinstellungen } from "@/daten/einstellungen";
import { fristSchluessel } from "@/daten/fristen";
import { useToast } from "@/hooks/use-toast";
import { useBranding, useWoerter } from "@/hooks/useBranding";
import { useAuth } from "@/hooks/useAuth";
import { invokeFunction } from "@/lib/functionError";
import { type Einstellungen } from "./typen";

/**
 * Die Felder, die diese Maske pflegt — und nur die.
 *
 * Vorher ging der ganze Entwurf in das `update`. Der kommt aus `select("*")`
 * und enthält damit jede Spalte der Zeile, auch die, die hier niemand sieht:
 * die Organisationsform und den Stand des Einrichtungsdurchlaufs. Wer die Form
 * woanders umstellte und danach hier auf „Speichern" drückte, schrieb den
 * alten Wert zurück — ohne dass irgendwo etwas davon stand.
 *
 * Eine Maske speichert, was sie zeigt. Alles andere gehört ihr nicht.
 */
const FELDER: (keyof Einstellungen)[] = [
  "org_name", "org_short_name", "org_tagline",
  "org_street", "org_zip", "org_city", "org_email", "org_phone", "website_url",
  "logo_path", "favicon_path", "logo_in_header",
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

/** Zustand und Speichern der Seite „Vereinsangaben und Erscheinungsbild". */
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
  const [laedtBild, setLaedtBild] = useState<"logo" | "favicon" | null>(null);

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
      // Die Dateiablage nicht direkt in die Tabelle schreiben: Die Edge
      // Function prüft beim Umschalten auf SharePoint erst die Verbindung.
      // Sonst stünde „SharePoint" in den Einstellungen, und erst das nächste
      // Hochladen würde merken, dass es nicht geht. Zuerst, damit bei einem
      // Fehler auch der Rest nicht halb gespeichert ist.
      const ablageGeaendert =
        !!data &&
        (file_storage !== data.file_storage || (sharepoint_site_url ?? "") !== (data.sharepoint_site_url ?? ""));
      if (ablageGeaendert) {
        await invokeFunction("sharepoint-files", {
          body: { action: "settings", fileStorage: file_storage, siteUrl: sharepoint_site_url ?? "" },
        });
      }
      // Aus dem Entwurf nur die eigenen Felder – siehe FELDER oben. Die
      // Dateiablage ist schon oben durch die Edge Function gegangen.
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
      // Das Erscheinungsbild hängt an einer eigenen Abfrage – ohne das bleibt
      // die alte Farbe stehen, bis jemand neu lädt.
      // Vereinsangaben, Erscheinungsbild, Dateiablage und Module: Die
      // Gemeinnützigkeit schaltet Bereiche frei oder ab.
      queryClient.invalidateQueries({ queryKey: einstellungSchluessel.alle });
      // Die Aufbewahrungsfrist bestimmt, ab wann eine Beitragsstufe endgueltig
      // weg darf – die Verwaltung zeigt diese Jahreszahl an.
      queryClient.invalidateQueries({ queryKey: beitragsstufenSchluessel.status() });
      queryClient.invalidateQueries({ queryKey: fristSchluessel.bescheid() });
    },
    onError: (err: Error) =>
      toast({ title: "Nicht gespeichert", description: err.message, variant: "destructive" }),
  });

  const bildHochladen = async (art: "logo" | "favicon", datei: File | undefined) => {
    if (!datei || !entwurf) return;
    setLaedtBild(art);
    try {
      // Weder Logo noch Favicon werden umgewandelt.
      //
      // Beim Favicon war das immer schon so: Ein .ico oder ein SVG verliert
      // dabei genau das, was es zum Favicon macht. Beim Logo lag hier ein
      // convertToWebP – mit zwei Folgen. Erstens braucht ein Logo die
      // Ersparnis nicht, es ist keine Fotostrecke. Zweitens kann pdf-lib nur
      // PNG und JPEG einbetten: Ein hochgeladenes PNG landete als WebP im
      // Speicher und stand damit auf dem Aufnahmeantrag nicht zur Verfügung.
      const pfad = `branding/${art}-${Date.now()}_${datei.name}`;
      const { error } = await supabase.storage
        .from("gallery")
        .upload(pfad, datei, { contentType: datei.type || undefined });
      if (error) throw new Error(error.message);

      const spalte = art === "logo" ? "logo_path" : "favicon_path";
      setEntwurf({ ...entwurf, [spalte]: pfad });

      // Sofort sichern und nicht auf „Speichern" warten.
      //
      // Ein Hochladen fühlt sich an wie ein abgeschlossener Vorgang – das Bild
      // steht ja da. Wer die Seite danach verließ, ohne unten zu speichern,
      // fand die Datei im Speicher, den Verweis darauf aber nirgends. Genau
      // eine Spalte wird geschrieben, damit andere offene Änderungen im
      // Formular davon unberührt bleiben.
      await aendereEinstellungen(art === "logo" ? { logo_path: pfad } : { favicon_path: pfad });

      queryClient.invalidateQueries({ queryKey: einstellungSchluessel.vereinsangaben() });
      queryClient.invalidateQueries({ queryKey: einstellungSchluessel.erscheinungsbild() });
      toast({ title: art === "logo" ? "Logo gespeichert" : "Symbol gespeichert" });
    } catch (err) {
      toast({
        title: "Hochladen fehlgeschlagen",
        description: err instanceof Error ? err.message : "Unbekannter Fehler",
        variant: "destructive",
      });
    } finally {
      setLaedtBild(null);
    }
  };

  /** Entfernen wirkt sofort – aus demselben Grund wie das Hochladen. */
  const bildEntfernen = async (art: "logo" | "favicon") => {
    if (!entwurf) return;
    const spalte = art === "logo" ? "logo_path" : "favicon_path";
    setEntwurf({ ...entwurf, [spalte]: null });
    try {
      await aendereEinstellungen(art === "logo" ? { logo_path: null } : { favicon_path: null });
    } catch (err) {
      toast({ title: "Nicht entfernt", description: (err as Error).message, variant: "destructive" });
      return;
    }
    queryClient.invalidateQueries({ queryKey: einstellungSchluessel.vereinsangaben() });
    queryClient.invalidateQueries({ queryKey: einstellungSchluessel.erscheinungsbild() });
  };

  return { hasPermission, toast, woerter, marke, queryClient, entwurf, setEntwurf, laedtBild, data, isLoading, speichern, bildHochladen, bildEntfernen };
}
