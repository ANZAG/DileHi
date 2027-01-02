import { cloneElement, isValidElement, useState, useMemo, useEffect, useRef } from "react";
import { useParams, useNavigate, useSearchParams } from "react-router-dom";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  ladeAnmeldungen,
  loescheAnmeldung,
  useFormular,
  useFormularFelder,
  useVeranstaltung,
  veranstaltungSchluessel,
} from "@/daten/veranstaltungen";
import { ladeAlleZelte, mitgliedSchluessel, useMitgliederverzeichnis } from "@/daten/mitglieder";
import { ladeAnmeldungenFuerPlanung, ladeKuechenausgaben, planungSchluessel } from "@/daten/planung";
import { useVereinszelte } from "@/daten/vereinszelte";
import { NeuHier } from "@/components/onboarding/NeuHier";
import { useAuth } from "@/hooks/useAuth";
import { Button } from "@/components/ui/button";
import { Zeltkachel } from "@/neu/components/anmeldung/Grundriss";
import { Abschnitt, Dabei } from "@/neu/components/anmeldung/Dashboard";
import { lesePersonen } from "@/neu/components/anmeldung/auswertung";
import Aufklapper from "@/neu/components/anmeldung/Aufklapper";
import { isSameDay, isSameMonth, parseISO } from "date-fns";
import { tageBis } from "@/lib/datum";
import { nachMuster } from "@/lib/datumsmuster";
import { Download, MessageCircle, Trash2 } from "lucide-react";
import { Seitenkopf } from "@/neu/components/intern/Seitenkopf";
import { Aufgaben, Zaehler, Zustaendig } from "@/neu/components/planung/Bausteine";
import Planung from "@/neu/components/planung/Planung";
import { bauePunkte } from "@/neu/components/planung/punkte";
import Punktliste from "@/neu/components/planung/Punktliste";
import { usePlanung } from "@/neu/components/planung/usePlanung";
import { istUeblich, ueblicheAufgaben, type Einstellungen } from "@/neu/components/planung/planung";
import { Rueckfrage } from "@/components/ui/rueckfrage";
import { readFormSettings, useFormSettings } from "@/components/event-forms/formSettings";
import { findFieldByRole, findFieldsByRole } from "@/components/event-forms/fieldRoles";
import { type HelperTaskResult } from "@/neu/components/evaluation/EvalHelperTasks";
import { aggregateCatering } from "@/components/evaluation/aggregateCatering";
import LinkWithQr from "@/components/evaluation/LinkWithQr";
import {
  type FormField,
  type FormResponse,
  type FormAnswer,
  type HelperTask,
  type ZeltAntwort, type AnwesenheitsAntwort,
  alsAntwort
} from "@/lib/formularfelder";
import { mitFreienPlaetzen } from "@/neu/components/zelte/frei";
import { mitZelt, ohneZelt } from "@/components/evaluation/freierPlan";
import { standardaufbau } from "@/components/evaluation/standardplaetze";
import { ablageBeimVerein, adresseBeimVerein } from "@/components/evaluation/platzbild";
import WeitereZelte from "@/neu/components/zelte/WeitereZelte";
import { sammleZelte } from "@/components/evaluation/lagerzelte";
import Platzbildwahl from "@/components/evaluation/Platzbildwahl";
import { useModule } from "@/hooks/useModule";
import { moduleOn } from "@/lib/module";
import { sichererName } from "@/lib/dateiname";
import { speichereAls } from "@/lib/herunterladen";
import EvalAreaCalculator from "@/neu/components/evaluation/EvalAreaCalculator";
import EvalResponsesTable from "@/neu/components/evaluation/EvalResponsesTable";
import { antwortAlsText } from "@/components/event-forms/antwortText";

/** Wann die Veranstaltung ist und wie lange noch Zeit bleibt. */
function zeitraum(beginn: string, ende?: string | null) {
  const von = parseISO(beginn), bis = parseISO(ende ?? beginn);
  const tage = tageBis(beginn);
  const am = isSameDay(von, bis) ? nachMuster(von, "d. MMMM yyyy")
    : `${nachMuster(von, isSameMonth(von, bis) ? "d." : "d. MMMM")} bis ${nachMuster(bis, "d. MMMM yyyy")}`;
  return tage > 0 ? `${am}, in ${tage} ${tage === 1 ? "Tag" : "Tagen"}` : am;
}

