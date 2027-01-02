import { Suspense } from "react";
import { EINBLENDEN_KARTE, EINBLENDEN_SEITE } from "@/lib/einblenden";
import { Loader2, ChevronRight } from "lucide-react";
import { Haken } from "@/components/ui/haken";
import { Button } from "@/components/ui/button";
import { Gruppentitel } from "@/components/ui/label";
import { Link } from "react-router-dom";
import SEO from "@/components/SEO";
import { MitSatzungslink } from "@/components/MitSatzungslink";
import FormFieldRenderer from "@/components/event-forms/FormFieldRenderer";
import { useMitgliedsantrag, ZWECK, type Mitgliedsantrag } from "@/hooks/useMitgliedsantrag";
import { useWebsiteGestaltung } from "@/hooks/useWebsiteGestaltung";
import { euro } from "@/lib/geld";
import { lazyPage } from "@/lib/nachladen";

const NeuerAntrag = lazyPage(() => import("@/neu/website/seiten/MitgliedWerden"));

type RadioOption = { value: string; label: string };

function RadioGroup({
  value,
  options,
  onChange,
  beschriftetVon,
}: {
  name: string;
  value: string;
  options: RadioOption[];
  onChange: (v: string) => void;
  /** Kennung der Überschrift – damit der Screenreader die Frage zur Auswahl nennt. */
  beschriftetVon?: string;
}) {
  return (
    <div className="flex flex-wrap gap-2 mt-1.5" role="radiogroup" aria-labelledby={beschriftetVon}>
      {options.map((opt) => {
        const selected = value === opt.value;
        return (
          <button
            key={opt.value}
            type="button"
            role="radio"
            aria-checked={selected}
            onClick={() => onChange(opt.value)}
            className={`flex items-center gap-2 rounded-lg border px-3.5 py-2 text-sm transition-all ${
              selected
                ? "border-primary bg-primary/10 text-foreground shadow-sm ring-1 ring-primary/30"
                : "border-input bg-background text-muted-foreground hover:border-primary/50 hover:bg-muted/50"
            }`}
          >
            <span
              className={`flex h-4 w-4 items-center justify-center rounded-full border transition-colors ${
                selected ? "border-primary" : "border-muted-foreground/40"
              }`}
            >
              {selected && <span className="h-2 w-2 rounded-full bg-primary" />}
            </span>
            <span className={selected ? "font-medium" : ""}>{opt.label}</span>
          </button>
        );
      })}
    </div>
  );
}

/** Eine Zustimmung, ohne die der Antrag nicht abgeht. */
function Zustimmung({ feld, text, verlinken, gegeben, onWechsel }: {
  /** Name, unter dem die Prüfung das Feld findet und anspringt. */
  feld: string;
  text: string;
  /** Macht das Wort „Satzung“ im Text zum Link. */
  verlinken: boolean;
  gegeben: boolean;
  onWechsel: (gegeben: boolean) => void;
}) {
  return (
    <label data-feld={feld} className="flex items-start gap-3 cursor-pointer">
      <input
        type="checkbox"
        aria-required="true"
        checked={gegeben}
        onChange={(e) => onWechsel(e.target.checked)}
        className="mt-0.5 h-4 w-4 rounded border-input shrink-0 accent-primary"
      />
      <span className="text-sm">
        <MitSatzungslink text={text} verlinken={verlinken} /> *
      </span>
    </label>
  );
}

