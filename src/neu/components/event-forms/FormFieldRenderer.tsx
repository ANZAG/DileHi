import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Gruppentitel, Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import {
  FormField, TENT_TYPES, alsAntwort, alsText,
  type AnwesenheitsAntwort, type Antworten, type Antwortwert, type HelperTask, type ZeltAntwort, type ZeltEintrag,
} from "@/lib/formularfelder";
import { evaluateVisibility } from "@/components/event-forms/conditions";

import { format, eachDayOfInterval, parseISO } from "date-fns";
import { Check, Plus, Trash2 } from "lucide-react";
import { Switch } from "@/components/ui/switch";
import { Zeltkachel } from "@/neu/components/anmeldung/Grundriss";
import { useId } from "react";
import { Feld } from "@/components/ui/feld";
import { nachMuster } from "@/lib/datumsmuster";
import { Auswahl } from "@/components/ui/auswahl";

/**
 * Eine Zeile zum Ankreuzen, für alle Feldarten dieselbe. Das <label>
 * umschliesst das Häkchen (ein Button ist beschriftbar), damit auch ein Klick
 * auf den Text trifft – auf dem Handy ist das kleine Kästchen kaum zu treffen.
 */
function AuswahlZeile({
  checked,
  onCheckedChange,
  children,
  className = "",
  pflicht = false,
}: {
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
  children: React.ReactNode;
  className?: string;
  pflicht?: boolean;
}) {
  return (
    <label
      className={`flex items-start gap-2.5 py-1 cursor-pointer rounded-md
        hover:bg-muted/40 transition-colors ${className}`}
    >
      <Checkbox
        className="mt-0.5 shrink-0"
        checked={checked}
        onCheckedChange={(c) => onCheckedChange(c === true)}
        aria-required={pflicht || undefined}
      />
      <span className="min-w-0 text-sm">{children}</span>
    </label>
  );
}

interface MemberTent {
  id: string;
  name: string;
  tent_type: string;
  shape: string;
  diameter: number | null;
  length: number | null;
  width: number | null;
  guy_rope: number;
}

interface Props {
  field: FormField;
  value: Antwortwert;
  onChange: (value: Antwortwert) => void;
  eventStartDate?: string;
  eventEndDate?: string | null;
  memberTents?: MemberTent[];
  /**
   * Ebene der Zwischenüberschriften. Auf einer eigenen Seite folgen sie der
   * Seitenüberschrift (2); in einer Karte mit eigener h2 stehen sie darunter (3).
   */
  abschnittEbene?: 2 | 3;
  /**
   * Was der Browser hier selbst eintragen darf und welche Tastatur er zeigt –
   * für Felder, die nach Name, Anschrift oder Erreichbarkeit fragen.
   */
  zweck?: Feldzweck;
  /** In der Anmeldung in Schritten ist Platz für größere Bedienelemente statt Auswahllisten und Kästchen. */
  inSchritten?: boolean;
}

/** `autocomplete`-Wert und, wo es eine passende gibt, die Art des Eingabefelds. */
export interface Feldzweck {
  autoComplete: string;
  type?: "email" | "tel";
  /** Bildschirmtastatur, wenn sie nicht aus `type` folgt. */
  inputMode?: "numeric";
}

/** Feldarten mit genau einem Eingabeelement – nur die kann ein `<label>` benennen. */
const EIN_ELEMENT = new Set(["text", "date", "textarea", "number", "select"]);

