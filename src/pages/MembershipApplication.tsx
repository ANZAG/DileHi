import { useEffect, useRef, useState } from "react";
import { EINBLENDEN_KARTE, EINBLENDEN_SEITE } from "@/lib/einblenden";
import { ladeAktuellenBeitragssatz } from "@/daten/mitglieder";
import { invokeFunction } from "@/lib/functionError";
import { Loader2, ChevronRight, FileText } from "lucide-react";
import { Haken } from "@/components/ui/haken";
import { Button } from "@/components/ui/button";
import { Gruppentitel } from "@/components/ui/label";
import { Link } from "react-router-dom";
import SEO from "@/components/SEO";
import { useBranding } from "@/hooks/useBranding";
import { useAntragstexte, fuelleText } from "@/hooks/useAntragstexte";
import { useBeitragsmodell } from "@/hooks/useBeitragsmodell";
import { useAntragsfelder, type Antragsfeld } from "@/hooks/useAntragsfelder";
import FormFieldRenderer, { type Feldzweck } from "@/components/event-forms/FormFieldRenderer";
import { fehlermeldung } from "@/lib/fehlermeldung";
import { betragDe, euro } from "@/lib/geld";
import { beitragsTextSchluessel } from "@/lib/beitragsstufen";

/**
 * Was der Browser in ein Kernfeld selbst eintragen darf. Wer sein Adressbuch
 * im Browser hat, füllt den Antrag so mit einem Tipp; auf dem Handy erscheint
 * bei E-Mail und Telefon die passende Tastatur.
 */
const ZWECK: Record<string, Feldzweck> = {
  first_name: { autoComplete: "given-name" },
  last_name: { autoComplete: "family-name" },
  email: { autoComplete: "email", type: "email" },
  phone: { autoComplete: "tel", type: "tel" },
  birthdate: { autoComplete: "bday" },
  street: { autoComplete: "street-address" },
  zip: { autoComplete: "postal-code", inputMode: "numeric" },
  city: { autoComplete: "address-level2" },
};

const SATZUNG_URL = `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/get-statutes-link`;
const FALLBACK_RATE = 36;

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

/**
 * Setzt {{satzung}} als Verweis auf die Satzung ein; im gedruckten Antrag
 * steht an derselben Stelle schlicht das Wort.
 */