const KEINE_VEREINSZELTE: never[] = [];

/**
 * Planung einer Veranstaltung: eine Übersicht aller Punkte und hinter jedem
 * eine eigene Seite. Die Adresse merkt sich den Punkt in `?reiter=`.
 *
 * @param formular Baukasten für die Fragen; steht unter „Anmeldung“.
 * @param start    Punkt ohne `?reiter=` in der Adresse; so führt …/formular
 *                 weiter zum Formular.
 */
export default function EventFormEvaluation({ formular, start }: { formular?: React.ReactNode; start?: string } = {}) {
  const { eventId } = useParams<{ eventId: string }>();
  const { user, hasPermission } = useAuth();
  const canModerate = hasPermission("events.moderate");
  // Die Lager-Bloecke unten lassen sich als Modul abschalten.
  const { data: module } = useModule();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const [suche] = useSearchParams();
  const [loeschen, setLoeschen] = useState(false);

  const [selectedClubTents, setSelectedClubTents] = useState<string[]>([]);
  const [spacing, setSpacing] = useState(0);
  const [poolTentIds, setPoolTentIds] = useState<string[]>([]);
  const [groupLink, setGroupLink] = useState("");

  const { data: event } = useVeranstaltung(eventId);
  const { data: form, isLoading: formularLaedt } = useFormular(eventId);
  const vorbei = !!event && new Date(event.end_date ?? event.start_date) < new Date();
  const uebliche = useMemo(
    () => (event ? ueblicheAufgaben({ beginn: event.start_date, angelegt: form?.created_at, vorbei }) : []),
    [event, form?.created_at, vorbei],
  );
  const { planung, zugang, mithilfe, speichere: speicherePlanung, laedt: planungLaedt } = usePlanung(eventId, uebliche);
  const einst: Einstellungen = { ...(readFormSettings(form) as Einstellungen), ...planung };

  // Lokalen Zustand einmal je Formular aus den Einstellungen übernehmen, auch aus dem Cache.
  const formSettingsKey = form?.id;
  const settingsApplied = useRef<string | null>(null);
  useEffect(() => {
    if (!form?.settings || settingsApplied.current === form.id) return;
    settingsApplied.current = form.id;
    const s = readFormSettings(form);
    setSpacing(s.spacing_m ?? 0);
    setSelectedClubTents(s.club_tents ?? []);
    setPoolTentIds(s.pool_tent_ids ?? []);
    // whatsapp_link weiterlesen, damit bestehende Links bleiben; geschrieben
    // wird nur group_link.
    setGroupLink(s.group_link ?? s.whatsapp_link ?? "");
  }, [formSettingsKey, form]);

  const { data: fields = [] } = useFormularFelder(form?.id);

  const { data: responses = [], isLoading: anmeldungenLaden } = useQuery({
    queryKey: zugang.leads ? veranstaltungSchluessel.anmeldungen(form?.id) : planungSchluessel.anmeldungen(eventId),
    queryFn: () => (zugang.leads ? ladeAnmeldungen(form!.id) : ladeAnmeldungenFuerPlanung(eventId!)),
    enabled: !!form?.id && !planungLaedt,
  });

  const { data: allMemberTents = [] } = useQuery({
    queryKey: mitgliedSchluessel.alleZelte(),
    queryFn: ladeAlleZelte,
  });

  const { data: members = [] } = useMitgliederverzeichnis();
  const siehtAuslagen = hasPermission("expenses.manage") || zugang.answers;
  const { data: ausgaben = [] } = useQuery({
    queryKey: planungSchluessel.kuechenausgaben(eventId), queryFn: () => ladeKuechenausgaben(eventId!), enabled: !!eventId && moduleOn(module, "expense_claims"),
  });
  const { data: vereinszelte = KEINE_VEREINSZELTE } = useVereinszelte();
  const standard = useMemo(() => standardaufbau(vereinszelte), [vereinszelte]);
  const bildablage = useMemo(() => ablageBeimVerein(eventId ?? "", form?.id ?? ""), [eventId, form?.id]);
  const freiePlaetze = einst.plan_freie_plaetze ?? 0;
  const eigeneZelte = einst.own_tents;
  const laedt = formularLaedt || planungLaedt || anmeldungenLaden;

  // Nur die Änderung senden, nicht den ganzen settings-Blob aus dem Browser-Cache.
  const saveSettings = useFormSettings(form?.id, eventId);
  /** Die Planung liegt in eigenen Einträgen, alles andere in den Einstellungen des Formulars. */
  const schreibe = (patch: Partial<Einstellungen>) => {
    const teil = (zurPlanung: boolean) => Object.fromEntries(Object.entries(patch).filter(([name]) => name.startsWith("plan_") === zurPlanung));
    if (Object.keys(teil(true)).length > 0) speicherePlanung(teil(true));
    if (Object.keys(teil(false)).length > 0) saveSettings.mutate(teil(false));
  };

  const getAnswer = (response: FormResponse & { answers: FormAnswer[] }, fieldId: string) => {
    const answer = response.answers?.find((a) => a.field_id === fieldId);
    return answer?.value;
  };

  const summary = useMemo(() => {
    // Felder werden ueber ihre Rolle gefunden, nicht ueber den Beschriftungstext;
    // Formulare ohne Rollen erkennt findFieldByRole weiterhin am Text.
    const tentField = findFieldByRole(fields, "lodging.tent");
    const attendanceField = findFieldByRole(fields, "attendance.days");
    const carField = findFieldsByRole(fields, "transport.own_car");
    const trailerField = findFieldsByRole(fields, "transport.trailer");
    const canTowField = findFieldsByRole(fields, "transport.can_tow");
    const kitchenField = findFieldsByRole(fields, "helper.kitchen");
    const shoppingField = findFieldsByRole(fields, "helper.shopping");
    const seatsField = findFieldsByRole(fields, "transport.seats");
    const dietField = findFieldByRole(fields, "catering.diet");
    const allergyField = findFieldByRole(fields, "catering.allergies");
    const helperField = findFieldByRole(fields, "helper.tasks");
    const helperTasks: HelperTask[] =
      helperField && Array.isArray(helperField.settings?.tasks) ? helperField.settings.tasks : [];
    const helperCounts = new Map<string, string[]>(helperTasks.map((t) => [t.key, []]));

    const { zelte: stehende, ohneGroesse, angemeldet: zeltzahl, schlafplaetze: totalCapacity } = sammleZelte({
      responses, tentField, profilzelte: allMemberTents, poolIds: poolTentIds, vereinszelte, vereinszeltIds: selectedClubTents, eigene: eigeneZelte,
    });
    const tentItems = mitFreienPlaetzen(stehende, freiePlaetze);
    const dayCount: Record<string, number> = {};
    let carsCount = 0;
    let totalSeats = 0;
    let trailerCount = 0;
    let canTowCount = 0;
    let kitchenHelpers = 0;
    let shoppers = 0;

    for (const resp of responses) {
      if (attendanceField) {
        const av = alsAntwort<AnwesenheitsAntwort>(getAnswer(resp, attendanceField.id));
        if (av?.days) {
          for (const d of av.days) {
            dayCount[d] = (dayCount[d] || 0) + 1;
          }
        }
      }

      const countChecked = (list: FormField[]) =>
        list.filter((f) => getAnswer(resp, f.id) === true).length;

      carsCount     += countChecked(carField);
      trailerCount  += countChecked(trailerField);
      canTowCount   += countChecked(canTowField);
      kitchenHelpers += countChecked(kitchenField);
      shoppers      += countChecked(shoppingField);

      for (const f of seatsField) {
        const val = getAnswer(resp, f.id);
        if (typeof val === "number") totalSeats += val;
      }

      if (helperField) {
        const picked = getAnswer(resp, helperField.id);
        if (Array.isArray(picked)) {
          for (const key of picked) {
            helperCounts.get(key)?.push(resp.respondent_name);
          }
        }
      }
    }

    const helperResults: HelperTaskResult[] = helperTasks
      .filter((t) => t.label?.trim())
      .map((t) => {
        const names = helperCounts.get(t.key) ?? [];
        return { ...t, count: names.length, names };
      });

    // Blöcke ohne erhobene Felder nicht als Nullen zeigen – sonst weiß niemand,
    // ob niemand mitfährt oder ob die Frage fehlt.
    const hasTransportFields =
      carField.length + trailerField.length + canTowField.length + seatsField.length > 0;
    const hasKitchenFields = kitchenField.length + shoppingField.length > 0;

    const catering = aggregateCatering(responses, attendanceField, dietField, allergyField);

    return {
      cateringDays: catering.days,
      allergyNotes: catering.allergies,
      dietOptions: dietField?.options ?? [],
      hasDiet: !!dietField,
      hasTransportFields, hasKitchenFields, ohneGroesse, zeltzahl, totalCapacity, dayCount, carsCount, totalSeats, trailerCount, canTowCount, kitchenHelpers, shoppers, tentItems, helperResults };
  }, [responses, fields, selectedClubTents, poolTentIds, allMemberTents, vereinszelte, eigeneZelte, freiePlaetze]);

  const exportCSV = () => {
    const dataFields = fields.filter((f) => f.type !== "section");
    const headers = ["Name", "E-Mail", ...dataFields.map((f) => f.label)];

    // Für Excel: Semikolon, CRLF, Anführungszeichen nach RFC 4180.
    const escape = (s: string) => {
      const needsQuotes = /[";\r\n]/.test(s);
      const cleaned = s.replace(/\r?\n/g, " ");
      return needsQuotes ? `"${cleaned.replace(/"/g, '""')}"` : cleaned;
    };

    const rows = responses.map((r) => [
      r.respondent_name,
      r.respondent_email || "",
      ...dataFields.map((f) => antwortAlsText(f, getAnswer(r, f.id), "export")),
    ]);

    const csv = [headers, ...rows]
      .map((row) => row.map((c) => escape(String(c ?? ""))).join(";"))
      .join("\r\n");

    const blob = new Blob(["\uFEFF" + csv], { type: "text/csv;charset=utf-8" });
    speichereAls(blob, `${sichererName(`anmeldungen-${event?.title || "export"}`)}.csv`);
  };

  const deleteResponse = useMutation({
    mutationFn: (responseId: string) => loescheAnmeldung(responseId),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: veranstaltungSchluessel.anmeldungen(form?.id) }),
  });

  const savedGroupLink = einst.group_link ?? einst.whatsapp_link ?? "";
  const links = (
      <Aufklapper titel="Links" inhalt={savedGroupLink ? "Für Gäste und zur Gruppe" : "Für Gäste; Gruppenlink fehlt noch"}>

        {form?.public_token && (
          <LinkWithQr
            label="Anmeldelink für Gäste"
            hint="Wird beim Anlegen des Formulars vergeben und lässt sich nicht ändern."
            value={`${window.location.origin}/anmeldung/${form.public_token}`}
            readOnly
          />
        )}

        <LinkWithQr
          icon={<MessageCircle size={13} />}
          label="Gruppenlink zur Absprache"
          hint="WhatsApp, Signal oder Matrix, ganz wie ihr wollt. Der Link steht in der Bestätigungsmail."
          placeholder="https://…"
          value={groupLink}
          onChange={setGroupLink}
        />
        {groupLink !== savedGroupLink && (
          <Button
            size="sm"
            variant="outline"
            onClick={() => schreibe({ group_link: groupLink.trim() })}
          >
            Gruppenlink speichern
          </Button>
        )}
      </Aufklapper>
  );

  if (laedt) return <p className="text-sm text-muted-foreground py-12 text-center">Lade Planung…</p>;

  const zeigeVerpflegung = moduleOn(module, "catering") && summary.cateringDays.length > 0;
  const zeigeFahrzeuge =
    moduleOn(module, "carpools") && (summary.hasTransportFields || summary.hasKitchenFields);

  const csvKnopf = (
    <button type="button" data-tour="knopf-csv" className="csvknopf" onClick={exportCSV}>
      <Download size={18} aria-hidden /> Tabelle laden
    </button>
  );

  const personen = lesePersonen(fields, responses);
  const angemeldeteMitglieder = new Set(personen.map((p) => p.userId).filter(Boolean));
  const aktive = members.filter((m) => m.is_active !== false);

  const angemeldeteZelte = new Set(
    responses.flatMap((r) => {
      const f = findFieldByRole(fields, "lodging.tent");
      const tv = f && alsAntwort<ZeltAntwort>(r.answers?.find((a) => a.field_id === f.id)?.value);
      return tv?.tents?.map((t) => t.member_tent_id) ?? [];
    }),
  );
  const zeltpool = (
    <Abschnitt titel="Zelte der Mitglieder">
      {allMemberTents.length === 0 ? <p>Noch hat niemand ein Zelt im Profil eingetragen.</p> : (
        <div className="zeltkacheln">
          {allMemberTents.map((mt) => {
            const angemeldet = angemeldeteZelte.has(mt.id);
            const an = poolTentIds.includes(mt.id);
            return (
              <Zeltkachel
                key={mt.id}
                zelt={mt}
                name={mt.profiles?.display_name || "Mitglied"}
                zusatz={angemeldet ? "angemeldet" : undefined}
                gewaehlt={angemeldet || an}
                fest={angemeldet}
                onTipp={() => {
                  const next = an ? poolTentIds.filter((id) => id !== mt.id) : [...poolTentIds, mt.id];
                  setPoolTentIds(next);
                  schreibe({ pool_tent_ids: next });
                }}
              />
            );
          })}
        </div>
      )}
    </Abschnitt>
  );

  const lageplanUndRechner = (
    <>
      {moduleOn(module, "camp_logistics") && <EvalAreaCalculator
        spacing={spacing}
        setSpacing={setSpacing}
        saveSettings={schreibe}
        zelte={summary.tentItems}
        standard={standard}
        bildadresse={adresseBeimVerein}
        ohneGroesse={summary.ohneGroesse}
        standorte={einst.tent_positions}
        wiese={einst.wiese}
        aenderbar
        zeltePflegbar={canModerate}
        freiePlaetze={freiePlaetze}
        eventTitle={event?.title}
        mapImagePath={einst.map_image_path}
        mapScale={einst.map_scale}
      >
        {zeltpool}
        <WeitereZelte
          titel="Zelte von Gästen" hinweis="Nur für diese Veranstaltung, etwa für eine befreundete Gruppe, die sich selbst anmeldet."
          zelte={eigeneZelte ?? []}
          onEintragen={(zelt) => schreibe({ own_tents: mitZelt(eigeneZelte ?? [], zelt) })}
          onHerausnehmen={(id) => schreibe({ own_tents: ohneZelt(eigeneZelte ?? [], id) })}
        />
      </EvalAreaCalculator>}
      {moduleOn(module, "camp_logistics") && eventId && form?.id && (
        <Aufklapper titel="Bild vom Platz" inhalt={einst.map_image_path ? "Liegt hinter dem Plan" : "Luftbild oder Skizze hinter den Plan legen"}>
          <Platzbildwahl
            ohneRahmen
            ablage={bildablage}
            mapImagePath={einst.map_image_path}
            mapScale={einst.map_scale}
            onChange={(patch) => schreibe(patch)}
          />
        </Aufklapper>
      )}
    </>
  );

  const antworten = (
    <EvalResponsesTable
      fields={fields}
      responses={responses}
      canDelete
      onDelete={(id) => deleteResponse.mutate(id)}
      members={members}
      formId={form?.id}
      canAssign
    />
  );

  const speichere = zugang.leads ? schreibe : undefined;
  const speichereKueche = zugang.cooks ? schreibe : undefined;
  const speicherePackliste = zugang.packs ? schreibe : undefined;
  const sicht = zugang.leads ? "alles" : zugang.cooks ? "kueche" : "zahlen";
  /** Namen aller, die ein Ja-Feld angekreuzt haben, dazu ihre Antwort auf das Textfeld dahinter. */
  const werHat = (ja?: FormField, text?: FormField) => responses
    .filter((r) => ja && getAnswer(r, ja.id) === true)
    .map((r) => ({ name: r.respondent_name, zusatz: text ? String(getAnswer(r, text.id) ?? "") || undefined : undefined }));
  const mitLager = moduleOn(module, "camp_logistics");
  const anmeldungOffen = !!form?.is_open;
  const offeneMitglieder = aktive.filter((m) => !angemeldeteMitglieder.has(m.id)).map((m) => m.display_name);
  const punkte = bauePunkte({
    einst, personen, offeneMitglieder, anmeldungOffen, speichere,
    helfer: moduleOn(module, "helpers") ? summary.helperResults : [],
    kuechenzeile: zeigeFahrzeuge && summary.hasKitchenFields ? `${summary.shoppers} kaufen ein, ${summary.kitchenHelpers} helfen in der Küche.` : undefined,
    mitFahrten: zeigeFahrzeuge && summary.hasTransportFields,
    essen: zeigeVerpflegung ? { days: summary.cateringDays, dietOptions: summary.dietOptions, allergies: summary.allergyNotes, hasDiet: summary.hasDiet && sicht !== "zahlen" } : undefined,
    stelltAus: werHat(findFieldByRole(fields, "display.brings"), findFieldByRole(fields, "display.description")),
    braucht: werHat(fields.find((f) => f.type === "checkbox" && /benötige.*ausrüstung/i.test(f.label)), fields.find((f) => /^was fehlt/i.test(f.label))),
    zelte: summary.tentItems.length - freiePlaetze, termin: event ?? undefined, mitglieder: aktive, ich: user?.id, speichereKueche, speicherePackliste,
    ausgaben: moduleOn(module, "expense_claims") ? ausgaben : undefined, siehtAuslagen, mithilfe, sicht,
    formular: !zugang.leads ? undefined : isValidElement<{ zusatz?: React.ReactNode }>(formular) ? cloneElement(formular, { zusatz: links }) : links,
    lager: mitLager && zugang.leads ? lageplanUndRechner : undefined,
  });

  const adresse = `/intern/veranstaltungen/${eventId}/auswertung`;
  const oeffne = (id: string) => { navigate(`${adresse}?reiter=${id}`); window.scrollTo(0, 0); };
  // Ohne Formular gibt es nur eines zu tun: es anlegen.
  const gewuenscht = suche.get("reiter") ?? (form || !zugang.leads ? start : "formular");
  const ueber = punkte.find((p) => p.unter?.some((u) => u.id === gewuenscht));
  const punkt = (ueber?.unter ?? punkte).find((p) => p.id === gewuenscht);
  const leute = gewuenscht === "teilnehmende";
  const eigener = einst.plan_punkte?.find((p) => p.id === punkt?.id && !istUeblich(p.id));
  const meine = punkt?.id.startsWith("kueche") ? speichereKueche : speichere;
  // Wer die Küche macht, bestimmt die Leitung; damit hängt zusammen, wer das Essensgeld und die Auslagen sieht.
  const waehltZustaendige = punkt?.id === "kueche" ? speichere : meine;

  if (!punkt && !leute) {
    return (
      <>
        <Seitenkopf krumen={[{ label: "Veranstaltungen", to: "/intern/veranstaltungen" }]} titel={event?.title ?? "Veranstaltung"} untertitel={event && zeitraum(event.start_date, event.end_date)} tour="auswertung" />
        <NeuHier tour="auswertung" text="Zum ersten Mal hier? Kurz gezeigt, wie ihr die Veranstaltung zusammen plant." />
        <Planung
          punkte={punkte} einst={einst} leute={personen.length} zelte={zugang.leads ? summary.zeltzahl : undefined} anmeldungOffen={anmeldungOffen}
          beginn={event?.start_date} ende={event?.end_date} mitglieder={aktive} ich={user?.id}
          leitung={einst.event_lead_id || event?.created_by || undefined} onLeitung={speichere && ((id) => speichere({ event_lead_id: id }))}
          mithilfe={mithilfe} speichere={speichere} oeffne={oeffne}
        />
      </>
    );
  }

  const id = punkt?.id ?? "teilnehmende";
  const erwartet = einst.plan_erwartet ?? {};
  return (
    <>
      <Seitenkopf
        krumen={[ueber ? { label: ueber.name, to: `${adresse}?reiter=${ueber.id}` } : { label: event?.title ?? "Planung", to: adresse }]}
        titel={punkt?.name ?? "Leute und Zelte"}
        tour={id === "formular" ? "anmeldeformular" : undefined}
      />
      {id === "formular" && <NeuHier tour="anmeldeformular" text="Zum ersten Mal ein Formular gebaut? Zwei Minuten, dann weißt du, worauf es ankommt." />}
      <div className="planung plan-seite">
        {punkt && form && (waehltZustaendige || einst.plan_wer?.[id]) && (
          <div className="plan-leitung"><span>Zuständig</span>
            <Zustaendig wer={einst.plan_wer?.[id]} mitglieder={aktive} ich={user?.id} wofuer={punkt.name} onWahl={waehltZustaendige && ((wer) => waehltZustaendige({ plan_wer: { ...einst.plan_wer, [id]: wer ?? "" } }))} />
          </div>
        )}
        {id === "kueche" && meine && einst.kitchen_lead && !einst.plan_wer?.kueche && <p className="dash-hinweis">Im Formular steht dafür bisher „{einst.kitchen_lead}“.</p>}
        {leute && (
          <>
            <Abschnitt titel="Grob geplant">
              <div className="plan-zaehler">
                <Zaehler was="Leute" wert={erwartet.leute} sperre={!speichere} onChange={(n) => speichere?.({ plan_erwartet: { ...erwartet, leute: n } })} />
                <Zaehler was="Zelte" wert={erwartet.zelte} sperre={!speichere} onChange={(n) => speichere?.({ plan_erwartet: { ...erwartet, zelte: n } })} />
              </div>
              <p className="dash-hinweis">Für den Veranstalter und zum Vergleich, solange sich noch nicht alle gemeldet haben.</p>
            </Abschnitt>
            <Dabei personen={personen} offeneMitglieder={zugang.leads ? offeneMitglieder : undefined} schluss={einst.closes_at} />
            {zugang.leads && responses.length > 0 && <Abschnitt titel="Wer kommt">{antworten}{csvKnopf}</Abschnitt>}
          </>
        )}
        {punkt?.zettel}
        {punkt?.unter && (
          <section className="dash-abschnitt">
            <Punktliste punkte={punkt.unter} wer={einst.plan_wer ?? {}} mitglieder={aktive} ich={user?.id} oeffne={oeffne} onWer={meine && ((p, wer) => meine({ plan_wer: { ...einst.plan_wer, [p]: wer ?? "" } }))} />
          </section>
        )}
        {punkt?.inhalt}
        {punkt && !ueber && form && <Aufgaben mithilfe={mithilfe} bereich={id} alle={einst.plan_aufgaben ?? []} mitglieder={aktive} ich={user?.id} onChange={meine && ((plan_aufgaben) => meine({ plan_aufgaben }))} />}
        {eigener && speichere && (loeschen
          ? <Rueckfrage frage={`„${eigener.name}“ aus der Planung nehmen?`} hinweis="Die Aufgaben darin sind dann auch weg." bestaetigen="Ja, entfernen"
              onAbbrechen={() => setLoeschen(false)}
              onBestaetigen={() => { setLoeschen(false); speichere({ plan_punkte: einst.plan_punkte?.filter((p) => p.id !== id), plan_aufgaben: einst.plan_aufgaben?.filter((x) => x.bereich !== id) }); navigate(adresse); }} />
          : <button type="button" className="punkt-weg" onClick={() => setLoeschen(true)}><Trash2 size={18} aria-hidden /> Punkt entfernen</button>)}
      </div>
    </>
  );
}
