import { useEffect, useRef, useState } from "react";
import { ladeAktuellenBeitragssatz } from "@/daten/mitglieder";
import { invokeFunction } from "@/lib/functionError";
import { useBranding } from "@/hooks/useBranding";
import { useAntragstexte, fuelleText } from "@/hooks/useAntragstexte";
import { useBeitragsmodell } from "@/hooks/useBeitragsmodell";
import { useAntragsfelder, type Antragsfeld } from "@/hooks/useAntragsfelder";
import type { Feldzweck } from "@/components/event-forms/FormFieldRenderer";
import { fehlermeldung } from "@/lib/fehlermeldung";
import { betragDe } from "@/lib/geld";
import { beitragsTextSchluessel } from "@/lib/beitragsstufen";

/**
 * Was der Browser in ein Kernfeld selbst eintragen darf. Wer sein Adressbuch
 * im Browser hat, füllt den Antrag so mit einem Tipp; auf dem Handy erscheint
 * bei E-Mail und Telefon die passende Tastatur.
 */
export const ZWECK: Record<string, Feldzweck> = {
  first_name: { autoComplete: "given-name" },
  last_name: { autoComplete: "family-name" },
  email: { autoComplete: "email", type: "email" },
  phone: { autoComplete: "tel", type: "tel" },
  birthdate: { autoComplete: "bday" },
  street: { autoComplete: "street-address" },
  zip: { autoComplete: "postal-code", inputMode: "numeric" },
  city: { autoComplete: "address-level2" },
};

/** Verein ohne hinterlegten Beitragssatz. */
const FALLBACK_RATE = 36;

/**
 * Der Mitgliedsantrag ohne seine Darstellung: Felder, Texte, Prüfung und
 * Absenden. Beide Gestaltungen der Website zeigen denselben Antrag.
 */
export function useMitgliedsantrag() {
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

  return {
    form, set, felder, feldWert, setzeFeld,
    arten, modell, gewaehlteArt, betrag,
    erklaerung, zustimmungen, datenschutz, statutes_link,
    website, setWebsite,
    fehlende: fehlendeZeigen ? fehlende : [],
    handleSubmit, submitting, submitted, error,
    org_name, org_short_name,
  };
}

export type Mitgliedsantrag = ReturnType<typeof useMitgliedsantrag>;
