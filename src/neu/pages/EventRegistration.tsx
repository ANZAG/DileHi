import { useState, useEffect, useMemo, useRef } from "react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { ladeAnmeldeVorgaben, ladeZelte, mitgliedSchluessel } from "@/daten/mitglieder";
import {
  aendereAnmeldungAlsGast, aendereAnmeldungMitAntworten, ladeAnmeldungZumAendern, ladeAntwortenVon,
  ladeEigeneAnmeldung, ladeFormularMitSchluessel, reicheAnmeldungEin, sageZu,
} from "@/daten/veranstaltungen";
import { alsJson, ausJson } from "@/lib/json";
import { useAuth } from "@/hooks/useAuth";
import { useToast } from "@/hooks/use-toast";
import { useQuery } from "@tanstack/react-query";
import { isSameDay, isSameMonth, parseISO } from "date-fns";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import FormFieldRenderer, { isFieldVisible } from "@/neu/components/event-forms/FormFieldRenderer";
import { EINBLENDEN_KARTE, EINBLENDEN_SEITE } from "@/lib/einblenden";
import { Check, ChevronLeft, Pencil } from "lucide-react";
import { Haken } from "@/components/ui/haken";
import SEO from "@/components/SEO";
import { alsAntwort, type AnwesenheitsAntwort, type Antworten, type FormField } from "@/lib/formularfelder";
import { findFieldByRole } from "@/components/event-forms/fieldRoles";
import { fehlermeldung } from "@/lib/fehlermeldung";
import { nachMuster } from "@/lib/datumsmuster";

interface FormData {
  form: { id: string; title: string; description: string | null; is_open: boolean; event_id: string; settings?: { opens_at?: string; closes_at?: string } };
  event: { title: string; start_date: string; end_date: string | null; location: string | null; all_day: boolean };
  fields: FormField[];
}

interface Props {
  /** Wird intern gesetzt, wenn die Anmeldung im Mitgliederbereich laeuft. */
  tokenOverride?: string;
  /** Innerhalb des Mitgliederbereichs: ohne Suchmaschinen-Angaben, mit Rueckweg. */
  internal?: boolean;
}

