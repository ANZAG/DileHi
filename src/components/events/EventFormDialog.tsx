import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useMemo } from "react";
import { aktiveNachName, useMitgliederverzeichnis } from "@/daten/mitglieder";
import { Hilfe } from "@/components/Hilfe";
import { TERMIN_GRENZEN, zeichenAnzeige } from "./zeichengrenzen";
import type { AuftrittAngaben } from "./types";

interface Props {
  title: string; setTitle: (v: string) => void;
  description: string; setDescription: (v: string) => void;
  location: string; setLocation: (v: string) => void;
  startDate: string; setStartDate: (v: string) => void;
  startTime: string; setStartTime: (v: string) => void;
  endDate: string; setEndDate: (v: string) => void;
  endTime: string; setEndTime: (v: string) => void;
  allDay: boolean; setAllDay: (v: boolean) => void;
  isPublic: boolean; setIsPublic: (v: boolean) => void;
  canSetPublic: boolean;
  isEdit: boolean;
  wantForumThread?: boolean;
  setWantForumThread?: (v: boolean) => void;
  organizerId?: string;
  setOrganizerId?: (v: string) => void;
  canChangeOrganizer?: boolean;
  /** Ohne Angabe bietet das Formular den Haken „Als Auftritt zeigen“ nicht an. */
  auftritt?: AuftrittAngaben;
  setAuftritt?: (v: AuftrittAngaben) => void;
}

/**
 * Zeichenzahl unter einem Feld, sobald die Eingabe nahe an die Grenze kommt.
 * Ist sie erreicht, wird das einmal angesagt – sonst merkt beim Vorlesen
 * niemand, warum weiteres Tippen nichts mehr bewirkt.
 */
function Zeichenanzeige({ id, laenge, grenze }: { id: string; laenge: number; grenze: number }) {
  const text = zeichenAnzeige(laenge, grenze);
  return (
    <>
      {text && (
        <p id={id} className={`mt-1 text-right text-xs tabular-nums ${laenge > grenze ? "text-red-700 dark:text-red-300" : "text-muted-foreground"}`}>
          {text}
        </p>
      )}
      <p className="sr-only" aria-live="polite">
        {laenge >= grenze ? `Höchstlänge von ${grenze.toLocaleString("de-DE")} Zeichen erreicht.` : ""}
      </p>
    </>
  );
}

