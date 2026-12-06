import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import OrganisationsformWahl from "../OrganisationsformWahl";
import { FORMEN, form, type OrgForm } from "@/lib/organisationsform";
import { Feld as Beschriftung } from "@/components/ui/feld";
import { Abschnitt, AufklappAbschnitt, Feld, BescheidHinweis } from "./teile";
import { type Erscheinungsbild } from "./typen";

/** Wer der Verein ist: Organisationsform, Name und Anschrift, Gemeinnützigkeit. */

export function Organisationsform({ e }: { e: Erscheinungsbild }) {
  const { marke } = e;
  return (
    <>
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

    </>
  );
}

export function Verein({ e }: { e: Erscheinungsbild }) {
  const { woerter, entwurf, setze } = e;
  return (
    <>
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

    </>
  );
}

export function Gemeinnuetzigkeit({ e }: { e: Erscheinungsbild }) {
  const { woerter, marke, entwurf, setze } = e;
  return (
    <>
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

    </>
  );
}