export default function EventRegistration({ tokenOverride, internal = false }: Props = {}) {
  const { token: tokenFromUrl } = useParams<{ token: string }>();
  const token = tokenOverride ?? tokenFromUrl;
  const [searchParams] = useSearchParams();
  const editToken = searchParams.get("edit");
  const { user } = useAuth();
  const { toast } = useToast();

  const [formData, setFormData] = useState<FormData | null>(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  // Was beim Absenden noch fehlte; die Liste schrumpft, während man ausfüllt.
  const [fehlendeZeigen, setFehlendeZeigen] = useState(false);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [answers, setAnswers] = useState<Antworten>({});
  const [isEditMode, setIsEditMode] = useState(false);
  const [schritt, setSchritt] = useState(0);
  const [weitester, setWeitester] = useState(0);
  const [werAendern, setWerAendern] = useState(false);
  const kopfRef = useRef<HTMLHeadingElement>(null);
  const [existingResponseId, setExistingResponseId] = useState<string | null>(null);
  const [guestEditToken, setGuestEditToken] = useState<string | null>(editToken);

  // Formular über den Bearbeitungsschlüssel eines Gasts laden.
  useEffect(() => {
    if (!editToken) return;
    (async () => {
      const data = await ladeAnmeldungZumAendern(editToken).catch(() => null);
      if (!data) {
        // Weiter mit dem öffentlichen Schlüssel.
        setGuestEditToken(null);
        return;
      }
      // Die Funktion antwortet mit JSON: das Formular wie beim öffentlichen
      // Aufruf, dazu die eigene Anmeldung und ihre Antworten.
      const d = ausJson<FormData & {
        response: { id: string; respondent_name: string; respondent_email: string | null };
        answers: { field_id: string; value: unknown }[] | null;
      }>(data);
      setFormData({
        form: d.form,
        event: d.event,
        fields: d.fields,
      });
      setName(d.response.respondent_name);
      setEmail(d.response.respondent_email || "");
      setExistingResponseId(d.response.id);
      setIsEditMode(true);

      const answerMap: Antworten = {};
      (d.answers || []).forEach((a) => {
        answerMap[a.field_id] = a.value;
      });
      setAnswers(answerMap);
      setLoading(false);
    })();
  }, [editToken]);

  // Formular über den öffentlichen Schlüssel laden.
  useEffect(() => {
    if (!token || editToken) return;
    // Ohne Formular – auch bei einem Fehler – zeigt die Seite „nicht gefunden“.
    ladeFormularMitSchluessel(token)
      .catch(() => null)
      .then((data) => {
        if (data) setFormData(ausJson<FormData>(data));
        setLoading(false);
      });
  }, [token, editToken]);

  // Vorbefuellung fuer angemeldete Mitglieder. Ernaehrung und Allergien werden
  // ueber die Feldrolle zugeordnet, nicht ueber den Beschriftungstext – sonst
  // bliebe die Vorbefuellung aus, sobald ein Feld anders heisst.
  useEffect(() => {
    if (user && !editToken) {
      // Vorbefüllen ist eine Hilfe, keine Voraussetzung: Ohne Profil bleibt das Formular leer.
      ladeAnmeldeVorgaben(user.id)
        .catch(() => null)
        .then((data) => {
          if (!data) return;
          if (data.display_name) setName(data.display_name);
          if (data.diet || data.allergies) {
            setAnswers((prev) => {
              const updated = { ...prev };
              const all = (formData?.fields ?? []) as FormField[];
              const dietField = findFieldByRole(all, "catering.diet");
              const allergyField = findFieldByRole(all, "catering.allergies");
              if (data.diet && dietField && !updated[dietField.id]) {
                updated[dietField.id] = data.diet;
              }
              if (data.allergies && allergyField && !updated[allergyField.id]) {
                updated[allergyField.id] = data.allergies;
              }
              return updated;
            });
          }
        });
      setEmail(user.email || "");
    }
  }, [user, editToken, formData?.fields]);

  // Bestehende Anmeldung eines angemeldeten Mitglieds laden.
  useEffect(() => {
    if (!user || !formData?.form.id || editToken) return;
    (async () => {
      let resp: Awaited<ReturnType<typeof ladeEigeneAnmeldung>>;
      try {
        resp = await ladeEigeneAnmeldung(formData.form.id, user.id);
      } catch (err) {
        // Sonst legte das Absenden eine zweite Anmeldung neben die erste.
        toast({ title: "Deine Anmeldung ließ sich nicht laden", description: (err as Error).message, variant: "destructive" });
        return;
      }

      if (resp) {
        setExistingResponseId(resp.id);
        setIsEditMode(true);
        setName(resp.respondent_name);
        if (resp.respondent_email) setEmail(resp.respondent_email);

        const existingAnswers = await ladeAntwortenVon(resp.id).catch(
          (err: Error): Awaited<ReturnType<typeof ladeAntwortenVon>> => {
            toast({ title: "Deine Antworten ließen sich nicht laden", description: err.message, variant: "destructive" });
            return [];
          },
        );

        if (existingAnswers.length > 0) {
          const answerMap: Antworten = {};
          existingAnswers.forEach((a) => {
            answerMap[a.field_id] = a.value;
          });
          setAnswers(answerMap);
        }
      }
    })();
  // `toast` ist die eine Funktion des Moduls und ändert sich nie.
  }, [user, formData?.form.id, editToken, toast]);

  // Jeder Abschnitt des Formulars ist ein Schritt. Gäste nennen zuerst ihren Namen, bei Mitgliedern steht er schon fest.
  const schritte = useMemo(() => {
    const liste: { titel: string; hinweis: string | null; felder: FormField[]; person?: boolean }[] = [];
    if (!user) liste.push({ titel: "Wer kommt?", hinweis: null, felder: [], person: true });
    for (const f of formData?.fields ?? []) {
      if (f.type === "section") liste.push({ titel: f.label, hinweis: f.description, felder: [] });
      else if (liste.length === 0 || liste.at(-1)!.person) liste.push({ titel: "Deine Angaben", hinweis: null, felder: [f] });
      else liste.at(-1)!.felder.push(f);
    }
    return liste.filter((s) => s.person || s.felder.length > 0);
  }, [formData?.fields, user]);

  const { data: memberTents = [] } = useQuery({
    queryKey: mitgliedSchluessel.zelteVon(user?.id),
    enabled: !!user,
    queryFn: () => ladeZelte(user!.id),
  });

  useEffect(() => {
    if (submitted && user) {
      const timer = setTimeout(() => {
        window.location.href = "/intern/veranstaltungen";
      }, 3000);
      return () => clearTimeout(timer);
    }
  }, [submitted, user]);

  const fehlende = (): { schluessel: string; label: string }[] => {
    if (!formData) return [];
    const offen = formData.fields
      .filter((f) => f.type !== "section" && f.required && isFieldVisible(f, formData.fields, answers))
      .filter((f) => {
        const val = answers[f.id];
        if (val === undefined || val === null || val === "" || (Array.isArray(val) && val.length === 0)) return true;
        return f.type === "attendance_days" && !alsAntwort<AnwesenheitsAntwort>(val)?.days?.length;
      })
      .map((f) => ({ schluessel: f.id, label: f.label }));
    return name.trim() ? offen : [{ schluessel: "name", label: "Name" }, ...offen];
  };

  const geheZu = (ziel: number) => {
    setSchritt(ziel);
    setWeitester((w) => Math.max(w, ziel));
    // Der neue Schritt beginnt oben; ohne Fokus wüsste ein Bildschirmleser nichts vom Wechsel.
    requestAnimationFrame(() => { kopfRef.current?.focus({ preventScroll: true }); window.scrollTo({ top: 0, behavior: "smooth" }); });
  };

  const handleSubmit = async () => {
    if (!formData) return;

    const offen = fehlende();
    if (offen.length > 0) {
      setFehlendeZeigen(true);
      const ziel = schritte.findIndex((s) => (s.person && offen[0].schluessel === "name") || s.felder.some((f) => f.id === offen[0].schluessel));
      if (ziel >= 0) geheZu(ziel);
      return;
    }

    setSubmitting(true);
    try {
      // Gast ändert über den Bearbeitungsschlüssel.
      if (guestEditToken && !user) {
        const answerArray = visibleFields
          .filter((f) => answers[f.id] !== undefined)
          .map((f) => ({ field_id: f.id, value: alsJson(answers[f.id]) }));

        await aendereAnmeldungAlsGast({
          aenderungsSchluessel: guestEditToken,
          name: name.trim(),
          email: email.trim() || null,
          antworten: answerArray,
        });
        setSubmitted(true);
        toast({ variant: "erfolg", title: "Anmeldung aktualisiert!" });
      } else if (isEditMode && existingResponseId) {
        // Mitglied ändert seine Anmeldung.
        await aendereAnmeldungMitAntworten(
          existingResponseId,
          { name: name.trim(), email: email.trim() || null },
          visibleFields
            .filter((f) => answers[f.id] !== undefined)
            .map((f) => ({ field_id: f.id, value: alsJson(answers[f.id]) })),
        );

        setSubmitted(true);
        toast({ variant: "erfolg", title: "Anmeldung aktualisiert!" });
      } else {
        const answerArray = visibleFields
          .filter((f) => answers[f.id] !== undefined)
          .map((f) => ({
            field_id: f.id,
            value: alsJson(answers[f.id]),
          }));

        const returnedEditToken = await reicheAnmeldungEin({
          token: token!,
          name: name.trim(),
          email: email.trim() || null,
          antworten: answerArray,
        });

        // Angemeldete Mitglieder sagen dem Termin zugleich zu.
        if (user && formData.form.event_id) {
          // Die Anmeldung steht schon. Scheitert die Zusage, ist das kein Grund,
          // „Fehler beim Absenden“ zu melden – sonst sendet jemand ein zweites Mal.
          await sageZu(formData.form.event_id, user.id).catch((err) =>
            console.warn("Zusage zur Veranstaltung nicht eingetragen:", err),
          );
        }

        // Den Inhalt der Bestätigung baut der Server aus dem Bearbeitungsschlüssel.
        if (email.trim() && returnedEditToken) {
          supabase.functions.invoke("confirm-registration", {
            body: { editToken: returnedEditToken },
          }).catch(() => {});
        }

        setSubmitted(true);
        toast({ variant: "erfolg", title: "Anmeldung erfolgreich!" });
      }
    } catch (err) {
      toast({ title: "Fehler beim Absenden", description: fehlermeldung(err), variant: "destructive" });
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="container py-20 text-center">
        <p className="text-muted-foreground">Formular wird geladen …</p>
      </div>
    );
  }

  if (!formData) {
    return (
      <div className="container py-20 text-center">
        {!internal && <SEO title="Formular nicht gefunden" noindex />}
        <h1 className="text-xl font-bold mb-2">Formular nicht gefunden</h1>
        <p className="text-muted-foreground">Dieses Formular existiert nicht oder ist geschlossen.</p>
      </div>
    );
  }

  const now = new Date();
  const opensAt = formData?.form.settings?.opens_at ? new Date(formData.form.settings.opens_at) : null;
  const closesAt = formData?.form.settings?.closes_at ? new Date(formData.form.settings.closes_at) : null;
  const isOutsideWindow = (opensAt && now < opensAt) || (closesAt && now > closesAt);

  if (formData && !submitted && isOutsideWindow) {
    return (
      <div className="container py-20 text-center">
        {!internal && <SEO title="Anmeldung nicht möglich" noindex />}
        <h1 className="text-xl font-bold mb-2">Anmeldung nicht möglich</h1>
        <p className="text-muted-foreground">
          {opensAt && now < opensAt
            ? `Die Anmeldung öffnet am ${nachMuster(opensAt, "d. MMMM yyyy, HH:mm 'Uhr'")}.`
            : `Die Anmeldung ist seit dem ${nachMuster(closesAt!, "d. MMMM yyyy, HH:mm 'Uhr'")} geschlossen.`}
        </p>
      </div>
    );
  }

  if (submitted) {
    return (
      <div className="container py-20 max-w-lg text-center">
        {!internal && <SEO title="Anmeldung erfolgreich" description="Deine Anmeldung wurde gespeichert." noindex />}
        <div className={EINBLENDEN_KARTE}>
          <Haken kreis size={64} className="mx-auto text-primary mb-4" />
          <h1 className="text-2xl font-serif font-bold mb-2">
            {isEditMode ? "Änderungen gespeichert!" : "Vielen Dank!"}
          </h1>
          <p className="text-muted-foreground">
            {isEditMode
              ? `Deine Anmeldung für „${formData.event.title}“ wurde aktualisiert.`
              : `Deine Anmeldung für „${formData.event.title}“ wurde gespeichert.`}
          </p>
          {!isEditMode && email.trim() && (
            <p className="text-sm text-muted-foreground mt-2">Eine Bestätigung wurde an {email} gesendet.</p>
          )}
          {user && (
            <p className="text-sm text-muted-foreground mt-3">Du wirst in 3 Sekunden zurückgeleitet…</p>
          )}
          <Button variant="outline" className="mt-4" onClick={() => window.history.back()}>
            Zurück
          </Button>
        </div>
      </div>
    );
  }

  const visibleFields = formData.fields.filter(
    (f) => f.type === "section" || isFieldVisible(f, formData.fields, answers)
  );

  const aktuell = schritte[Math.min(schritt, schritte.length - 1)];
  const letzter = schritt >= schritte.length - 1;
  const fehltHier = fehlende().filter((x) => (aktuell?.person && x.schluessel === "name") || aktuell?.felder.some((f) => f.id === x.schluessel));
  const weiter = () => {
    if (fehltHier.length > 0) { setFehlendeZeigen(true); return; }
    setFehlendeZeigen(false);
    geheZu(schritt + 1);
  };
  const von = parseISO(formData.event.start_date);
  const bis = formData.event.end_date ? parseISO(formData.event.end_date) : von;
  const mehrtaegig = !isSameDay(von, bis);
  const wann = mehrtaegig
    ? `${nachMuster(von, isSameMonth(von, bis) ? "d." : "d. MMMM")} bis ${nachMuster(bis, "d. MMMM yyyy")}`
    : nachMuster(von, "EEEE, d. MMMM yyyy");

  const personenfelder = (
    <div className="grid gap-4 sm:grid-cols-2">
      <div data-feld="name">
        <Label htmlFor="registration-name">Name</Label>
        <Input
          id="registration-name" name="name" autoComplete="name" aria-required
          value={name} onChange={(e) => setName(e.target.value)} placeholder="Dein Name"
        />
      </div>
      <div>
        <Label htmlFor="registration-email">E-Mail</Label>
        <Input
          id="registration-email" name="email" type="email" autoComplete="email"
          value={email} onChange={(e) => setEmail(e.target.value)} placeholder="Für die Bestätigung"
        />
      </div>
    </div>
  );

  return (
    <div className="container py-8 max-w-2xl px-4">
      {!internal && (
        // Der Verweis mit dem Kennwort in der Adresse geht an die Eingeladenen,
        // nicht an Suchmaschinen.
        <SEO
          title={`Anmeldung – ${formData.event.title}`}
          description={formData.form.description || `Anmeldeformular für ${formData.event.title}`}
          noindex
        />
      )}
      {internal && (
        <Link to="/intern/veranstaltungen" className="zurueck">
          <ChevronLeft aria-hidden strokeWidth={1.7} />Veranstaltungen
        </Link>
      )}
      <div className={`${EINBLENDEN_SEITE} anmelden`}>
        <div className="mb-6"><div><h1>{formData.event.title}</h1></div></div>
        <p className="wann"><b>{wann}</b>{formData.event.location && `, ${formData.event.location}`}{formData.form.description && <><br />{formData.form.description}</>}</p>

        {schritte.length > 1 && (
          <ol className="schrittleiste" aria-label="Schritte der Anmeldung">
            {schritte.map((s, i) => {
              const fertig = i !== schritt && (isEditMode || i < weitester || (i === weitester && i < schritt));
              return (
                <li key={s.titel + i} className={fertig ? "fertig" : undefined}>
                  <button type="button" onClick={() => geheZu(i)} aria-current={i === schritt ? "step" : undefined} aria-label={`Schritt ${i + 1}: ${s.titel}`}>
                    <i>{fertig ? <Check size={16} strokeWidth={2.6} aria-hidden /> : i + 1}</i><span>{s.person ? "Name" : s.titel}</span>
                  </button>
                </li>
              );
            })}
          </ol>
        )}

        {aktuell && (
          <div className="schrittinhalt" key={schritt}>
            <h2 ref={kopfRef} tabIndex={-1}>{aktuell.titel}</h2>
            {aktuell.hinweis && <p>{aktuell.hinweis}</p>}
            {aktuell.person && personenfelder}
            {aktuell.felder.filter((f) => isFieldVisible(f, formData.fields, answers)).map((field) => (
              <div key={field.id} data-feld={field.id} className={field.label === aktuell.titel ? "gleich" : undefined}>
                <FormFieldRenderer
                  field={field}
                  value={answers[field.id]}
                  onChange={(v) => setAnswers((prev) => ({ ...prev, [field.id]: v }))}
                  eventStartDate={formData.event.start_date}
                  eventEndDate={formData.event.end_date}
                  memberTents={memberTents}
                  abschnittEbene={2}
                  inSchritten
                />
              </div>
            ))}
            {letzter && user && (werAendern ? personenfelder : (
              <div className="wer">
                <span><b>{name || "Dein Name fehlt noch"}</b><small>{email ? `Bestätigung an ${email}` : "Ohne Bestätigung per E-Mail"}</small></span>
                <button type="button" onClick={() => setWerAendern(true)} aria-label="Name und E-Mail ändern"><Pencil size={18} /></button>
              </div>
            ))}
            {fehlendeZeigen && fehltHier.length > 0 && (
              <p role="alert" className="fehlt">Hier fehlt noch: {fehltHier.map((f) => f.label).join(", ")}</p>
            )}
          </div>
        )}

        <div className="weiter">
          {schritt > 0 && <button type="button" className="leise" onClick={() => geheZu(schritt - 1)}>Zurück</button>}
          {isEditMode && !letzter && <button type="button" className="leise" onClick={weiter}>Weiter</button>}
          {letzter || isEditMode ? (
            <button type="button" className="haupt" onClick={handleSubmit} disabled={submitting}>
              {submitting ? "Wird gespeichert …" : isEditMode ? "Änderungen speichern" : "Anmelden"}
            </button>
          ) : (
            <button type="button" className="haupt" onClick={weiter}>Weiter zu {schritte[schritt + 1].titel}</button>
          )}
        </div>
      </div>
    </div>
  );
}
