import { useState, useMemo, useEffect, useRef } from "react";
import { useParams, useNavigate, useLocation, useSearchParams } from "react-router-dom";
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
import { useAuth } from "@/hooks/useAuth";
import { Button } from "@/components/ui/button";
import { Gruppentitel, Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ArrowLeft, Download, Tent, Plus, Trash2, MessageCircle, Link as LinkIcon, LayoutDashboard, Users, Soup, FileText } from "lucide-react";
import { EINBLENDEN_SEITE } from "@/lib/einblenden";
import { readFormSettings, useFormSettings } from "@/components/event-forms/formSettings";
import { findFieldByRole, findFieldsByRole } from "@/components/event-forms/fieldRoles";
import EvalHelperTasks, { type HelperTaskResult } from "@/components/evaluation/EvalHelperTasks";
import EvalCatering from "@/components/evaluation/EvalCatering";
import { aggregateCatering } from "@/components/evaluation/aggregateCatering";
import EvalCoverage, { type CoverageItem } from "@/components/evaluation/EvalCoverage";
import LinkWithQr from "@/components/evaluation/LinkWithQr";
import {
  CLUB_TENTS,
  TENT_TYPES,
  calcTentArea,
  calcClubTentArea,
  getClubTentDimensions,
  type FormField,
  type FormResponse,
  type FormAnswer,
  type HelperTask,
  type ZeltAntwort, type AnwesenheitsAntwort,
  alsAntwort
} from "@/components/event-forms/types";
import { autoLayout, type TentItem } from "@/components/evaluation/TentVisualizer";
import EventMapSettings from "@/components/evaluation/EventMapSettings";
import { useModule, moduleOn } from "@/hooks/useModule";
import EvalSummaryCards from "@/components/evaluation/EvalSummaryCards";
import EvalLogistics from "@/components/evaluation/EvalLogistics";
import EvalAreaCalculator from "@/components/evaluation/EvalAreaCalculator";
import EvalResponsesTable from "@/components/evaluation/EvalResponsesTable";
import { SEITE } from "@/lib/layout";
import { SeitenTitel } from "@/components/onboarding/NeuHier";
import { antwortAlsText } from "@/components/event-forms/antwortText";
import { Feld } from "@/components/ui/feld";
import AuswertungAbschnitt from "@/components/evaluation/AuswertungAbschnitt";
import { useOffeneAbschnitte } from "@/components/evaluation/abschnitte";
import { Kennzahlenreihe, OffenePunkte } from "@/components/evaluation/AnmeldungsUebersicht";
import { Reiterleiste, Reitertafel, type Reiter } from "@/components/ui/reiter";

interface ProgramItem {
  point: string;
  person: string;
}

/** Die Reiter der Anmeldungsseite in der Gliederung „reiter“. */
type Ansicht = "uebersicht" | "teilnehmende" | "versorgung" | "formular";

/**
 * Anmeldungen zu einer Veranstaltung auswerten.
 *
 * @param embedded   Als Teil von EventFormPage, die Kopf und Rahmen stellt.
 * @param gliederung „abschnitte“ stapelt alles auf einer Seite; „reiter“
 *                   verteilt es auf flache Reiter, die Adresse merkt sich
 *                   den Reiter in `?reiter=`.
 * @param formular   Inhalt des Reiters „Formular“ in der Gliederung „reiter“.
 */