/** Felder einer Veranstaltung – für Anlegen und Bearbeiten derselbe Inhalt. */
export default function EventFormDialog({
  title, setTitle, description, setDescription,
  location, setLocation,
  startDate, setStartDate, startTime, setStartTime,
  endDate, setEndDate, endTime, setEndTime,
  allDay, setAllDay, isPublic, setIsPublic,
  canSetPublic, isEdit, wantForumThread, setWantForumThread,
  organizerId, setOrganizerId, canChangeOrganizer,
  auftritt, setAuftritt,
}: Props) {
  const { data: verzeichnis } = useMitgliederverzeichnis({ enabled: !!canChangeOrganizer && isEdit });
  const members = useMemo(() => aktiveNachName(verzeichnis ?? []), [verzeichnis]);

  return (
    <div className="space-y-4">
      <div>
        <label htmlFor="efd-title" className="text-sm font-medium">Titel *</label>
        <Input
          id="efd-title"
          value={title}
          onChange={e => setTitle(e.target.value)}
          maxLength={TERMIN_GRENZEN.titel}
          aria-describedby="efd-title-zeichen"
          placeholder="z. B. Marktlager Wiesbaden"
        />
        <Zeichenanzeige id="efd-title-zeichen" laenge={title.length} grenze={TERMIN_GRENZEN.titel} />
      </div>
      <div>
        <label htmlFor="efd-location" className="text-sm font-medium">Ort</label>
        <Input
          id="efd-location"
          value={location}
          onChange={e => setLocation(e.target.value)}
          maxLength={TERMIN_GRENZEN.ort}
          aria-describedby="efd-location-zeichen"
          placeholder="z. B. Schlossplatz, Wiesbaden"
        />
        <Zeichenanzeige id="efd-location-zeichen" laenge={location.length} grenze={TERMIN_GRENZEN.ort} />
      </div>
      <div>
        <label htmlFor="efd-description" className="text-sm font-medium">Beschreibung</label>
        <Textarea
          id="efd-description"
          value={description}
          onChange={e => setDescription(e.target.value)}
          maxLength={TERMIN_GRENZEN.beschreibung}
          aria-describedby="efd-description-zeichen"
          rows={3}
        />
        <Zeichenanzeige id="efd-description-zeichen" laenge={description.length} grenze={TERMIN_GRENZEN.beschreibung} />
      </div>
      {isEdit && canChangeOrganizer && setOrganizerId && organizerId && (
        <div>
          <label htmlFor="efd-organizer" className="text-sm font-medium">Organisator</label>
          <Select value={organizerId} onValueChange={setOrganizerId}>
            <SelectTrigger>
              <SelectValue placeholder="Organisator wählen" />
            </SelectTrigger>
            <SelectContent>
              {members.map((m) => (
                <SelectItem key={m.id} value={m.id}>{m.display_name}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      )}
      <div className="flex items-center gap-4">
        <div className="flex items-center gap-2">
          <input type="checkbox" id={`allDay-${isEdit ? 'edit' : 'create'}`} checked={allDay} onChange={e => setAllDay(e.target.checked)} className="rounded border-input" />
          <label htmlFor={`allDay-${isEdit ? 'edit' : 'create'}`} className="text-sm font-medium cursor-pointer">Ganztägig</label>
        </div>
        {canSetPublic && (
          <div className="flex items-center gap-2">
            <input type="checkbox" id={`isPublic-${isEdit ? 'edit' : 'create'}`} checked={isPublic} onChange={e => setIsPublic(e.target.checked)} className="rounded border-input" />
            <label htmlFor={`isPublic-${isEdit ? 'edit' : 'create'}`} className="text-sm font-medium cursor-pointer">
              Öffentlich sichtbar
            </label>
            <Hilfe k="termin_oeffentlich" />
          </div>
        )}
      </div>
      {canSetPublic && isPublic && auftritt && setAuftritt && (
        <AuftrittFelder auftritt={auftritt} setAuftritt={setAuftritt} isEdit={isEdit} />
      )}
      {/* Auf dem Handy untereinander: Ein Datumsfeld braucht rund 180 px,
          in zwei Spalten blieben davon 150. */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div>
          <label htmlFor="efd-start-date" className="text-sm font-medium">Startdatum *</label>
          <Input id="efd-start-date" type="date" value={startDate} onChange={e => setStartDate(e.target.value)} />
        </div>
        {!allDay && (
          <div>
            <label htmlFor="efd-start-time" className="text-sm font-medium">Startzeit</label>
            <Input id="efd-start-time" type="time" value={startTime} onChange={e => setStartTime(e.target.value)} />
          </div>
        )}
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div>
          <label htmlFor="efd-end-date" className="text-sm font-medium">Enddatum</label>
          <Input id="efd-end-date" type="date" value={endDate} onChange={e => setEndDate(e.target.value)} />
        </div>
        {!allDay && (
          <div>
            <label htmlFor="efd-end-time" className="text-sm font-medium">Endzeit</label>
            <Input id="efd-end-time" type="time" value={endTime} onChange={e => setEndTime(e.target.value)} />
          </div>
        )}
      </div>

      {!isEdit && setWantForumThread && (
        <label className="flex items-start gap-2 cursor-pointer pt-1">
          <input
            type="checkbox"
            id="forum-thread"
            checked={wantForumThread ?? true}
            onChange={(e) => setWantForumThread(e.target.checked)}
            className="mt-0.5 rounded border-input"
          />
          <span>
            <span className="text-sm">Thread für die Absprache anlegen</span>
            <span className="block text-xs text-muted-foreground">
              Ein Ort im Forum für Fahrgemeinschaften, Material und Umfragen.
            </span>
          </span>
        </label>
      )}
    </div>
  );
}

/**
 * Haken „Als Auftritt zeigen“ und, wenn er gesetzt ist, der Gastgeber. Die
 * beiden Felder erscheinen erst dann, damit ein gewöhnlicher Termin nicht
 * mehr Felder hat als nötig.
 */
function AuftrittFelder({ auftritt, setAuftritt, isEdit }: {
  auftritt: AuftrittAngaben; setAuftritt: (v: AuftrittAngaben) => void; isEdit: boolean;
}) {
  const id = `alsAuftritt-${isEdit ? "edit" : "create"}`;
  return (
    <div className="space-y-3">
      <div className="flex items-center gap-2">
        <input
          type="checkbox"
          id={id}
          checked={auftritt.zeigen}
          onChange={(e) => setAuftritt({ ...auftritt, zeigen: e.target.checked })}
          className="rounded border-input"
        />
        <label htmlFor={id} className="text-sm font-medium cursor-pointer">
          Auf der Website als Auftritt zeigen
        </label>
        <Hilfe k="termin_auftritt" />
      </div>
      {auftritt.zeigen && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pl-6">
          <div>
            <label htmlFor={`${id}-veranstalter`} className="text-sm font-medium">Veranstalter</label>
            <Input
              id={`${id}-veranstalter`}
              value={auftritt.veranstalter}
              onChange={(e) => setAuftritt({ ...auftritt, veranstalter: e.target.value })}
              maxLength={TERMIN_GRENZEN.veranstalter}
              placeholder="z. B. Burgverein Frauenstein"
            />
          </div>
          <div>
            <label htmlFor={`${id}-adresse`} className="text-sm font-medium">Website des Veranstalters</label>
            <Input
              id={`${id}-adresse`}
              type="url"
              inputMode="url"
              value={auftritt.veranstalterUrl}
              onChange={(e) => setAuftritt({ ...auftritt, veranstalterUrl: e.target.value })}
              maxLength={TERMIN_GRENZEN.veranstalterAdresse}
              placeholder="https://…"
            />
          </div>
        </div>
      )}
    </div>
  );
}