export default function FormFieldRenderer({
  field, value, onChange, eventStartDate, eventEndDate, memberTents, abschnittEbene = 3, zweck, inSchritten = false,
}: Props) {
  const id = useId();
  if (field.type === "section") {
    const Ueberschrift = abschnittEbene === 2 ? "h2" : "h3";
    return (
      <div className="pt-6 pb-1 first:pt-0">
        <Ueberschrift className="font-serif text-lg font-semibold border-b pb-1">{field.label}</Ueberschrift>
        {field.description && (
          <p className="text-sm text-muted-foreground mt-1">{field.description}</p>
        )}
      </div>
    );
  }

  const einElement = EIN_ELEMENT.has(field.type) || !BEKANNT.has(field.type);
  const beschreibungId = field.description ? `${id}-hinweis` : undefined;
  // `aria-required` statt `required`: In einem <form> hielte der Browser das
  // Abschicken sonst mit seiner eigenen Meldung an, bevor die Seite prüft.
  const feldAttribute = {
    id,
    "aria-required": field.required || undefined,
    "aria-describedby": beschreibungId,
  };

  const renderField = () => {
    switch (field.type) {
      case "text":
        return (
          <Input
            {...feldAttribute}
            type={zweck?.type}
            inputMode={zweck?.inputMode}
            autoComplete={zweck?.autoComplete}
            value={alsText(value)}
            onChange={(e) => onChange(e.target.value)}
            placeholder={field.settings?.placeholder || ""}
          />
        );

      case "date":
        return (
          // Schmaler als die volle Zeile: Ein Datumsfeld, das sich ueber die
          // ganze Breite zieht, sieht aus, als erwarte es mehr als ein Datum.
          <Input
            {...feldAttribute}
            type="date"
            autoComplete={zweck?.autoComplete}
            className="max-w-[200px] appearance-none [&::-webkit-date-and-time-value]:text-left"
            value={alsText(value)}
            onChange={(e) => onChange(e.target.value)}
          />
        );

      case "textarea":
        return (
          <Textarea
            {...feldAttribute}
            value={alsText(value)}
            onChange={(e) => onChange(e.target.value)}
            placeholder={field.settings?.placeholder || ""}
            rows={3}
          />
        );

      case "number":
        return (
          <Input
            {...feldAttribute}
            type="number"
            value={typeof value === "number" || typeof value === "string" ? value : ""}
            onChange={(e) => onChange(e.target.value ? Number(e.target.value) : null)}
            placeholder={field.settings?.placeholder || ""}
            step={field.settings?.step || "any"}
          />
        );

      case "select":
        if (inSchritten && (field.options?.length ?? 0) <= 5) {
          return (
            <div className="knopfwahl" role="radiogroup" aria-label={field.label}>
              {(field.options || []).map((opt) => (
                <button key={opt} type="button" role="radio" aria-checked={value === opt} onClick={() => onChange(opt)}>{opt}</button>
              ))}
            </div>
          );
        }
        return (
          <Select value={alsText(value)} onValueChange={onChange}>
            <SelectTrigger {...feldAttribute}>
              <SelectValue placeholder="Bitte wählen …" />
            </SelectTrigger>
            <SelectContent>
              {(field.options || []).map((opt) => (
                <SelectItem key={opt} value={opt}>
                  {opt}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        );

      case "multi_select":
        return (
          <div className="space-y-2">
            {(field.options || []).map((opt) => {
              const selected = Array.isArray(value) ? value : [];
              return (
                <AuswahlZeile
                  key={opt}
                  checked={selected.includes(opt)}
                  onCheckedChange={(checked) => {
                    if (checked) onChange([...selected, opt]);
                    else onChange(selected.filter((v: string) => v !== opt));
                  }}
                >
                  {opt}
                </AuswahlZeile>
              );
            })}
          </div>
        );

      case "helper_tasks":
        return <HelperTasksField field={field} value={value} onChange={onChange} />;

      case "checkbox":
        if (inSchritten) {
          return (
            <label className="schalterzeile">
              <span>{field.label}{field.description && <small className="block">{field.description}</small>}</span>
              <Switch checked={value === true} onCheckedChange={onChange} />
            </label>
          );
        }
        return (
          <AuswahlZeile checked={value === true} onCheckedChange={onChange} pflicht={field.required}>
            {field.label}
            {field.required && <span aria-hidden="true" className="text-destructive ml-1">*</span>}
          </AuswahlZeile>
        );

      case "attendance_days":
        return (
          <AttendanceDaysField
            value={value}
            onChange={onChange}
            startDate={eventStartDate}
            endDate={eventEndDate}
            mode={field.settings?.mode === "range" ? "range" : "days"}
          />
        );

      case "tent":
        return <TentListField value={value} onChange={onChange} memberTents={memberTents} />;

      default:
        return <Input {...feldAttribute} value={alsText(value)} onChange={(e) => onChange(e.target.value)} />;
    }
  };

  if (field.type === "checkbox") {
    return <div className="space-y-1.5">{renderField()}</div>;
  }

  const stern = field.required && <span aria-hidden="true" className="text-destructive ml-1">*</span>;
  const hinweis = field.description && (
    <p id={beschreibungId} className="text-xs text-muted-foreground">{field.description}</p>
  );

  if (einElement) {
    return (
      <div className="space-y-1.5">
        <Label htmlFor={id} className="text-sm font-medium">{field.label}{stern}</Label>
        {hinweis}
        {renderField()}
      </div>
    );
  }

  // Mehrere Häkchen oder Felder unter einer Frage: Die Frage benennt die
  // Gruppe. Ein <label> gehörte zu genau einem davon.
  return (
    <div
      role="group"
      aria-labelledby={`${id}-frage`}
      aria-describedby={beschreibungId}
      className="space-y-1.5"
    >
      <Gruppentitel id={`${id}-frage`} className="text-sm font-medium">{field.label}{stern}</Gruppentitel>
      {hinweis}
      {renderField()}
    </div>
  );
}

/** Alle Feldarten, die der Renderer eigens behandelt; alles andere wird ein Textfeld. */
const BEKANNT = new Set([
  "text", "date", "textarea", "number", "select", "multi_select",
  "helper_tasks", "checkbox", "attendance_days", "tent",
]);

/** Ob ein Feld nach seinen Sichtbarkeitsregeln angezeigt wird. */
export function isFieldVisible(
  field: FormField,
  allFields: FormField[],
  allAnswers: Antworten
): boolean {
  return evaluateVisibility(field, allFields, allAnswers);
}


function AttendanceDaysField({
  value,
  onChange,
  startDate,
  endDate,
  mode = "days",
}: {
  value: Antwortwert;
  onChange: (v: Antwortwert) => void;
  startDate?: string;
  endDate?: string | null;
  mode?: "days" | "range";
}) {
  const days = startDate && endDate
    ? eachDayOfInterval({ start: parseISO(startDate), end: parseISO(endDate) })
    : startDate
      ? [parseISO(startDate)]
      : [];

  const current: AnwesenheitsAntwort = alsAntwort<AnwesenheitsAntwort>(value) ?? { all_days: false, days: [] };

  const toggleDay = (day: string) => {
    const selected = current.all_days ? days.map((d) => format(d, "yyyy-MM-dd")) : current.days || [];
    if (selected.includes(day)) {
      onChange({ all_days: false, days: selected.filter((d: string) => d !== day) });
    } else {
      const newDays = [...selected, day];
      onChange({ all_days: newDays.length === days.length, days: newDays });
    }
  };

  const toggleAll = () => {
    if (current.all_days) {
      onChange({ all_days: false, days: [] });
    } else {
      onChange({ all_days: true, days: days.map((d) => format(d, "yyyy-MM-dd")) });
    }
  };

  if (days.length <= 1) {
    return (
      <AuswahlZeile
        checked={!!current.all_days || (current.days?.length ?? 0) > 0}
        onCheckedChange={(checked) => {
          if (checked && days[0]) {
            onChange({ all_days: true, days: [format(days[0], "yyyy-MM-dd")] });
          } else {
            onChange({ all_days: false, days: [] });
          }
        }}
      >
        {days[0] ? nachMuster(days[0], "EEEE, d. MMMM yyyy") : "Gesamte Veranstaltung"}
      </AuswahlZeile>
    );
  }

  // Zeitraum-Modus: von–bis auswählen, intern werden alle Tage dazwischen gespeichert
  if (mode === "range") {
    const dayKeys = days.map((d) => format(d, "yyyy-MM-dd"));
    const selected: string[] = current.all_days ? dayKeys : (current.days || []);
    const from = selected.length ? selected.slice().sort()[0] : "";
    const to = selected.length ? selected.slice().sort()[selected.length - 1] : "";

    const setRange = (newFrom: string, newTo: string) => {
      if (!newFrom || !newTo) {
        onChange({ all_days: false, days: newFrom ? [newFrom] : [] });
        return;
      }
      const a = newFrom <= newTo ? newFrom : newTo;
      const b = newFrom <= newTo ? newTo : newFrom;
      const range = dayKeys.filter((k) => k >= a && k <= b);
      onChange({ all_days: range.length === dayKeys.length, days: range });
    };

    const dayLabel = (key: string) => nachMuster(key, "EEE, d. MMM");

    return (
      <div className="space-y-2">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          <div>
            <Feld label="Anreise am" labelClassName="text-xs text-muted-foreground">
              <Auswahl
                wert={from}
                onWechsel={(v) => setRange(v, to || v)}
                optionen={dayKeys.map((k) => ({ wert: k, label: dayLabel(k) }))}
                platzhalter="Tag wählen"
                className="h-10"
              />
            </Feld>
          </div>
          <div>
            <Feld label="Abreise am" labelClassName="text-xs text-muted-foreground">
              <Auswahl
                wert={to}
                onWechsel={(v) => setRange(from || v, v)}
                optionen={dayKeys.filter((k) => !from || k >= from).map((k) => ({ wert: k, label: dayLabel(k) }))}
                platzhalter="Tag wählen"
                className="h-10"
              />
            </Feld>
          </div>
        </div>
        {selected.length > 0 && (
          <p className="text-xs text-muted-foreground">
            {selected.length} {selected.length === 1 ? "Tag" : "Tage"} ausgewählt
          </p>
        )}
      </div>
    );
  }

  const gewaehlt = (key: string) => !!current.all_days || !!current.days?.includes(key);
  const zahl = days.filter((d) => gewaehlt(format(d, "yyyy-MM-dd"))).length;
  return (
    <div>
      <div className={`tageband${days.length > 7 ? " viele" : ""}`}>
        {days.map((day) => {
          const key = format(day, "yyyy-MM-dd");
          return (
            <button key={key} type="button" aria-pressed={gewaehlt(key)} aria-label={nachMuster(day, "EEEE, d. MMMM")} onClick={() => toggleDay(key)}>
              {nachMuster(day, "EEEEEE")}<b>{format(day, "d")}</b>
            </button>
          );
        })}
      </div>
      <p className="tagefuss">
        <span>{zahl === 0 ? "Tippe deine Tage an" : zahl === days.length ? "Die ganze Zeit dabei" : `${zahl} ${zahl === 1 ? "Tag" : "Tage"} dabei`}</span>
        <button type="button" onClick={toggleAll}>{current.all_days ? "Keinen Tag" : "Alle Tage"}</button>
      </p>
    </div>
  );
}

type TentEntry = ZeltEintrag;

function Zahlfeld({ label, ab, schritt, wert, onWert, platzhalter }: {
  label: string;
  /** Kleinster erlaubter Wert. */
  ab: number;
  schritt?: number;
  wert: string | number | undefined;
  onWert: (wert: string) => void;
  platzhalter?: string;
}) {
  return (
    <div>
      <Feld label={label} labelClassName="text-sm">
        <Input
          type="number" min={ab} step={schritt} value={wert} placeholder={platzhalter}
          onChange={(e) => onWert(e.target.value)}
        />
      </Feld>
    </div>
  );
}

function TentListField({ value, onChange, memberTents }: { value: Antwortwert; onChange: (v: Antwortwert) => void; memberTents?: MemberTent[] }) {
  const zelte = alsAntwort<ZeltAntwort>(value)?.tents;
  const current: { tents: TentEntry[] } = { tents: Array.isArray(zelte) ? zelte : [] };

  const updateTents = (tents: TentEntry[]) => onChange({ tents });

  const removeTent = (index: number) => {
    updateTents(current.tents.filter((_, i) => i !== index));
  };

  const updateTent = (index: number, patch: Partial<TentEntry>) => {
    const updated = current.tents.map((t, i) => i === index ? { ...t, ...patch } : t);
    updateTents(updated);
  };

  const addFromProfile = (mt: MemberTent) => {
    if (current.tents.some((t) => t.member_tent_id === mt.id)) return;
    updateTents([...current.tents, {
      tent_type: mt.tent_type,
      diameter: mt.diameter || "",
      length: mt.length || "",
      width: mt.width || "",
      capacity: 1,
      member_tent_id: mt.id,
    }]);
  };

  const addManualTent = () => {
    updateTents([...current.tents, {
      tent_type: "kegelzelt",
      diameter: "",
      length: "",
      width: "",
      capacity: 1,
    }]);
  };

  const hasMemberTents = memberTents && memberTents.length > 0;

  return (
    <div className="zeltwahl">
      {hasMemberTents && (
        <div className="zeltkacheln">
          {memberTents.map((mt) => {
            const index = current.tents.findIndex((x) => x.member_tent_id === mt.id);
            const plaetze = current.tents[index]?.capacity || 1;
            return (
              <Zeltkachel
                key={mt.id}
                zelt={mt}
                name={mt.name || TENT_TYPES.find((x) => x.value === mt.tent_type)?.label || mt.tent_type}
                gewaehlt={index >= 0}
                onTipp={() => (index >= 0 ? removeTent(index) : addFromProfile(mt))}
              >
                {index >= 0 && (
                  <div className="plaetzefeld">
                    <button type="button" aria-label="Ein Schlafplatz weniger" onClick={() => updateTent(index, { capacity: Math.max(1, plaetze - 1) })}>−</button>
                    <span><b>{plaetze}</b> {plaetze === 1 ? "Platz" : "Plätze"}</span>
                    <button type="button" aria-label="Ein Schlafplatz mehr" onClick={() => updateTent(index, { capacity: plaetze + 1 })}>+</button>
                  </div>
                )}
              </Zeltkachel>
            );
          })}
        </div>
      )}

      {current.tents.map((tent, index) => {
        const selectedType = TENT_TYPES.find((t) => t.value === tent.tent_type);
        // Steht oben als Kachel. Ein Zelt, das im Profil inzwischen fehlt, bleibt hier sichtbar.
        if (memberTents?.some((mt) => mt.id === tent.member_tent_id)) return null;

        // Selbst eingetragenes Zelt (etwa von Gästen): alle Angaben bearbeitbar.
        return (
          <div key={index} className="eigenes">
            <div className="flex items-center justify-between">
              <span className="text-sm font-medium">Anderes Zelt</span>
              <Button
                type="button" variant="ghost" size="icon" className="h-6 w-6"
                aria-label={`Zelt ${index + 1} entfernen`}
                onClick={() => removeTent(index)}
              >
                <Trash2 size={14} className="text-destructive" />
              </Button>
            </div>

            <div>
              <Feld label="Zelttyp" labelClassName="text-sm">
                <Auswahl
                  wert={tent.tent_type}
                  onWechsel={(v) => {
                    const rund = TENT_TYPES.find((t) => t.value === v)?.shape === "circle";
                    updateTent(index, { tent_type: v, ...(rund ? { length: "", width: "" } : { diameter: "" }) });
                  }}
                  optionen={TENT_TYPES.map((t) => ({ wert: t.value, label: t.label }))}
                  className="h-10"
                />
              </Feld>
            </div>

            {selectedType?.shape === "circle" ? (
              <Zahlfeld label="Durchmesser (m)" ab={0} schritt={0.1} wert={tent.diameter} onWert={(v) => updateTent(index, { diameter: v })} platzhalter="z. B. 4" />
            ) : (
              <div className="grid grid-cols-2 gap-2">
                <Zahlfeld label="Länge (m)" ab={0} schritt={0.1} wert={tent.length} onWert={(v) => updateTent(index, { length: v })} platzhalter="z. B. 3" />
                <Zahlfeld label="Breite (m)" ab={0} schritt={0.1} wert={tent.width} onWert={(v) => updateTent(index, { width: v })} platzhalter="z. B. 2" />
              </div>
            )}

            <Zahlfeld
              label="Schlafplätze (inkl. dir selbst)" ab={1} wert={tent.capacity || 1}
              onWert={(v) => updateTent(index, { capacity: Number(v) || 1 })}
            />
          </div>
        );
      })}

      <button type="button" className="dazu" onClick={addManualTent}><Plus size={18} aria-hidden /> {hasMemberTents ? "Anderes Zelt eintragen" : "Zelt eintragen"}</button>
    </div>
  );
}


/** Formatiert den Termin einer Helferaufgabe fuer die Anzeige. */
export function formatTaskWhen(when?: string | null): string | null {
  if (!when) return null;
  return nachMuster(when, when.includes("T") ? "EE d.MM., HH:mm 'Uhr'" : "EE d.MM.");
}

/**
 * Helferaufgaben zum Ankreuzen. Der Termin steht hinter der Aufgabe, damit man
 * beim Zusagen weiss, wann sie stattfindet - Aufbau Freitagnachmittag ist etwas
 * anderes als Aufbau Samstagfrueh.
 */
function HelperTasksField({
  field,
  value,
  onChange,
}: {
  field: FormField;
  value: Antwortwert;
  onChange: (v: Antwortwert) => void;
}) {
  const tasks: HelperTask[] = Array.isArray(field.settings?.tasks) ? field.settings.tasks : [];
  const selected: string[] = Array.isArray(value) ? value : [];

  if (tasks.length === 0) {
    return <p className="text-sm text-muted-foreground">Für diese Frage sind noch keine Aufgaben hinterlegt.</p>;
  }

  return (
    <div className="zeilenwahl">
      {tasks.map((task) => {
        const an = selected.includes(task.key);
        const wann = formatTaskWhen(task.when);
        return (
          <button key={task.key} type="button" aria-pressed={an} onClick={() => onChange(an ? selected.filter((k) => k !== task.key) : [...selected, task.key])}>
            <span><b>{task.label}</b><small>{[wann, task.min && `${task.min} ${task.min === 1 ? "Person" : "Leute"} gebraucht`].filter(Boolean).join(", ")}</small></span>
            <i aria-hidden><Check size={18} strokeWidth={2.6} /></i>
          </button>
        );
      })}
    </div>
  );
}