export default function EventFormEvaluation({
  embedded = false,
  gliederung = "abschnitte",
  formular,
}: { embedded?: boolean; gliederung?: "abschnitte" | "reiter"; formular?: React.ReactNode } = {}) {
  const { eventId } = useParams<{ eventId: string }>();
  const { user, hasPermission } = useAuth();
  const canModerate = hasPermission("events.moderate");
  // Die Lager-Bloecke unten lassen sich als Modul abschalten.
  const { data: module } = useModule();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const location = useLocation();
  const [suche, setSuche] = useSearchParams();

  // Zurück dorthin, woher man kam (Auswertungsliste oder Formular-Baukasten);
  // ohne Angabe zur Auswertungsliste.
  const handleBack = () => {
    const referrer = (location.state as { from?: string } | null)?.from;
    if (referrer) {
      navigate(referrer);
    } else if (window.history.length > 1) {
      navigate(-1);
    } else {
      navigate("/intern/auswertungen");
    }
  };

  const [selectedClubTents, setSelectedClubTents] = useState<string[]>([]);
  const [spacing, setSpacing] = useState(0);
  const [kitchenLead, setKitchenLead] = useState("");
  const [programItems, setProgramItems] = useState<ProgramItem[]>([]);
  const [newProgPoint, setNewProgPoint] = useState("");
  const [newProgPerson, setNewProgPerson] = useState("");
  const [poolTentIds, setPoolTentIds] = useState<string[]>([]);
  const [vizHeight, setVizHeight] = useState(450);
  const [eventLeadId, setEventLeadId] = useState<string>("");
  const [groupLink, setGroupLink] = useState("");
  const [layoutVersion, setLayoutVersion] = useState(0);

  const { data: event } = useVeranstaltung(eventId);
  const { data: form, isLoading: formularLaedt } = useFormular(eventId);

  // Lokalen Zustand einmal je Formular aus den Einstellungen übernehmen, auch aus dem Cache.
  const formSettingsKey = form?.id;
  const settingsApplied = useRef<string | null>(null);
  useEffect(() => {
    if (!form?.settings || settingsApplied.current === form.id) return;
    settingsApplied.current = form.id;
    const s = readFormSettings(form);
    setSpacing(s.spacing_m ?? 0);
    setSelectedClubTents(s.club_tents ?? []);
    setKitchenLead(s.kitchen_lead ?? "");
    setProgramItems(s.program_items ?? []);
    setPoolTentIds(s.pool_tent_ids ?? []);
    setEventLeadId(s.event_lead_id ?? "");
    // whatsapp_link weiterlesen, damit bestehende Links bleiben; geschrieben
    // wird nur group_link.
    setGroupLink(s.group_link ?? s.whatsapp_link ?? "");
  }, [formSettingsKey, form]);

  const { data: fields = [] } = useFormularFelder(form?.id);

  const { data: responses = [], isLoading: anmeldungenLaden } = useQuery({
    queryKey: veranstaltungSchluessel.anmeldungen(form?.id),
    queryFn: () => ladeAnmeldungen(form!.id),
    enabled: !!form?.id,
  });

  const { data: allMemberTents = [] } = useQuery({
    queryKey: mitgliedSchluessel.alleZelte(),
    queryFn: ladeAlleZelte,
  });

  const { data: members = [] } = useMitgliederverzeichnis();
  const laedt = formularLaedt || anmeldungenLaden;
  const [offeneAbschnitte, setAbschnittOffen] = useOffeneAbschnitte(user?.id);

  // Nur die Änderung senden, nicht den ganzen settings-Blob aus dem Browser-Cache.
  const saveSettings = useFormSettings(form?.id, eventId);

  const doSaveSettings = (patch: Record<string, unknown>) => saveSettings.mutate(patch);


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


    const tents: { type: string; diameter?: number; length?: number; width?: number; capacity: number; respondent: string; member_tent_id?: string }[] = [];
    const dayCount: Record<string, number> = {};
    let totalCapacity = 0;
    let carsCount = 0;
    let totalSeats = 0;
    let trailerCount = 0;
    let canTowCount = 0;
    let kitchenHelpers = 0;
    let shoppers = 0;

    for (const resp of responses) {
      if (tentField) {
        const tv = alsAntwort<ZeltAntwort>(getAnswer(resp, tentField.id));
        if (tv?.tents && Array.isArray(tv.tents)) {
          for (const t of tv.tents) {
            if (t.tent_type) {
              tents.push({
                type: t.tent_type,
                diameter: t.diameter ? Number(t.diameter) : undefined,
                length: t.length ? Number(t.length) : undefined,
                width: t.width ? Number(t.width) : undefined,
                capacity: t.capacity || 1,
                respondent: resp.respondent_name,
                member_tent_id: t.member_tent_id,
              });
              totalCapacity += t.capacity || 1;
            }
          }
        } else if (tv?.has_tent && tv.tent_type) {
          tents.push({
            type: tv.tent_type,
            diameter: tv.diameter ? Number(tv.diameter) : undefined,
            length: tv.length ? Number(tv.length) : undefined,
            width: tv.width ? Number(tv.width) : undefined,
            capacity: tv.capacity || 1,
            respondent: resp.respondent_name,
          });
          totalCapacity += tv.capacity || 1;
        }
      }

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

    let memberTentArea = 0;
    const tentItems: TentItem[] = [];
    const registeredMemberTentIds = new Set<string>();
    for (const t of tents) {
      if (t.member_tent_id) registeredMemberTentIds.add(t.member_tent_id);
    }

    for (const t of tents) {
      const area = calcTentArea(t.type, t.diameter, t.length, t.width, spacing);
      memberTentArea += area;
      const typeInfo = TENT_TYPES.find((tt) => tt.value === t.type);
      if (typeInfo) {
        let w = 0, h = 0, innerW = 0, innerH = 0;
        if (typeInfo.shape === "circle" && t.diameter) {
          innerW = t.diameter; innerH = t.diameter;
          const d = t.diameter + 2 * typeInfo.guyRope + 2 * spacing;
          w = d; h = d;
        } else if (t.length && t.width) {
          innerW = t.width; innerH = t.length;
          w = t.width + 2 * typeInfo.guyRope + 2 * spacing;
          h = t.length + 2 * typeInfo.guyRope + 2 * spacing;
        }
        tentItems.push({
          id: `resp-${t.respondent}-${tentItems.length}`,
          label: t.respondent, typeName: typeInfo.label,
          area, w, h, innerW, innerH,
          guyRope: typeInfo.guyRope, shape: typeInfo.shape,
          category: "member", x: 0, y: 0,
        });
      }
    }

    let poolTentArea = 0;
    for (const ptId of poolTentIds) {
      if (registeredMemberTentIds.has(ptId)) continue;
      const pt = allMemberTents.find((t) => t.id === ptId);
      if (!pt) continue;
      const ownerName = pt.profiles?.display_name || "Mitglied";
      let area = 0, w = 0, h = 0, innerW = 0, innerH = 0;
      if (pt.shape === "circle" && pt.diameter) {
        innerW = Number(pt.diameter); innerH = Number(pt.diameter);
        const d = Number(pt.diameter) + 2 * Number(pt.guy_rope) + 2 * spacing;
        w = d; h = d;
        area = Math.PI * (d / 2) ** 2;
      } else if (pt.length && pt.width) {
        innerW = Number(pt.width); innerH = Number(pt.length);
        w = Number(pt.width) + 2 * Number(pt.guy_rope) + 2 * spacing;
        h = Number(pt.length) + 2 * Number(pt.guy_rope) + 2 * spacing;
        area = w * h;
      }
      poolTentArea += area;
      tentItems.push({
        id: `pool-${ptId}`,
        label: `${pt.name} (${ownerName})`, typeName: pt.tent_type,
        area, w, h, innerW, innerH,
        guyRope: Number(pt.guy_rope), shape: pt.shape,
        category: "member", x: 0, y: 0,
      });
    }

    let clubTentArea = 0;
    for (const ctId of selectedClubTents) {
      const area = calcClubTentArea(ctId, spacing);
      clubTentArea += area;
      const ct = CLUB_TENTS.find((c) => c.id === ctId);
      if (ct) {
        const dims = getClubTentDimensions(ctId, spacing);
        let innerW = 0, innerH = 0;
        if (ct.shape === "circle" && "diameter" in ct) {
          innerW = ct.diameter; innerH = ct.diameter;
        } else if ("width" in ct && "length" in ct) {
          innerW = ct.width; innerH = ct.length;
        }
        const catMap: Record<string, string> = {
          kuechenzelt: "kitchen", versorgung_klein: "supply",
          versorgung_gross: "supply", scheune: "group_tent",
        };
        tentItems.push({
          id: `club-${ctId}`, label: ct.label, typeName: "",
          area, w: dims.w, h: dims.h, innerW, innerH,
          guyRope: ct.guyRope, shape: ct.shape,
          category: catMap[ct.id] || "club", x: 0, y: 0,
        });
      }
    }

    autoLayout(tentItems);

    // Benötigte Grundfläche ist das umschließende Rechteck aller platzierten Zelte
    // samt Abspannung; die Summe der Einzelflächen verfälschten Kreiszelte und Lücken.
    let boundingArea = 0;
    if (tentItems.length > 0) {
      const minX = Math.min(...tentItems.map((t) => t.x));
      const minY = Math.min(...tentItems.map((t) => t.y));
      const maxX = Math.max(...tentItems.map((t) => t.x + t.w));
      const maxY = Math.max(...tentItems.map((t) => t.y + t.h));
      boundingArea = (maxX - minX) * (maxY - minY);
    }

    const totalArea = boundingArea;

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

    // Bedarfsabgleich: Die Planungsfrage ist "reicht X fuer Y", nicht "wie viele X".
    const peakDay = Math.max(0, ...Object.values(dayCount));
    // Ohne Anwesenheitstage ist der Bedarf die Zahl der Anmeldungen.
    const peopleAtPeak = attendanceField ? peakDay : responses.length;
    // Fahrer zaehlen sich selbst mit ("inkl. sich selbst"), sind also schon
    // versorgt - fuer andere bleiben die uebrigen Plaetze.
    const freeSeats = Math.max(0, totalSeats - carsCount);
    const needRide = Math.max(0, responses.length - carsCount);

    const coverage: CoverageItem[] = [];
    if (tentField && attendanceField && totalCapacity > 0) {
      coverage.push({
        key: "beds",
        label: "Schlafplätze",
        have: totalCapacity,
        need: peopleAtPeak,
        unit: "Plätze in den angemeldeten Zelten",
        hint: `Bedarf am stärksten Tag (${peopleAtPeak} Personen)`,
      });
    }
    // Ohne Anmeldungen stünde hier "0 von 0 – reicht", und das stimmt nicht.
    if (carField.length > 0 && seatsField.length > 0 && responses.length > 0) {
      coverage.push({
        key: "seats",
        label: "Mitfahrgelegenheiten",
        have: freeSeats,
        need: needRide,
        unit: "freie Plätze in angebotenen Fahrzeugen",
        hint:
          `${carsCount === 1 ? "eine Person reist" : `${carsCount} Personen reisen`} selbst an, ` +
          `${needRide === 1 ? "eine braucht" : `${needRide} brauchen`} eine Mitfahrgelegenheit`,
      });
    }

    return {
      coverage,
      cateringDays: catering.days,
      allergyNotes: catering.allergies,
      dietOptions: dietField?.options ?? [],
      hasDiet: !!dietField,
      hasTransportFields, hasKitchenFields, tents, totalCapacity, dayCount, carsCount, totalSeats, trailerCount, canTowCount, kitchenHelpers, shoppers, memberTentArea: memberTentArea + poolTentArea, clubTentArea, totalArea, tentItems, helperResults };
  }, [responses, fields, selectedClubTents, spacing, poolTentIds, allMemberTents]);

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
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    // Schrägstriche und Doppelpunkte im Titel ergäben einen Dateinamen, den
    // Windows zurückweist.
    const dateiname = (event?.title || "export").replace(/[^\p{L}\p{N}]+/gu, "-").replace(/^-|-$/g, "");
    a.download = `anmeldungen-${dateiname || "export"}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const deleteResponse = useMutation({
    mutationFn: (responseId: string) => loescheAnmeldung(responseId),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: veranstaltungSchluessel.anmeldungen(form?.id) }),
  });

  const addProgramItem = () => {
    if (!newProgPoint.trim()) return;
    const updated = [...programItems, { point: newProgPoint.trim(), person: newProgPerson.trim() }];
    setProgramItems(updated);
    doSaveSettings({ program_items: updated });
    setNewProgPoint("");
    setNewProgPerson("");
  };

  const removeProgramItem = (index: number) => {
    const updated = programItems.filter((_, i) => i !== index);
    setProgramItems(updated);
    doSaveSettings({ program_items: updated });
  };

  const resetLayout = () => {
    doSaveSettings({ tent_positions: null });
    setLayoutVersion((v) => v + 1);
  };

  const savedGroupLink =
    readFormSettings(form).group_link ?? readFormSettings(form).whatsapp_link ?? "";
  const eventLeadName = eventLeadId
    ? members.find((m) => m.id === eventLeadId)?.display_name
    : null;
  const creatorName = event?.created_by
    ? members.find((m) => m.id === event.created_by)?.display_name
    : null;

  const verantwortlicheUndLinks = (
    <div className="grid lg:grid-cols-2 gap-4 mb-6">
      <div className="border rounded-lg p-4 space-y-3">
        <h3 className="font-semibold text-sm">Verantwortliche</h3>
        <div>
          <Label htmlFor="event-verantwortlich" className="text-xs text-muted-foreground">Event-Verantwortlicher</Label>
          {canModerate ? (
            <Select
              value={eventLeadId || event?.created_by || ""}
              onValueChange={(v) => {
                setEventLeadId(v);
                doSaveSettings({ event_lead_id: v });
              }}
            >
              <SelectTrigger id="event-verantwortlich" className="h-8 text-sm">
                <SelectValue placeholder="Ersteller" />
              </SelectTrigger>
              <SelectContent>
                {members.map((m) => (
                  <SelectItem key={m.id} value={m.id}>{m.display_name}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          ) : (
            <p className="text-sm">{eventLeadName || creatorName || "–"}</p>
          )}
        </div>
        <div>
          <Feld label="Küche" labelClassName="text-xs text-muted-foreground">
            <Input
              value={kitchenLead}
              onChange={(e) => setKitchenLead(e.target.value)}
              onBlur={() => doSaveSettings({ kitchen_lead: kitchenLead })}
              placeholder="Name eingeben…"
              className="h-8 text-sm"
            />
          </Feld>
        </div>
        <div>
          <Gruppentitel className="text-xs text-muted-foreground">Programme</Gruppentitel>
          {programItems.map((item, i) => (
            <div key={i} className="flex items-center gap-2 mt-1">
              <span className="text-xs flex-1">{item.point}: <strong>{item.person || "–"}</strong></span>
              <Button
                variant="ghost"
                size="icon"
                className="h-6 w-6 shrink-0"
                aria-label={`Programmpunkt „${item.point}“ entfernen`}
                onClick={() => removeProgramItem(i)}
              >
                <Trash2 size={12} className="text-destructive" />
              </Button>
            </div>
          ))}
          {/* Die Platzhalter verschwinden beim Tippen; der Name bleibt. */}
          <div className="flex gap-1 mt-1.5">
            <Input
              aria-label="Programmpunkt"
              value={newProgPoint}
              onChange={(e) => setNewProgPoint(e.target.value)}
              placeholder="Punkt"
              className="flex-1 h-7 text-xs"
            />
            <Input
              aria-label="Zuständige Person"
              value={newProgPerson}
              onChange={(e) => setNewProgPerson(e.target.value)}
              placeholder="Person"
              className="flex-1 h-7 text-xs"
            />
            <Button
              size="sm"
              variant="outline"
              onClick={addProgramItem}
              disabled={!newProgPoint.trim()}
              aria-label="Programmpunkt hinzufügen"
              className="h-7 px-2"
            >
              <Plus size={12} />
            </Button>
          </div>
        </div>
      </div>

      <div className="border rounded-lg p-4 space-y-4">
        <h3 className="font-semibold text-sm flex items-center gap-1.5">
          <LinkIcon size={14} aria-hidden /> Links
        </h3>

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
            onClick={() => doSaveSettings({ group_link: groupLink.trim() })}
          >
            Gruppenlink speichern
          </Button>
        )}
      </div>
    </div>
  );

  if (laedt) {
    return (
      <Rahmen embedded={embedded} onBack={handleBack} untertitel={event?.title}>
        <p className="text-sm text-muted-foreground py-12 text-center">Lade Anmeldungen…</p>
      </Rahmen>
    );
  }

  // Bis zur ersten Anmeldung stünden darunter nur Nullen und leere Rechner.
  if (responses.length === 0 && gliederung === "abschnitte") {
    return (
      <Rahmen embedded={embedded} onBack={handleBack} untertitel={event?.title}>
        {verantwortlicheUndLinks}
        <p className="rounded-lg border border-dashed p-4 text-sm text-muted-foreground">
          Noch keine Anmeldungen. Sobald die ersten eingehen, erscheinen hier die Kennzahlen,
          Bedarf und Verpflegung, Helfer und Fahrzeuge, die Zeltplanung und die Liste aller Anmeldungen.
        </p>
      </Rahmen>
    );
  }

  const zeigeVerpflegung = moduleOn(module, "catering") && summary.cateringDays.length > 0;
  const zeigeHelfer = moduleOn(module, "helpers") && summary.helperResults.length > 0;
  const zeigeFahrzeuge =
    moduleOn(module, "carpools") && (summary.hasTransportFields || summary.hasKitchenFields);
  const abschnitt = (id: string) => ({
    id,
    offen: offeneAbschnitte.has(id),
    onOffenChange: (auf: boolean) => setAbschnittOffen(id, auf),
  });

  const csvKnopf = (
    <Button data-tour="knopf-csv" variant="outline" size="sm" onClick={exportCSV}>
      <Download size={14} className="mr-1" aria-hidden /> Als Tabelle herunterladen (CSV)
    </Button>
  );

  const verpflegung = zeigeVerpflegung && (
    <EvalCatering
      days={summary.cateringDays}
      dietOptions={summary.dietOptions}
      allergies={summary.allergyNotes}
      hasDiet={summary.hasDiet}
    />
  );

  const helferUndFahrzeuge = (
    <>
      {zeigeHelfer && <EvalHelperTasks tasks={summary.helperResults} />}
      {zeigeFahrzeuge && (
        <EvalLogistics
          carsCount={summary.carsCount}
          canTowCount={summary.canTowCount}
          trailerCount={summary.trailerCount}
          shoppers={summary.shoppers}
          kitchenHelpers={summary.kitchenHelpers}
          hasTransport={summary.hasTransportFields}
          hasKitchen={summary.hasKitchenFields}
        />
      )}
    </>
  );

  const zeltpool = (
    <div className="border rounded-lg p-4 mb-6 space-y-3">
      <h3 className="font-semibold flex items-center gap-2"><Tent size={16} aria-hidden /> Zelte aus dem Pool</h3>
      <p className="text-xs text-muted-foreground">Zelte von Mitgliedern manuell für diese Veranstaltung hinzufügen. Bereits über Anmeldung ausgewählte Zelte sind markiert.</p>
      <div className="grid sm:grid-cols-2 md:grid-cols-3 gap-2 max-h-48 overflow-y-auto">
        {allMemberTents.map((mt) => {
          const ownerName = mt.profiles?.display_name || "Mitglied";
          const typeLabel = TENT_TYPES.find((t) => t.value === mt.tent_type)?.label || mt.tent_type;
          const dimStr = mt.shape === "circle" && mt.diameter
            ? `Ø${mt.diameter}m`
            : mt.length && mt.width ? `${mt.length}×${mt.width}m` : "";
          const selectedByRespondent = responses.some((r) => {
            const tentField = findFieldByRole(fields, "lodging.tent");
            if (!tentField) return false;
            const tv = alsAntwort<ZeltAntwort>(r.answers?.find((a) => a.field_id === tentField.id)?.value);
            if (!tv?.tents) return false;
            return tv.tents.some((t) => t.member_tent_id === mt.id);
          });
          return (
            <div key={mt.id} className="flex items-center gap-2">
              <Checkbox
                id={`pool-zelt-${mt.id}`}
                checked={poolTentIds.includes(mt.id)}
                disabled={selectedByRespondent}
                onCheckedChange={(checked) => {
                  const next = checked
                    ? [...poolTentIds, mt.id]
                    : poolTentIds.filter((id: string) => id !== mt.id);
                  setPoolTentIds(next);
                  doSaveSettings({ pool_tent_ids: next });
                }}
              />
              <Label
                htmlFor={`pool-zelt-${mt.id}`}
                className={`font-normal cursor-pointer text-sm py-1 ${selectedByRespondent ? "line-through text-muted-foreground" : ""}`}
              >
                {ownerName}: {typeLabel} {dimStr}
                {selectedByRespondent && <span className="text-xs ml-1">(angemeldet)</span>}
              </Label>
            </div>
          );
        })}
        {allMemberTents.length === 0 && (
          <p className="text-xs text-muted-foreground col-span-full">Keine Mitgliederzelte im Pool vorhanden.</p>
        )}
      </div>
    </div>
  );

  const lageplanUndRechner = (
    <>
      {/* Der Lageplan hinter dem Zeltplan; der Rechner darunter rechnet mit seinem Massstab. */}
      {moduleOn(module, "camp_logistics") && canModerate && eventId && form?.id && (
        <EventMapSettings
          eventId={eventId}
          formId={form.id}
          mapImagePath={readFormSettings(form).map_image_path}
          mapScale={readFormSettings(form).map_scale}
          onChange={(patch) => doSaveSettings(patch)}
        />
      )}

      {moduleOn(module, "camp_logistics") && <EvalAreaCalculator
        spacing={spacing}
        setSpacing={setSpacing}
        selectedClubTents={selectedClubTents}
        setSelectedClubTents={setSelectedClubTents}
        saveSettings={doSaveSettings}
        memberTentArea={summary.memberTentArea}
        clubTentArea={summary.clubTentArea}
        totalArea={summary.totalArea}
        tentItems={summary.tentItems}
        vizHeight={vizHeight}
        setVizHeight={setVizHeight}
        resetLayout={resetLayout}
        layoutVersion={layoutVersion}
        savedPositions={readFormSettings(form).tent_positions}
        onPositionsChange={(positions) => doSaveSettings({ tent_positions: positions })}
        eventTitle={event?.title}
        mapImagePath={readFormSettings(form).map_image_path}
        mapScale={readFormSettings(form).map_scale}
      />}
    </>
  );

  const antworten = (
    <EvalResponsesTable
      fields={fields}
      responses={responses}
      canDelete={canModerate || event?.created_by === user?.id}
      onDelete={(id) => deleteResponse.mutate(id)}
      members={members}
      formId={form?.id}
      canAssign={canModerate || event?.created_by === user?.id}
    />
  );

  if (gliederung === "reiter") {
    // Der Reiter für Versorgung und Lager erscheint nur, wenn der Verein
    // eines der Module dafür nutzt; sonst stünde er leer da.
    const mitVersorgung = ["catering", "helpers", "carpools", "camp_logistics"].some((m) => moduleOn(module, m));
    const reiter: Reiter<Ansicht>[] = [
      { id: "uebersicht", label: "Übersicht", icon: LayoutDashboard },
      { id: "teilnehmende", label: "Teilnehmende", icon: Users, zahl: responses.length },
      ...(mitVersorgung ? [{ id: "versorgung" as const, label: "Versorgung & Lager", icon: Soup }] : []),
      { id: "formular", label: "Formular", icon: FileText },
    ];
    const gewuenscht = suche.get("reiter") as Ansicht | null;
    const aktiv = reiter.some((r) => r.id === gewuenscht) ? gewuenscht! : "uebersicht";
    const wechsle = (id: Ansicht) => {
      const naechste = new URLSearchParams(suche);
      if (id === "uebersicht") naechste.delete("reiter");
      else naechste.set("reiter", id);
      setSuche(naechste, { replace: true, state: location.state });
    };
    const leer = responses.length === 0;
    const nochNichts = (
      <p className="rounded-lg border border-dashed p-4 text-sm text-muted-foreground">
        Noch keine Anmeldungen. Sobald die ersten eingehen, erscheinen sie hier.
      </p>
    );

    return (
      <Rahmen embedded={embedded} onBack={handleBack} untertitel={event?.title}>
        <Reiterleiste reiter={reiter} aktiv={aktiv} onWechsel={wechsle} praefix="anmeldung" beschriftung="Bereiche der Anmeldung" />

        <Reitertafel id="uebersicht" praefix="anmeldung" aktiv={aktiv === "uebersicht"}>
          <div className="space-y-6">
            {leer ? nochNichts : (
              <>
                <Kennzahlenreihe
                  anmeldungen={responses.length}
                  zelte={summary.tents.length}
                  schlafplaetze={summary.totalCapacity}
                  fahrzeuge={summary.carsCount}
                  abgleich={summary.coverage}
                />
                <OffenePunkte
                  abgleich={summary.coverage}
                  aufgaben={moduleOn(module, "helpers") ? summary.helperResults : []}
                  allergien={moduleOn(module, "catering") ? summary.allergyNotes : []}
                  zurVersorgung={mitVersorgung ? () => wechsle("versorgung") : undefined}
                />
              </>
            )}
            {verantwortlicheUndLinks}
          </div>
        </Reitertafel>

        <Reitertafel id="teilnehmende" praefix="anmeldung" aktiv={aktiv === "teilnehmende"}>
          {leer ? nochNichts : (
            <>
              <div className="mb-3 flex justify-end">{csvKnopf}</div>
              {antworten}
            </>
          )}
        </Reitertafel>

        {mitVersorgung && (
          <Reitertafel id="versorgung" praefix="anmeldung" aktiv={aktiv === "versorgung"}>
            {verpflegung}
            {helferUndFahrzeuge}
            {/* Den Pool ändern nur Moderierende; alle anderen sehen das Ergebnis im Zeltplan. */}
            {canModerate && zeltpool}
            {lageplanUndRechner}
          </Reitertafel>
        )}

        <Reitertafel id="formular" praefix="anmeldung" aktiv={aktiv === "formular"}>
          {formular}
        </Reitertafel>
      </Rahmen>
    );
  }

  return (
    <Rahmen embedded={embedded} onBack={handleBack} untertitel={event?.title}>
      <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
        <h2 className="font-semibold text-lg">Überblick</h2>
        {csvKnopf}
      </div>

      <EvalSummaryCards
        responsesCount={responses.length}
        tentsCount={summary.tents.length}
        totalCapacity={summary.totalCapacity}
        carsCount={summary.carsCount}
        totalSeats={summary.totalSeats}
      />

      <AuswertungAbschnitt titel="Verantwortliche und Links" {...abschnitt("verantwortliche")}>
        {verantwortlicheUndLinks}
      </AuswertungAbschnitt>

      {(summary.coverage.length > 0 || zeigeVerpflegung) && (
        <AuswertungAbschnitt titel="Bedarf und Verpflegung" {...abschnitt("bedarf")}>
          <EvalCoverage items={summary.coverage} />
          {verpflegung}
        </AuswertungAbschnitt>
      )}

      {(zeigeHelfer || zeigeFahrzeuge) && (
        <AuswertungAbschnitt titel="Helfer und Fahrzeuge" {...abschnitt("helfer")}>
          {helferUndFahrzeuge}
        </AuswertungAbschnitt>
      )}

      <AuswertungAbschnitt titel="Zeltplatz" {...abschnitt("zeltplatz")}>
        {zeltpool}
        {lageplanUndRechner}
      </AuswertungAbschnitt>

      <AuswertungAbschnitt titel="Alle Anmeldungen" zusatz={`(${responses.length})`} {...abschnitt("anmeldungen")}>
        {antworten}
      </AuswertungAbschnitt>
    </Rahmen>
  );
}

/**
 * Rahmen der Seite. Eingebettet als Reiter in EventFormPage kommen Rahmen und
 * Kopfzeile von dort.
 *
 * Eine eigene Komponente außerhalb der Seite: Innerhalb definiert wäre sie bei
 * jedem Zeichnen eine neue, und React würde alles darin neu aufbauen – ein
 * Eingabefeld verlöre nach jedem Buchstaben den Fokus.
 */
function Rahmen({
  embedded, onBack, untertitel, children,
}: { embedded: boolean; onBack: () => void; untertitel?: string; children: React.ReactNode }) {
  if (embedded) return <>{children}</>;
  return (
    <div className={SEITE}>
      <div className={EINBLENDEN_SEITE}>
        <div className="flex items-center gap-3 mb-6">
          <Button variant="ghost" size="icon" onClick={onBack} aria-label="Zurück"><ArrowLeft size={20} /></Button>
          <div className="flex-1 min-w-0">
            <SeitenTitel tour="auswertung">Anmeldungen</SeitenTitel>
            {untertitel && <p className="text-sm text-muted-foreground truncate">{untertitel}</p>}
          </div>
        </div>
        {children}
      </div>
    </div>
  );
}