/** Der Mitgliedsantrag in der bisherigen Gestaltung. */
function BisherigerAntrag({ antrag }: { antrag: Mitgliedsantrag }) {
  const {
    form, set, felder, feldWert, setzeFeld, arten, modell, gewaehlteArt, betrag,
    erklaerung, zustimmungen, datenschutz, statutes_link, website, setWebsite,
    fehlende, handleSubmit, submitting, submitted, error, org_name, org_short_name,
  } = antrag;

  if (submitted) {
    return (
      <div className="min-h-screen flex items-center justify-center px-4 bg-background">
        <div className={`${EINBLENDEN_KARTE} max-w-md w-full text-center space-y-4 p-8 rounded-xl border bg-card shadow`}>
          <Haken kreis size={48} className="mx-auto text-green-600" />
          <h1 className="font-serif text-2xl font-bold">Antrag eingegangen!</h1>
          <p className="text-muted-foreground text-sm">
            Vielen Dank, <strong>{form.first_name}</strong>! Dein Mitgliedsantrag wird
            vom Vorstand geprüft. Du erhältst eine E-Mail, sobald dein Antrag genehmigt
            wurde.
          </p>
          <Link
            to="/"
            className="inline-flex items-center gap-1 text-sm text-primary hover:underline"
          >
            Zurück zur Startseite <ChevronRight size={14} />
          </Link>
        </div>
      </div>
    );
  }

  return (
    <>
      <SEO
        title={`Mitglied werden bei ${org_short_name}`}
        // In der Trefferliste steht dieser Satz unter dem Titel und entscheidet
        // ueber den Klick; er soll sagen, was einen erwartet.
        description={`Aufnahmeantrag für ${org_name}: Angaben ausfüllen, absenden, fertig. Der Vorstand meldet sich anschliessend bei dir.`}
      />

      <div className="container py-10 max-w-xl px-4">
        <div className={EINBLENDEN_SEITE}>

          {/* Kopf angelehnt ans Briefpapier */}
          <div className="mb-8 pb-6 border-b border-border">

            <h1 className="font-serif text-3xl font-bold text-primary mt-5">
              Mitglied werden
            </h1>
            <p className="text-muted-foreground mt-1.5 text-sm">
              Fülle das Formular vollständig aus. Der Vorstand prüft deinen Antrag und
              schickt dir anschließend eine Einladung per E-Mail.
            </p>
          </div>

          <div className="space-y-6">

            {/* Die Felder kommen aus der Verwaltung, nicht aus dieser Datei.
                Tragende Felder (Vorname, E-Mail, Anschrift …) landen in ihrer
                eigenen Spalte, alles Weitere gesammelt in `extra`. */}
            <section className="p-6 rounded-lg border bg-card space-y-4">
              {felder.length === 0 ? (
                <p className="text-sm text-muted-foreground">Formular wird geladen …</p>
              ) : (
                // Alles über denselben Renderer, auch die Zwischenüberschriften:
                // So zeigt die Vorschau in der Verwaltung wirklich das, was hier
                // steht. Beschriftung, Sternchen und Hilfetext setzt er selbst.
                felder.map((feld) => (
                  <div key={feld.id} data-feld={feld.id}>
                    <FormFieldRenderer
                      field={feld}
                      value={feldWert(feld)}
                      onChange={(v) => setzeFeld(feld, v)}
                      abschnittEbene={2}
                      zweck={feld.column_name ? ZWECK[feld.column_name] : undefined}
                    />
                  </div>
                ))
              )}
            </section>

            <section className="p-6 rounded-lg border bg-card space-y-4">
              <h2 className="font-serif text-lg font-semibold border-b border-border pb-2">
                Mitgliedschaft
              </h2>

              {/* Die Mitgliedsarten kommen aus der Verwaltung. „Student“ und
                  „Rentner“ sind dort einfach zwei weitere Einträge; die
                  Beträge stehen nur beim festen Beitrag dabei. Ankreuzen darf
                  der Antragstellende selbst – ob die Kategorie noch passt,
                  prüft der Verein ohnehin regelmäßig. */}
              {arten.length > 1 && (
                <div className="space-y-1">
                  <Gruppentitel id="frage-mitgliedsart">Art der Mitgliedschaft *</Gruppentitel>
                  <RadioGroup
                    beschriftetVon="frage-mitgliedsart"
                    name="membership_type"
                    value={form.membership_type}
                    options={arten.map((a) => ({
                      value: a.key,
                      label: modell === "fest" && a.amount !== null
                        ? `${a.label} (${euro(a.amount)})`
                        : a.label,
                    }))}
                    onChange={(v) => set("membership_type", v)}
                  />
                  {gewaehlteArt?.description && (
                    <p className="text-xs text-muted-foreground mt-1">{gewaehlteArt.description}</p>
                  )}
                </div>
              )}

              {modell === "fest" && (
                <>
                  <div className="p-3 rounded-md bg-muted/50 text-sm text-muted-foreground">
                    Jahresbeitrag <strong className="text-foreground">{euro(betrag)}</strong>
                  </div>

                  <div className="space-y-1">
                    <Gruppentitel id="frage-beitragseinzug">Beitragseinzug *</Gruppentitel>
                    <RadioGroup
                      beschriftetVon="frage-beitragseinzug"
                      name="contribution_interval"
                      value={form.contribution_interval}
                      options={[
                        { value: "jaehrlich", label: `Jährlich (${euro(betrag)})` },
                        { value: "halbjaehrlich", label: `Halbjährlich (2 × ${euro(betrag / 2)})` },
                      ]}
                      onChange={(v) => set("contribution_interval", v)}
                    />
                    <p className="text-xs text-muted-foreground mt-1">
                      Nach Genehmigung deines Antrags teilen wir dir die Zahlungsmodalitäten
                      per E-Mail mit.
                    </p>
                  </div>
                </>
              )}

              {/* Bei der Umlage gibt es keinen Betrag zu nennen – nur die
                  Verpflichtung, und die steht in der Erklärung weiter unten.
                  Ein leerer Kasten „Jahresbeitrag 0,00 €“ wäre irreführend. */}
              {modell === "umlage" && (
                <p className="text-sm text-muted-foreground">
                  Ein fester Beitrag wird nicht erhoben. Die Mitglieder beteiligen sich
                  anteilig an den Unkosten des Jahres.
                </p>
              )}

              {modell === "keiner" && (
                <p className="text-sm text-muted-foreground">
                  Ein Mitgliedsbeitrag wird nicht erhoben.
                </p>
              )}
            </section>

            <section className="p-6 rounded-lg border bg-card space-y-4">
              <h2 className="font-serif text-lg font-semibold border-b border-border pb-2">
                Einverständnis
              </h2>

              {/* Erklärung und Zustimmungen stehen wortgleich auf dem Antrag,
                  der daraus entsteht – protokolliert wird, was hier zu lesen war. */}
              {erklaerung.length > 0 && (
                <div className="space-y-2 text-sm text-muted-foreground">
                  {erklaerung.map((zeile, i) => (
                    <p key={i} className={i === 0 ? "font-medium text-foreground" : undefined}>
                      {zeile}
                    </p>
                  ))}
                </div>
              )}

              <Zustimmung
                feld="satzung"
                text={zustimmungen[0] ?? ""}
                verlinken={statutes_link}
                gegeben={form.statutes_accepted}
                onWechsel={(gegeben) => set("statutes_accepted", gegeben)}
              />

              <Zustimmung
                feld="datenverarbeitung"
                text={zustimmungen[1] ?? ""}
                verlinken={statutes_link}
                gegeben={form.data_processing_accepted}
                onWechsel={(gegeben) => set("data_processing_accepted", gegeben)}
              />

              {datenschutz && <p className="text-xs text-muted-foreground">{datenschutz}</p>}

              <p className="text-xs text-muted-foreground">
                Mit Absenden bestätigst du die vorstehenden Erklärungen. Das
                Eintrittsdatum ist das Datum der Unterschrift.
              </p>
            </section>

            {/* Honeypot – unsichtbar für Menschen, Bots füllen es aus */}
            <div aria-hidden="true" className="absolute left-[-9999px] h-0 w-0 overflow-hidden" tabIndex={-1}>
              <label htmlFor="website">Website (bitte freilassen)</label>
              <input
                id="website"
                type="text"
                name="website"
                tabIndex={-1}
                autoComplete="off"
                value={website}
                onChange={(e) => setWebsite(e.target.value)}
              />
            </div>

            {error && (
              <p role="alert" className="text-sm text-destructive bg-destructive/10 px-4 py-2 rounded-md">
                {error}
              </p>
            )}


            {fehlende.length > 0 && (
              <div role="alert" className="text-sm text-destructive bg-destructive/10 px-4 py-3 rounded-md">
                <p className="font-medium">Damit der Antrag abgeschickt werden kann, fehlt noch:</p>
                <ul className="mt-1 list-disc pl-5">
                  {fehlende.map((f) => <li key={f.schluessel}>{f.label}</li>)}
                </ul>
              </div>
            )}

            <Button
              onClick={handleSubmit}
              disabled={submitting}
              className="w-full h-11"
            >
              {submitting ? <Loader2 size={16} className="animate-spin mr-2" /> : null}
              Antrag absenden
            </Button>

            <p className="text-xs text-muted-foreground text-center">
              * Pflichtfelder
            </p>
          </div>
        </div>
      </div>
    </>
  );
}

/** Mitglied werden: der Antrag in der Gestaltung, die für die Website gilt. */
export default function MembershipApplication() {
  const antrag = useMitgliedsantrag();
  const { neu } = useWebsiteGestaltung();
  return neu
    ? <Suspense fallback={<div className="min-h-screen" />}><NeuerAntrag antrag={antrag} /></Suspense>
    : <BisherigerAntrag antrag={antrag} />;
}
