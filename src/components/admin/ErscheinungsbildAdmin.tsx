import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CheckCircle2, ChevronRight, ImagePlus, Loader2, Save, Send, XCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { supabase } from "@/integrations/supabase/client";
import { beitragsstufenSchluessel } from "@/daten/beitragsstufen";
import { aendereEinstellungen, einstellungSchluessel, ladeEinstellungen } from "@/daten/einstellungen";
import { fristSchluessel } from "@/daten/fristen";
import { useToast } from "@/hooks/use-toast";
import { useBranding, useWoerter } from "@/hooks/useBranding";
import { useAuth } from "@/hooks/useAuth";
import Beitragsstufen from "@/components/beitraege/Beitragsstufen";
import { ZWEISPALTIG } from "@/lib/layout";
import { datumDe, plusMonate, tageBis } from "@/lib/datum";
import { TEXT_SCHRIFTEN, UEBERSCHRIFT_SCHRIFTEN } from "@/lib/schriften";
import { surfaceColors, hexToHsl, hslToHex, kontrast, readableInk } from "@/lib/farben";
import { invokeFunction, readFunctionError } from "@/lib/functionError";
import DateiablageWahl from "./DateiablageWahl";
import OrganisationsformWahl from "./OrganisationsformWahl";
import { FORMEN, form, type OrgForm } from "@/lib/organisationsform";
import MailAnleitung from "./MailAnleitung";
import { Feld as Beschriftung } from "@/components/ui/feld";