function MitSatzungslink({ text, verlinken }: { text: string; verlinken: boolean }) {
  const marke = "{{satzung}}";
  const teile = text.split(marke);
  if (teile.length === 1) return <>{text}</>;
  // Ohne Verweis bleibt das Wort stehen – der Satz ergibt weiterhin Sinn, und
  // wer die Satzung sehen will, fragt danach.
  if (!verlinken) return <>{teile.join("Satzung")}</>;
  return (
    <>
      {teile[0]}
      <a
        href={SATZUNG_URL}
        target="_blank"
        rel="noopener noreferrer"
        className="text-primary underline inline-flex items-center gap-1"
        onClick={(e) => e.stopPropagation()}
      >
        <FileText size={12} aria-hidden="true" /> Satzung<span className="sr-only"> (öffnet in neuem Fenster)</span>
      </a>
      {teile.slice(1).join(marke)}
    </>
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

const MembershipApplication = () => {
  const [form, setForm] = useState({
    salutation: "",
    first_name: "",
    last_name: "",
    email: "",
    phone: "",
    birthdate: "",
    street: "",
    zip: "",
    city: "",
    membership_type: "aktiv",
    contribution_interval: "jaehrlich",
    statutes_accepted: false,
    data_processing_accepted: false,
  });

  // Honeypot: für Menschen unsichtbar, Bots füllen es gern aus.
  const [website, setWebsite] = useState("");
  // Zeitpunkt der Anzeige; der Server erkennt daran zu schnell abgeschickte Bot-Anträge.
  const renderedAtRef = useRef<number>(Date.now());

  const set = <K extends keyof typeof form>(k: K, v: typeof form[K]) =>
    setForm((p) => ({ ...p, [k]: v }));

  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState("");
  // Erst nach dem ersten Versuch zeigen, was fehlt – vorher wäre es eine
  // Liste von Vorwürfen an ein leeres Formular.
  const [fehlendeZeigen, setFehlendeZeigen] = useState(false);
  const [rate, setRate] = useState<number>(FALLBACK_RATE);
  const { org_name, org_short_name, statutes_link } = useBranding();
  const texte = useAntragstexte();
  const { modell, arten } = useBeitragsmodell();
  const { data: alleFelder = [] } = useAntragsfelder();
  const felder = alleFelder.filter((f) => f.is_active !== false);

  /** Antworten auf die Zusatzfelder – nach Feld-Kennung abgelegt. */
  const [extra, setExtra] = useState<Record<string, unknown>>({});

  // Tragende Felder haben ihre eigene Spalte, alles Weitere landet in `extra`.
  const feldWert = (feld: Antragsfeld) =>
    feld.column_name ? (form as Record<string, unknown>)[feld.column_name] : extra[feld.id];

  const setzeFeld = (feld: Antragsfeld, wert: unknown) => {
    if (feld.column_name) setForm((p) => ({ ...p, [feld.column_name!]: wert as string }));
    else setExtra((p) => ({ ...p, [feld.id]: wert }));
  };


  // „aktiv“ ist die mitgelieferte Vorgabe. Benennt ein Verein seine
  // Mitgliedsarten um oder schaltet sie ab, zeigt das Formular sonst eine
  // Auswahl an, in der nichts markiert ist – und schickt einen Schlüssel mit,
  // den es nicht mehr gibt.
  useEffect(() => {
    if (arten.length === 0) return;
    if (!arten.some((a) => a.key === form.membership_type)) {
      setForm((p) => ({ ...p, membership_type: arten[0].key }));
    }
  }, [arten, form.membership_type]);

  useEffect(() => {
    // Ohne Antwort bleibt der Satz aus der Vorgabe stehen.
    ladeAktuellenBeitragssatz()
      .then((n) => { if (n !== null) setRate(n); })
      .catch(() => undefined);
  }, []);

  // Die Textbausteine des Antrags mit den aktuellen Werten. Sie stehen
  // wortgleich auf dem PDF, das daraus entsteht. Fehlen sie, bleibt der
  // Abschnitt leer statt kaputt.
  // Der Betrag richtet sich nach der gewählten Mitgliedsart. Ohne eigenen Satz
  // gilt der Rückfall aus der Datenbank – derselbe, der auch im PDF steht.
  const gewaehlteArt = arten.find((a) => a.key === form.membership_type);
  const betrag = gewaehlteArt?.amount ?? rate;
  const werte = { verein: org_name, beitrag: betragDe(betrag) };
  const zeilen = (key: string) =>
    fuelleText(texte[key]?.body ?? "", werte)
      .split("\n")
      .map((z) => z.trim())
      .filter(Boolean);
  // Der Satz zum Beitrag haengt am Modell und steht deshalb in einer eigenen
  // Vorlage: „Derzeit betraegt der jaehrliche Beitragssatz …“ ist falsch, wenn
  // es gar keinen gibt.
  const erklaerung = [...zeilen("erklaerung"), ...zeilen(beitragsTextSchluessel(modell))];
  const zustimmungen = zeilen("zustimmungen");
  const datenschutz = zeilen("datenschutz").join(" ");

  // Pflichtfelder legt die Verwaltung fest, nicht eine feste Liste hier – sonst
  // liefen Einstellung und Prüfung auseinander.
  const fehlt = (feld: Antragsfeld) => {
    if (!feld.required || feld.type === "section") return false;
    const wert = feldWert(feld);
    if (Array.isArray(wert)) return wert.length === 0;
    if (typeof wert === "boolean") return !wert;
    return !String(wert ?? "").trim();
  };

  const isValid =
    felder.every((f) => !fehlt(f)) &&
    form.statutes_accepted &&
    form.data_processing_accepted;

  const fehlende = [
    ...felder.filter(fehlt).map((f) => ({ schluessel: f.id, label: f.label })),
    ...(form.statutes_accepted ? [] : [{ schluessel: "satzung", label: "Zustimmung zur Satzung" }]),
    ...(form.data_processing_accepted ? [] : [{ schluessel: "datenverarbeitung", label: "Einwilligung in die Datenverarbeitung" }]),
  ];

  const handleSubmit = async () => {
    if (!isValid) {
      setFehlendeZeigen(true);
      const erstes = fehlende[0];
      if (erstes) {
        const ziel = document.querySelector<HTMLElement>(
          `[data-feld="${erstes.schluessel}"] :is(input, textarea, button, [role="combobox"])`,
        );
        ziel?.focus();
        ziel?.scrollIntoView({ block: "center", behavior: "smooth" });
      }
      return;
    }
    setSubmitting(true);
    setError("");
    try {
      await invokeFunction("submit-application", {
        body: {
          website, // honeypot
          rendered_at: renderedAtRef.current,
          salutation: form.salutation || null,
          first_name: form.first_name.trim(),
          last_name: form.last_name.trim(),
          email: form.email.trim().toLowerCase(),
          phone: form.phone.trim() || null,
          birthdate: form.birthdate || null,
          street: form.street.trim(),
          zip: form.zip.trim(),
          city: form.city.trim(),
          membership_type: form.membership_type,
          contribution_interval: form.contribution_interval,
          statutes_accepted: form.statutes_accepted,
          data_processing_accepted: form.data_processing_accepted,
          // Antworten auf die Zusatzfragen, mit Beschriftung – damit sie im
          // Antrag lesbar sind, auch wenn ein Feld spaeter umbenannt wird.
          extra: Object.fromEntries(
            felder
              .filter((f) => !f.column_name && f.type !== "section")
              .map((f) => [f.id, { label: f.label, wert: extra[f.id] ?? null }])
              .filter(([, e]) => (e as { wert: unknown }).wert !== null && (e as { wert: unknown }).wert !== "")
          ),
        },
      });
      setSubmitted(true);
    } catch (e) {
      setError(fehlermeldung(e, "Unbekannter Fehler. Bitte versuche es erneut."));
    }
    setSubmitting(false);
  };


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


            {fehlendeZeigen && fehlende.length > 0 && (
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
};

export default MembershipApplication;