interface Einstellungen {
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

/**
 * Vereinsdaten und Erscheinungsbild.
 *
 * Alles hier stand schon in der Datenbank – nur gab es keine Stelle, an der man
 * es ändern konnte. Für eine Installation, die ein anderer Verein aufsetzt, ist
 * das der Unterschied zwischen „Software" und „unsere Software mit ihrem
 * Namen darauf".
 */
export default function ErscheinungsbildAdmin({ teil = "erscheinungsbild" }: {
  /**
   * Die Beitragseinstellungen stehen seit September 2026 im Mitgliederbereich
   * der Verwaltung, der Rest bleibt hier. Beide schreiben in dieselbe Zeile
   * `app_settings`, deshalb eine Komponente mit zwei Ansichten statt zwei
   * Formularen, die sich gegenseitig überschreiben.
   */
  teil?: "erscheinungsbild" | "beitraege";
}) {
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

  if (isLoading || !entwurf) {
    return <p className="py-8 text-center text-sm text-muted-foreground">Lade Einstellungen …</p>;
  }

  const setze = (patch: Partial<Einstellungen>) => setEntwurf({ ...entwurf, ...patch });
  // Der Probeversand liest die Einstellungen aus der Datenbank, nicht aus
  // diesem Formular. Ohne den Hinweis testet man den alten Stand und wundert
  // sich, dass die Aenderung nichts bewirkt.
  const ungespeichert = JSON.stringify(entwurf) !== JSON.stringify(data);
  const bildAdresse = (pfad: string | null) =>
    pfad ? supabase.storage.from("gallery").getPublicUrl(pfad).data.publicUrl : null;

  return (
    /*
     * Zweispaltig ab dem grossen Bildschirm, dieselbe Loesung wie im Profil.
     *
     * Sieben Abschnitte untereinander in einer Spalte hiessen: Wer den
     * Mailversand einstellen will, scrollt an Logo, Farben und Schriften
     * vorbei. `columns` und kein Raster, damit die Aufteilung sich von selbst
     * ausgleicht.
     *
     * Die Reihenfolge im Quelltext ist die auf dem Handy und zugleich die
     * Lesereihenfolge am Desktop: erst wer der Verein ist, dann wie er
     * aussieht, dann was er verwaltet.
     */
    <div>
    <div className={ZWEISPALTIG}>
      {teil === "erscheinungsbild" && (<>
      {/* ── Die Form ─────────────────────────────────────────────────────────
          Ganz oben, weil alles Weitere daran hängt: was es in dieser
          Installation überhaupt gibt und wie die Oberfläche darüber spricht.
          Bis zum Probelauf stand diese Frage nur im geführten Durchlauf — wer
          den nicht zu sehen bekam, konnte seine Form nirgends einstellen. */}
      <AufklappAbschnitt
        titel="Was seid ihr?"
        stand={FORMEN[(marke.org_form as OrgForm) ?? "club"]?.label ?? FORMEN.club.label}
        hinweis="Danach richtet sich, welche Bereiche es bei euch gibt und mit welchen Wörtern DING darüber spricht."
      >
        <OrganisationsformWahl wert={marke.org_form} />
      </AufklappAbschnitt>

      {/* ── Verein ───────────────────────────────────────────────────────── */}
      <Abschnitt titel={woerter.organisationBestimmt} hinweis="Name und Anschrift, wie sie auf der Seite und in Mails erscheinen.">
        <div className="grid sm:grid-cols-2 gap-3">
          <Feld label="Name (vollständig)" wert={entwurf.org_name} setze={(v) => setze({ org_name: v })} />
          <Feld label="Kurzform (Kopfzeile)" wert={entwurf.org_short_name} setze={(v) => setze({ org_short_name: v })} />
          <Feld label="Untertitel" wert={entwurf.org_tagline ?? ""} setze={(v) => setze({ org_tagline: v })} />
          <Feld label="Website" wert={entwurf.website_url ?? ""} setze={(v) => setze({ website_url: v })} />
          <Feld label="Straße" wert={entwurf.org_street ?? ""} setze={(v) => setze({ org_street: v })} />
          <div className="grid grid-cols-3 gap-2">
            <Feld label="PLZ" wert={entwurf.org_zip ?? ""} setze={(v) => setze({ org_zip: v })} />
            <div className="col-span-2">
              <Feld label="Ort" wert={entwurf.org_city ?? ""} setze={(v) => setze({ org_city: v })} />
            </div>
          </div>
          <Feld label="E-Mail" wert={entwurf.org_email ?? ""} setze={(v) => setze({ org_email: v })} />
          <Feld label="Telefon" wert={entwurf.org_phone ?? ""} setze={(v) => setze({ org_phone: v })} />
        </div>
        {/* Gespeichert wurde das Feld schon immer (FELDER), nur zeigte die
            Maske es nicht. Ohne Eintrag baut die Seite einen Satz aus Name,
            Ort und Untertitel (src/lib/auffindbarkeit.mjs). */}
        <div className="mt-3">
          <Label className="text-sm" htmlFor="seo-beschreibung">Beschreibung für Suchmaschinen</Label>
          <Textarea
            id="seo-beschreibung"
            rows={2}
            value={entwurf.seo_description ?? ""}
            onChange={(e) => setze({ seo_description: e.target.value || null })}
            placeholder="Ein bis zwei Sätze: wer ihr seid, wo, und was ihr macht."
          />
          <p className="text-xs text-muted-foreground mt-1">
            {(entwurf.seo_description ?? "").trim().length} Zeichen, gut sind bis etwa 155. Steht in
            Trefferlisten, in der llms.txt für Sprachmodelle und überall dort, wo eine Seite keine
            eigene Beschreibung hat. Im fertigen HTML der Seiten erst nach dem nächsten Bauen.
          </p>
        </div>
      </Abschnitt>

      {/* ── Gemeinnützigkeit ───────────────────────────────────────────────
          Nur, wo sie überhaupt möglich ist: Die Anerkennung setzt eine
          Körperschaft mit Satzung voraus. Ein Verein ohne Eintrag und eine
          Interessengemeinschaft bekommen die Frage nicht gestellt — sie führt
          nur zu Feldern, die niemand ausfüllen kann. Wer den Haken schon
          gesetzt hat, behält ihn: Eine aktive Einstellung zu verstecken, wäre
          schlimmer als eine überflüssige Frage. */}
      {(form(marke.org_form).gemeinnuetzig || entwurf.is_nonprofit) && (
      <Abschnitt
        titel="Gemeinnützigkeit"
        hinweis={`Ist ${woerter.organisationBestimmt.toLowerCase()} vom Finanzamt als gemeinnützig anerkannt? Dann bietet DING zusätzlich Bereiche an, die nur dafür gebraucht werden, etwa Fristen und Zuwendungsbestätigungen. Ohne das Häkchen bleiben sie unsichtbar.`}
      >
        <label className="flex items-start gap-2.5 cursor-pointer">
          <input
            type="checkbox"
            checked={entwurf.is_nonprofit}
            onChange={(e) => setze({ is_nonprofit: e.target.checked })}
            className="mt-0.5 h-4 w-4 rounded border-input shrink-0 accent-primary"
          />
          <span className="text-sm">
            {woerter.organisationBestimmt} ist als gemeinnützig anerkannt
            <span className="block text-xs text-muted-foreground">
              Mit Freistellungsbescheid oder Feststellung nach § 60a AO.
            </span>
          </span>
        </label>

        {entwurf.is_nonprofit && (
          <div className="mt-4 space-y-3">
            <div className="grid sm:grid-cols-2 gap-3">
              <Feld label="Finanzamt" wert={entwurf.tax_office ?? ""} setze={(v) => setze({ tax_office: v })} />
              <Feld label="Steuernummer" wert={entwurf.tax_number ?? ""} setze={(v) => setze({ tax_number: v })} />
              <div>
                <Beschriftung label="Art des Bescheids" labelClassName="text-sm">
                  <Select
                    value={entwurf.exemption_notice_kind ?? "exemption"}
                    onValueChange={(v) => setze({ exemption_notice_kind: v as "exemption" | "assessment_60a" })}
                  >
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="exemption">Freistellungsbescheid</SelectItem>
                      <SelectItem value="assessment_60a">Feststellung nach § 60a AO</SelectItem>
                    </SelectContent>
                  </Select>
                </Beschriftung>
              </div>
              <div>
                <Beschriftung label="Datum des Bescheids" labelClassName="text-sm">
                  <Input
                    type="date"
                    value={entwurf.exemption_notice_date ?? ""}
                    onChange={(e) => setze({ exemption_notice_date: e.target.value || null })}
                  />
                </Beschriftung>
              </div>
              {(entwurf.exemption_notice_kind ?? "exemption") === "exemption" && (
                <Feld
                  label="Letzter Veranlagungszeitraum laut Bescheid"
                  wert={entwurf.exemption_notice_period ?? ""}
                  setze={(v) => setze({ exemption_notice_period: v })}
                />
              )}
              <div className="sm:col-span-2">
                <Feld
                  label="Steuerbegünstigte Zwecke laut Bescheid"
                  wert={entwurf.tax_purposes ?? ""}
                  setze={(v) => setze({ tax_purposes: v })}
                />
                <p className="text-xs text-muted-foreground mt-1">
                  So, wie es in der Zuwendungsbestätigung hinter „wegen Förderung“ passt, etwa „der Heimatpflege und
                  Heimatkunde“.
                </p>
              </div>
            </div>
            <BescheidHinweis art={entwurf.exemption_notice_kind ?? "exemption"} datum={entwurf.exemption_notice_date} />
            <label className="flex items-start gap-2.5 cursor-pointer">
              <input
                type="checkbox"
                checked={entwurf.fees_deductible}
                onChange={(e) => setze({ fees_deductible: e.target.checked })}
                className="mt-0.5 h-4 w-4 rounded border-input shrink-0 accent-primary"
              />
              <span className="text-sm">
                Mitgliedsbeiträge sind steuerlich abziehbar
                <span className="block text-xs text-muted-foreground">
                  Nicht abziehbar sind Beiträge an Vereine, die Sport, kulturelle Betätigungen der
                  Freizeitgestaltung, Heimatpflege und Heimatkunde oder traditionelles Brauchtum fördern
                  (§ 10b Abs. 1 Satz 8 EStG) – das betrifft viele Reenactment-Vereine. Spenden sind davon nicht
                  betroffen. Im Zweifel die Steuerberatung fragen.
                </span>
              </span>
            </label>
            <div className="grid sm:grid-cols-2 gap-3 pt-2">
              <div>
                <Beschriftung label="Ehrenamtspauschale je Jahr (€)" labelClassName="text-sm">
                  <Input
                    type="number"
                    min={0}
                    step="1"
                    value={entwurf.volunteer_allowance ?? 960}
                    onChange={(e) => setze({ volunteer_allowance: Number(e.target.value) || 0 })}
                  />
                </Beschriftung>
              </div>
              <div>
                <Beschriftung label="Übungsleiterfreibetrag je Jahr (€)" labelClassName="text-sm">
                  <Input
                    type="number"
                    min={0}
                    step="1"
                    value={entwurf.trainer_allowance ?? 3300}
                    onChange={(e) => setze({ trainer_allowance: Number(e.target.value) || 0 })}
                  />
                </Beschriftung>
              </div>
              <p className="text-xs text-muted-foreground sm:col-span-2">
                § 3 Nr. 26a und Nr. 26 EStG, voreingestellt auf den Stand 2026. Gebraucht bei den Pauschalen unter
                Auslagen; ändert der Gesetzgeber die Beträge, hier anpassen.
              </p>
            </div>
          </div>
        )}
      </Abschnitt>
      )}

      {/* ── Aussehen ─────────────────────────────────────────────────────── */}
      <Abschnitt
        titel="Aussehen"
        hinweis="Logo, Farben und Schriften. Was hier steht, gilt auf der öffentlichen Seite und im Mitgliederbereich."
      >
        <div>
          <h4 className="text-sm font-medium mb-1">Logo und Symbol</h4>
          <p className="text-sm text-muted-foreground mb-3">Das Logo steht in der Kopfzeile, das Symbol im Browsertab.</p>
        <div className="grid sm:grid-cols-2 gap-6">
          {/* Beide zeigen, was gerade wirkt – nicht „leer". Das Favicon liegt
              als Datei im Projekt und ist da, auch wenn in der Datenbank
              nichts steht; ein Logo gibt es bisher gar nicht, die Kopfzeile
              zeigt den Namen als Text. Ein leerer Kasten hätte den
              Eindruck erweckt, etwas sei kaputt. */}
          <BildKasten
            titel="Logo"
            adresse={bildAdresse(entwurf.logo_path)}
            ersatz={null}
            ersatzHinweis="Ohne Logo steht der Name als Text in der Kopfzeile."
            laedt={laedtBild === "logo"}
            hinweis="Am besten breit und mit durchsichtigem Hintergrund. PNG oder JPEG, nur diese erscheinen auch auf dem Aufnahmeantrag."
            formate="image/png,image/jpeg,image/svg+xml"
            onDatei={(d) => void bildHochladen("logo", d)}
            onEntfernen={() => void bildEntfernen("logo")}
          />
          <BildKasten
            titel="Symbol (Favicon)"
            adresse={bildAdresse(entwurf.favicon_path)}
            ersatz="/favicon.ico"
            ersatzHinweis="Zurzeit die mitgelieferte Datei aus dem Projekt."
            laedt={laedtBild === "favicon"}
            hinweis="Quadratisch, mindestens 64 × 64. Wird nicht umgewandelt."
            onDatei={(d) => void bildHochladen("favicon", d)}
            onEntfernen={() => void bildEntfernen("favicon")}
          />
        </div>

        {/* Ein eigener Schalter statt „Logo entfernen": Das Logo bleibt
            hinterlegt und wird weiterhin auf dem Aufnahmeantrag gedruckt. Ein
            breites Wappen neben einem langen Namen lässt auf dem Handy sonst
            nichts mehr übrig. */}
        <label className="flex items-start gap-2.5 mt-4 cursor-pointer">
          <input
            type="checkbox"
            checked={entwurf.logo_in_header}
            onChange={(e) => setze({ logo_in_header: e.target.checked })}
            className="mt-0.5 h-4 w-4 rounded border-input shrink-0 accent-primary"
          />
          <span className="text-sm">
            Logo in der Kopfzeile anzeigen
            <span className="block text-xs text-muted-foreground">
              Ausgeschaltet steht dort nur der Name. Auf dem Aufnahmeantrag
              erscheint das Logo weiterhin.
            </span>
          </span>
        </label>
      
        </div>

        <div className="pt-5 mt-5 border-t">
          <h4 className="text-sm font-medium mb-1">Farben</h4>
          <p className="text-sm text-muted-foreground mb-3">Eure Farbe zieht sich durch die ganze Seite: Knöpfe, Links und Hervorhebungen.</p>
        <div className="grid sm:grid-cols-2 gap-4">
          <Farbwahl
            label="Eure Farbe"
            wert={entwurf.color_primary}
            setze={(v) => setze({ color_primary: v })}
          />
          <Farbwahl
            label="Dunkler Ton"
            wert={entwurf.color_dark}
            setze={(v) => setze({ color_dark: v })}
            hinweis="Wird nur übernommen, wenn er wirklich dunkel ist."
          />
          <Farbwahl
            label="Kästen"
            wert={entwurf.color_surface}
            setze={(v) => setze({ color_surface: v })}
            hinweis="Die Flächen, auf denen Inhalte liegen. Seitengrund und Rahmen ergeben sich daraus."
            vorschau="flaeche"
          />
          <FarbeGedaempft
            kasten={entwurf.color_surface}
            wert={entwurf.color_muted}
            setze={(v) => setze({ color_muted: v })}
          />
        </div>
        <div className="mt-4">
          <SchriftfarbeHervorhebung
            vereinsfarbe={entwurf.color_primary}
            kasten={entwurf.color_surface}
            dunkel={entwurf.color_dark}
            wert={entwurf.color_accent_text}
            setze={(v) => setze({ color_accent_text: v })}
          />
        </div>
      
        </div>

        <div className="pt-5 mt-5 border-t">
          <h4 className="text-sm font-medium mb-1">Schriften</h4>
          <p className="text-sm text-muted-foreground mb-3">Alle Schriften stehen unter einer freien Lizenz.</p>
        <div className="grid sm:grid-cols-2 gap-4">
          <div>
            <Beschriftung label="Überschriften" labelClassName="text-sm">
              <Select value={entwurf.font_headings} onValueChange={(v) => setze({ font_headings: v })}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {UEBERSCHRIFT_SCHRIFTEN.map((s) => (
                    <SelectItem key={s.name} value={s.name}>
                      {s.name} – {s.beschreibung}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Beschriftung>
          </div>
          <div>
            <Beschriftung label="Fließtext" labelClassName="text-sm">
              <Select value={entwurf.font_body} onValueChange={(v) => setze({ font_body: v })}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {TEXT_SCHRIFTEN.map((s) => (
                    <SelectItem key={s.name} value={s.name}>
                      {s.name} – {s.beschreibung}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Beschriftung>
          </div>
        </div>
        <p className="text-xs text-muted-foreground mt-2">
          Die Schrift wird erst nach dem Speichern und Neuladen sichtbar.
        </p>
      
        </div>
      </Abschnitt>

      </>)}

      {teil === "beitraege" && (<>
      {/* ── Beiträge ─────────────────────────────────────────────────────── */}
      <Abschnitt
        titel="Beiträge"
        hinweis="Bestimmt, was im Aufnahmeantrag zum Beitrag steht und ob dort überhaupt etwas steht."
      >
        <div className="max-w-md">
          <Beschriftung label="Wie wird der Beitrag erhoben?" labelClassName="text-sm">
            <Select
              value={entwurf.contribution_model}
              onValueChange={(v) => setze({ contribution_model: v })}
            >
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="fest">Fester Beitragssatz</SelectItem>
                <SelectItem value="umlage">Anteil an den Unkosten des Jahres</SelectItem>
                <SelectItem value="keiner">Kein Beitrag</SelectItem>
              </SelectContent>
            </Select>
          </Beschriftung>
          <p className="text-xs text-muted-foreground mt-2">
            {entwurf.contribution_model === "fest" &&
              "Je Mitgliedsart ein Betrag pro Jahr, etwa regulär, Student oder Rentner. Die Stufen stehen daneben, die Beträge je Jahr im Bereich Beiträge."}
            {entwurf.contribution_model === "umlage" &&
              "Kein Betrag im Voraus. Die Mitglieder verpflichten sich, sich anteilig an den Unkosten zu beteiligen; die Höhe steht erst nach der Abrechnung fest."}
            {entwurf.contribution_model === "keiner" &&
              "Im Antrag steht kein Betrag und kein Zahlungsrhythmus. Wer den Bereich Beiträge gar nicht braucht, schaltet zusätzlich das Modul ab."}
          </p>
          <p className="text-xs text-muted-foreground mt-2">
            Der zugehörige Satz in der Erklärung des Aufnahmeantrags steht unter
            Textvorlagen → Aufnahmeantrag.
          </p>
        </div>

        {/* Die Bankverbindung stand bis eben als eigener Abschnitt weit
            darunter. Sie gehoert hierher: Sie taucht an genau zwei Stellen auf,
            im Beitragsbereich und auf dem Aufnahmeantrag. */}
        <div className="pt-5 mt-5 border-t">
          <h4 className="text-sm font-medium mb-1">Bankverbindung</h4>
          <p className="text-sm text-muted-foreground mb-3">
            Steht im Beitragsbereich, damit Mitglieder wissen, wohin sie überweisen.
            Ohne IBAN erscheint der Kasten dort gar nicht.
          </p>

        <div className="grid sm:grid-cols-2 gap-3">
          <div className="sm:col-span-2">
            <Feld
              label="Empfänger"
              wert={entwurf.bank_recipient ?? ""}
              setze={(v) => setze({ bank_recipient: v })}
            />
          </div>
          <Feld label="IBAN" wert={entwurf.bank_iban ?? ""} setze={(v) => setze({ bank_iban: v })} />
          <Feld label="BIC (optional)" wert={entwurf.bank_bic ?? ""} setze={(v) => setze({ bank_bic: v })} />
        </div>
        <p className="text-xs text-muted-foreground mt-2">
          Ein Lastschrifteinzug findet nicht statt. Bankdaten von Mitgliedern
          werden nirgends erhoben.
        </p>
        </div>

        <div className="max-w-md mt-6">
          <Label htmlFor="aufbewahrung" className="text-sm">
            Beitragsunterlagen aufbewahren
          </Label>
          <div className="flex items-center gap-2 mt-1.5">
            <Input
              id="aufbewahrung"
              type="number"
              min={1}
              max={30}
              className="w-24"
              value={entwurf.contribution_retention_years ?? 5}
              onChange={(e) =>
                setze({ contribution_retention_years: Math.min(30, Math.max(1, Number(e.target.value) || 1)) })
              }
            />
            <span className="text-sm text-muted-foreground">Jahre</span>
          </div>
          <p className="text-xs text-muted-foreground mt-2">
            Bestimmt, ab wann eine ausgelaufene Beitragsstufe endgültig gelöscht
            werden darf. Steuerlich sind für Unterlagen der Beitragsverwaltung
            meist zehn Jahre üblich; welche Frist für euch gilt, klärt
            {" "}{woerter.leitungsgruppe}. Achtet darauf, dass die Angabe zur
            Datenschutzerklärung passt.
          </p>
        </div>
      </Abschnitt>

      {hasPermission("contributions.manage") && (
        <Abschnitt
          titel="Beitragsstufen"
          hinweis="Wer wie viel zahlt: regulär, ermässigt, Familie. Die Stufen stehen im Aufnahmeantrag zur Auswahl; die Beträge je Jahr trägt die Kasse im Bereich Beiträge ein."
        >
          <Beitragsstufen />
        </Abschnitt>
      )}
      </>)}

      {teil === "erscheinungsbild" && (<>
      {/* ── E-Mail ───────────────────────────────────────────────────────── */}
      <Abschnitt
        titel="E-Mail-Versand"
        hinweis={`Einladungen, Passwort-Zurücksetzen, Kontaktanfragen und die Abendzusammenfassung gehen über diesen Weg. Solange er nicht steht, legt die Mitgliederverwaltung bei jeder Einladung den Link zum Weitergeben hin — niemand bleibt deshalb ohne Zugang. Was sonst noch fehlt, sagt die Kachel „Einrichtung".`}
      >
        <div className="grid sm:grid-cols-2 gap-3">
          <div>
            <Beschriftung label="Versandweg" labelClassName="text-sm">
              <Select value={entwurf.mail_transport} onValueChange={(v) => setze({ mail_transport: v })}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="microsoft_graph">Microsoft 365 (Graph)</SelectItem>
                  <SelectItem value="smtp">SMTP (normaler Mailserver)</SelectItem>
                </SelectContent>
              </Select>
            </Beschriftung>
          </div>
          <div className="sm:col-span-2">
            <MailAnleitung weg={entwurf.mail_transport} />
          </div>
          <Feld label="Absenderadresse" wert={entwurf.mail_from_address ?? ""} setze={(v) => setze({ mail_from_address: v })} />
          <Feld label="Absendername" wert={entwurf.mail_from_name ?? ""} setze={(v) => setze({ mail_from_name: v })} />
          <Feld label="Antwort an" wert={entwurf.mail_reply_to ?? ""} setze={(v) => setze({ mail_reply_to: v })} />
          <div className="sm:col-span-2">
            <Probeversand ungespeichert={ungespeichert} />
          </div>
        </div>
      </Abschnitt>

      {hasPermission("system.integrations") && (
        <Abschnitt
          titel="Dateiablage"
          hinweis="Wohin die Dateien der Quellensammlung gehen. Titel, Epoche und wer was sehen darf, bleiben immer in DING; nur die Datei selbst liegt woanders."
        >
          <DateiablageWahl
            storage={entwurf.file_storage}
            siteUrl={entwurf.sharepoint_site_url ?? ""}
            setze={setze}
          />
        </Abschnitt>
      )}
      </>)}
    </div>

      {/* Der Knopf bleibt beim Scrollen sichtbar – die Seite ist lang, und ein
          Speichern-Knopf, den man erst suchen muss, wird vergessen. */}
      <div className="flex justify-end sticky bottom-4 z-10 mt-4 lg:mt-0">
        <Button
          className="shadow-lg"
          disabled={speichern.isPending}
          onClick={() => speichern.mutate(entwurf)}
        >
          {speichern.isPending ? <Loader2 size={15} className="mr-1 animate-spin" /> : <Save size={15} className="mr-1" />}
          Speichern
        </Button>
      </div>
    </div>
  );
}

function Abschnitt({ titel, hinweis, children }: {
  titel: string; hinweis?: string; children: React.ReactNode;
}) {
  return (
    <section className="p-5 rounded-lg border bg-card">
      <h3 className="font-serif text-base font-semibold">{titel}</h3>
      {hinweis && <p className="text-sm text-muted-foreground mb-3">{hinweis}</p>}
      {children}
    </section>
  );
}

/**
 * Ein Abschnitt, der zugeklappt anfängt und seinen Stand in der Kopfzeile
 * zeigt.
 *
 * Für Einstellungen, die genau einmal getroffen werden und danach nur noch
 * nachgesehen werden: Die Form der Organisation steht ganz oben, weil alles
 * daran hängt — aber drei Auswahlkästen als Erstes zu sehen, jedes Mal, wenn
 * jemand die Anschrift ändern will, ist zu viel. Zugeklappt steht dort die
 * Antwort („Interessengemeinschaft"), und wer sie ändern will, klappt auf.
 *
 * Als <details> und nicht als eigener Zustand: Das kann der Browser von
 * selbst, es funktioniert ohne JavaScript, und die Tastaturbedienung ist
 * eingebaut.
 */
function AufklappAbschnitt({ titel, stand, hinweis, children }: {
  titel: string; stand: string; hinweis?: string; children: React.ReactNode;
}) {
  return (
    <details className="p-5 rounded-lg border bg-card group">
      <summary className="flex flex-wrap items-center gap-2 cursor-pointer list-none">
        <ChevronRight
          size={16}
          className="shrink-0 text-muted-foreground transition-transform group-open:rotate-90"
        />
        <h3 className="font-serif text-base font-semibold">{titel}</h3>
        <span className="ml-auto text-sm text-muted-foreground">{stand}</span>
      </summary>
      <div className="mt-3">
        {hinweis && <p className="text-sm text-muted-foreground mb-3">{hinweis}</p>}
        {children}
      </div>
    </details>
  );
}

function Feld({ label, wert, setze }: { label: string; wert: string; setze: (v: string) => void }) {
  return (
    <div>
      <Beschriftung label={label} labelClassName="text-sm">
        <Input value={wert} onChange={(e) => setze(e.target.value)} />
      </Beschriftung>
    </div>
  );
}

/**
 * Farbwahl mit Vorschau.
 *
 * Die Vorschau zeigt einen echten Knopf in der gewählten Farbe, mit der
 * Schrift, die später darauf steht. Ohne das wählt man eine Farbe, findet sie
 * schön, und merkt erst auf der fertigen Seite, dass die Beschriftung darauf
 * nicht zu lesen ist.
 */
function Farbwahl({ label, wert, setze, hinweis, vorschau = "knopf" }: {
  label: string; wert: string; setze: (v: string) => void; hinweis?: string;
  /** Was die Vorschau zeigen soll: einen Knopf, eine Fläche mit Rahmen oder nichts. */
  vorschau?: "knopf" | "flaeche" | "keine";
}) {
  const gueltig = hexToHsl(wert) !== null;
  return (
    <div>
      <Label className="text-sm">{label}</Label>
      <div className="flex items-center gap-2">
        <input
          type="color"
          value={gueltig ? wert : "#000000"}
          onChange={(e) => setze(e.target.value)}
          className="h-9 w-12 rounded border cursor-pointer bg-background"
          aria-label={label}
        />
        <Input value={wert} onChange={(e) => setze(e.target.value)} className="font-mono" />
      </div>
      {gueltig && vorschau === "flaeche" ? (
        // Bei der Flächenfarbe zeigt ein Knopf nichts Nützliches. Gebraucht
        // wird der Abstand zwischen Grund, Kasten und Rahmen – genau der lässt
        // sich falsch einstellen.
        <div
          className="mt-2 rounded-md p-3"
          style={{ background: `hsl(${surfaceColors(wert)?.["--background"]})` }}
        >
          <div
            className="rounded-md border px-3 py-2 text-sm"
            style={{
              background: `hsl(${surfaceColors(wert)?.["--card"]})`,
              borderColor: `hsl(${surfaceColors(wert)?.["--border"]})`,
              color: `hsl(${readableInk(wert)})`,
            }}
          >
            So sieht ein Kasten aus
          </div>
        </div>
      ) : gueltig && vorschau === "keine" ? null : gueltig ? (
        <div
          className="mt-2 inline-flex items-center rounded-md px-4 py-2 text-sm font-medium"
          style={{ background: wert, color: `hsl(${readableInk(wert)})` }}
        >
          So sieht ein Knopf aus
        </div>
      ) : (
        <p className="mt-2 text-xs text-destructive">Keine gültige Farbe (z. B. #dd9933).</p>
      )}
      {hinweis && <p className="text-xs text-muted-foreground mt-1">{hinweis}</p>}
    </div>
  );
}

/**
 * Der Ton der gedämpften Flächen – wahlweise.
 *
 * Normalerweise ergibt er sich aus der Kastenfarbe. Wer eine vorhandene Seite
 * nachbaut, braucht aber deren Sandton genau; dafür lässt er sich hier
 * festlegen. Ausgeschaltet wird die Spalte wieder leer, und es gilt die
 * Ableitung.
 */
function FarbeGedaempft({ kasten, wert, setze }: {
  kasten: string; wert: string | null; setze: (v: string | null) => void;
}) {
  const eigen = Boolean(wert);
  const abgeleitet = (() => {
    const basis = hexToHsl(kasten);
    return basis ? hslToHex({ ...basis, l: Math.max(0, basis.l - 4) }) : "#e5e5e5";
  })();
  return (
    <div>
      <label className="flex items-center gap-2 text-sm">
        <input
          type="checkbox"
          checked={eigen}
          onChange={(e) => setze(e.target.checked ? abgeleitet : null)}
        />
        Eigener Ton für gedämpfte Flächen
      </label>
      {eigen ? (
        <div className="mt-2">
          <Farbwahl
            label="Gedämpfte Flächen"
            wert={wert ?? abgeleitet}
            setze={setze}
            hinweis="Farbbänder und abgesetzte Kästen im Seitenbaukasten („Gedämpft“)."
          />
        </div>
      ) : (
        <p className="text-xs text-muted-foreground mt-1">
          Ergibt sich aus der Farbe der Kästen ({abgeleitet}).
        </p>
      )}
    </div>
  );
}

/**
 * Die Schriftfarbe für Hervorhebungen – wahlweise.
 *
 * Eure Farbe steht auch als Schrift auf der Seite: der Name in der
 * Kopfzeile, der aktive Menüpunkt, Jahreszahlen, Untertitel, Links. Ein
 * kräftiges Orange oder Gelb ist als Knopf richtig, als Schrift auf hellem
 * Grund aber kaum zu lesen. Automatisch abdunkeln hat ein Braun ergeben, das
 * niemand gewählt hätte; deshalb wählt der Verein den Ton selbst, und die
 * Maske sagt dazu, ob er lesbar ist. Knöpfe und Flächen bleiben in eurer
 * Farbe.
 */
function SchriftfarbeHervorhebung({ vereinsfarbe, kasten, dunkel, wert, setze }: {
  vereinsfarbe: string; kasten: string; dunkel: string;
  wert: string | null; setze: (v: string | null) => void;
}) {
  const eigen = Boolean(wert);
  // Gemessen am Seitengrund: zwei Stufen heller als die Kästen, wie in
  // surfaceColors. Auf den Kästen selbst liegt der Wert kaum anders.
  const grund = (() => {
    const basis = hexToHsl(kasten);
    return basis ? hslToHex({ ...basis, l: Math.min(100, basis.l + 2) }) : "#ffffff";
  })();
  const schrift = eigen && wert && hexToHsl(wert) ? wert : vereinsfarbe;
  const wertVereinsfarbe = kontrast(vereinsfarbe, grund);
  return (
    <div className="rounded-md bg-muted/50 p-4">
      <label className="flex items-center gap-2 text-sm font-medium">
        <input
          type="checkbox"
          checked={eigen}
          // Als Ausgangspunkt der dunkle Ton: Der ist sicher lesbar. Ein Ton
          // aus Wappen oder Landesfarben passt meist besser – den trägt man
          // dann ein.
          onChange={(e) => setze(e.target.checked ? (hexToHsl(dunkel) ? dunkel : "#1c1917") : null)}
          className="h-4 w-4 accent-primary"
        />
        Eigene Schriftfarbe für Hervorhebungen
      </label>
      <p className="text-xs text-muted-foreground mt-1">
        Eure Farbe steht auch als Schrift auf der Seite: Name in der Kopfzeile,
        aktiver Menüpunkt, Jahreszahlen, Untertitel, Links. Als Schrift auf
        hellem Grund lesbar ist sie{" "}
        <Kontrastwert wert={wertVereinsfarbe} />.
        Knöpfe und Flächen bleiben in jedem Fall in eurer Farbe.
      </p>
      {eigen && (
        <div className="mt-3 max-w-sm">
          <Farbwahl
            label="Schrift für Hervorhebungen"
            wert={wert ?? ""}
            setze={setze}
            vorschau="keine"
            hinweis="Ein Ton aus eurem Wappen oder euren Landesfarben passt meist besser als eine abgedunkelte Vereinsfarbe."
          />
          <p className="text-xs text-muted-foreground mt-1">
            Lesbar: <Kontrastwert wert={wert ? kontrast(wert, grund) : null} />
          </p>
        </div>
      )}
      {/* Wie es auf der Seite aussieht: Schrift auf dem Seitengrund, daneben
          ein Knopf in eurer Farbe – beides muss zueinander passen. */}
      <div
        className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-2 rounded-md px-4 py-3"
        style={{ background: grund }}
      >
        <span className="font-serif text-lg font-semibold" style={{ color: schrift }}>Euer Vereinsname</span>
        <span className="text-sm font-medium" style={{ color: schrift }}>1290–1310</span>
        <span className="text-sm underline" style={{ color: schrift }}>ein Link</span>
        <span
          className="inline-flex items-center rounded-md px-3 py-1.5 text-sm font-medium"
          style={{ background: vereinsfarbe, color: `hsl(${readableInk(vereinsfarbe)})` }}
        >
          Knopf
        </span>
      </div>
    </div>
  );
}

/** „4,8 : 1 – gut lesbar". Ab 4,5 : 1 reicht es nach WCAG für Fließtext. */
function Kontrastwert({ wert }: { wert: number | null }) {
  if (wert === null) return <span>–</span>;
  const zahl = wert.toLocaleString("de-DE", { maximumFractionDigits: 1, minimumFractionDigits: 1 });
  const urteil = wert >= 4.5 ? "gut lesbar" : wert >= 3 ? "nur für große Schrift" : "zu blass";
  return (
    <span className={wert >= 4.5 ? "font-medium text-foreground" : "font-medium text-destructive"}>
      {zahl} : 1, {urteil}
    </span>
  );
}

function BildKasten({ titel, adresse, ersatz, ersatzHinweis, laedt, hinweis, formate, onDatei, onEntfernen }: {
  titel: string;
  adresse: string | null;
  /** Was ohne eigenes Bild tatsächlich angezeigt wird, falls es so etwas gibt. */
  ersatz: string | null;
  ersatzHinweis: string;
  laedt: boolean;
  hinweis: string;
  /** Welche Dateitypen die Auswahl anbietet. */
  formate?: string;
  onDatei: (d: File | undefined) => void;
  onEntfernen: () => void;
}) {
  const zeigt = adresse ?? ersatz;
  return (
    <div>
      <Label className="text-sm">{titel}</Label>
      <div className="mt-1 flex items-center gap-3">
        <div className="h-16 w-16 rounded border bg-muted/30 flex items-center justify-center overflow-hidden shrink-0">
          {zeigt ? (
            <img src={zeigt} alt="" className="max-h-full max-w-full object-contain" />
          ) : (
            <span className="text-xs text-muted-foreground text-center px-1">kein Bild</span>
          )}
        </div>
        <div className="min-w-0">
          <label className="inline-flex items-center gap-1.5 text-sm text-primary cursor-pointer hover:underline">
            {laedt ? <Loader2 size={14} className="animate-spin" /> : <ImagePlus size={14} />}
            {laedt ? "Wird hochgeladen …" : "Datei wählen"}
            <input
              type="file"
              accept={formate ?? "image/*"}
              className="sr-only"
              disabled={laedt}
              onChange={(e) => { onDatei(e.target.files?.[0]); e.target.value = ""; }}
            />
          </label>
          {adresse && (
            <button
              type="button"
              onClick={onEntfernen}
              className="block text-xs text-muted-foreground hover:text-destructive mt-1"
            >
              Entfernen
            </button>
          )}
          <p className="text-xs text-muted-foreground mt-1">
            {adresse ? hinweis : ersatzHinweis}
          </p>
        </div>
      </div>
    </div>
  );
}

/**
 * Probeversand an die eigene Adresse.
 *
 * Die Meldung des Mailservers steht danach im Klartext da. Genau daran
 * scheitert die Einrichtung sonst: „Es kommt nichts an" ist keine Auskunft,
 * „535 Authentication credentials invalid" schon.
 */
function Probeversand({ ungespeichert }: { ungespeichert: boolean }) {
  const [laeuft, setLaeuft] = useState(false);
  const [ergebnis, setErgebnis] = useState<{ ok: boolean; text: string } | null>(null);

  const senden = async () => {
    setLaeuft(true);
    setErgebnis(null);
    try {
      const { data, error } = await supabase.functions.invoke("mail-test");
      // Bei einem Fehlerstatus steckt die eigentliche Meldung im Rumpf der
      // Antwort, nicht in `error` – sonst stuende hier nur „non-2xx status".
      const rumpf = (data ?? {}) as { ok?: boolean; weg?: string; an?: string; fehler?: string };
      if (rumpf.ok) {
        setErgebnis({ ok: true, text: `Über ${rumpf.weg} an ${rumpf.an} verschickt.` });
      } else {
        const ausRumpf = rumpf.fehler ?? (await readFunctionError(error));
        setErgebnis({ ok: false, text: ausRumpf || "Unbekannter Fehler" });
      }
    } catch (err) {
      setErgebnis({ ok: false, text: err instanceof Error ? err.message : String(err) });
    } finally {
      setLaeuft(false);
    }
  };

  return (
    <div className="rounded-lg border bg-muted/30 p-3">
      <div className="flex flex-wrap items-center gap-3">
        <Button variant="outline" size="sm" onClick={senden} disabled={laeuft}>
          {laeuft ? <Loader2 size={15} className="mr-1 animate-spin" /> : <Send size={15} className="mr-1" />}
          Probeversand an mich
        </Button>
        <p className="text-xs text-muted-foreground">
          Geht an die Adresse, mit der du angemeldet bist.
          {ungespeichert && " Bitte erst speichern. Geprüft wird der gespeicherte Stand."}
        </p>
      </div>
      {ergebnis && (
        <p
          className={`mt-2 flex items-start gap-1.5 text-sm ${
            ergebnis.ok ? "text-foreground" : "text-destructive"
          }`}
        >
          {ergebnis.ok
            ? <CheckCircle2 size={15} className="mt-0.5 shrink-0" />
            : <XCircle size={15} className="mt-0.5 shrink-0" />}
          <span className="break-words">{ergebnis.text}</span>
        </p>
      )}
    </div>
  );
}

/**
 * Wie lange der Bescheid noch für Zuwendungsbestätigungen reicht.
 *
 * Ein Freistellungsbescheid höchstens fünf Jahre, eine Feststellung nach
 * § 60a AO höchstens drei Jahre (§ 63 Abs. 5 AO). Danach darf der Verein keine
 * Zuwendungsbestätigungen mehr ausstellen – das merkt man sonst erst, wenn
 * jemand eine braucht.
 */
function BescheidHinweis({ art, datum }: { art: "exemption" | "assessment_60a"; datum: string | null }) {
  if (!datum) return null;
  const jahre = art === "assessment_60a" ? 3 : 5;
  const bis = plusMonate(datum, jahre * 12);
  const tage = tageBis(bis);
  const farbe = tage < 0 ? "text-destructive" : tage < 180 ? "text-amber-700" : "text-muted-foreground";
  return (
    <p className={`text-xs ${farbe}`}>
      {tage < 0
        ? `Der Bescheid ist älter als ${jahre} Jahre. Zuwendungsbestätigungen darf der Verein erst mit einem neuen Bescheid wieder ausstellen.`
        : `Für Zuwendungsbestätigungen reicht der Bescheid bis ${datumDe(bis)} (§ 63 Abs. 5 AO).`}
    </p>
  );
}
