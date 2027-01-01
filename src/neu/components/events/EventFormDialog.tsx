import { type ReactNode } from "react";
import { useMitgliederverzeichnis } from "@/daten/mitglieder";
import { Hilfe } from "@/components/Hilfe";
import { Switch } from "@/components/ui/switch";
import OrtFeld from "@/neu/components/ort/OrtFeld";
import { TERMIN_GRENZEN, zeichenAnzeige } from "@/components/events/zeichengrenzen";
import type { AuftrittAngaben } from "@/lib/termine";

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
  /** Ohne Angabe bietet das Formular „Als Auftritt zeigen“ nicht an. */
  auftritt?: AuftrittAngaben;
  setAuftritt?: (v: AuftrittAngaben) => void;
}

/** Zeichenzahl, sobald die Eingabe nahe an die Grenze kommt; ist sie erreicht, wird das einmal angesagt. */
function Zeichenanzeige({ id, laenge, grenze }: { id: string; laenge: number; grenze: number }) {
  const text = zeichenAnzeige(laenge, grenze);
  return (
    <>
      {text && <small id={id} className="zeichen">{text}</small>}
      <span className="sr-only" aria-live="polite">{laenge >= grenze ? `Höchstlänge von ${grenze.toLocaleString("de-DE")} Zeichen erreicht.` : ""}</span>
    </>
  );
}

function Schalter({ text, hilfe, an, setAn, children }: { text: string; hilfe?: string; an: boolean; setAn: (v: boolean) => void; children?: ReactNode }) {
  return (
    <div className="schalterzeile">
      <span>{text}{hilfe && <Hilfe k={hilfe} />}{children && <small>{children}</small>}</span>
      <Switch checked={an} onCheckedChange={setAn} aria-label={text} />
    </div>
  );
}

/** Felder einer Veranstaltung, gleich beim Anlegen und Bearbeiten: was, wann, wo, dann wer es sieht. */
export default function EventFormDialog({
  title, setTitle, description, setDescription, location, setLocation,
  startDate, setStartDate, startTime, setStartTime, endDate, setEndDate, endTime, setEndTime,
  allDay, setAllDay, isPublic, setIsPublic, canSetPublic, isEdit, wantForumThread, setWantForumThread,
  organizerId, setOrganizerId, canChangeOrganizer, auftritt, setAuftritt,
}: Props) {
  const { data: verzeichnis } = useMitgliederverzeichnis({ enabled: !!canChangeOrganizer && isEdit });
  const members = verzeichnis?.filter((m) => m.is_active) ?? [];

  return (
    <div className="termin-felder">
      <div>
        <label htmlFor="efd-title">Titel</label>
        <input id="efd-title" required value={title} onChange={(e) => setTitle(e.target.value)} maxLength={TERMIN_GRENZEN.titel} aria-describedby="efd-title-zeichen" placeholder="z. B. Marktlager Wiesbaden" />
        <Zeichenanzeige id="efd-title-zeichen" laenge={title.length} grenze={TERMIN_GRENZEN.titel} />
      </div>
      <div className={`wann ${allDay ? "ganztags" : ""}`}>
        <label htmlFor="efd-start-date">Beginn</label>
        <input id="efd-start-date" type="date" required value={startDate} onChange={(e) => setStartDate(e.target.value)} />
        {!allDay && <input type="time" aria-label="Uhrzeit Beginn" value={startTime} onChange={(e) => setStartTime(e.target.value)} />}
        <label htmlFor="efd-end-date">Ende</label>
        <input id="efd-end-date" type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} />
        {!allDay && <input type="time" aria-label="Uhrzeit Ende" value={endTime} onChange={(e) => setEndTime(e.target.value)} />}
        <Schalter text="Ganztägig" an={allDay} setAn={setAllDay} />
      </div>
      <div>
        <label htmlFor="efd-location">Ort</label>
        <OrtFeld id="efd-location" wert={location} setWert={setLocation} maxLength={TERMIN_GRENZEN.ort} aria-describedby="efd-location-zeichen" />
        <Zeichenanzeige id="efd-location-zeichen" laenge={location.length} grenze={TERMIN_GRENZEN.ort} />
      </div>
      <div>
        <label htmlFor="efd-description">Beschreibung</label>
        <textarea id="efd-description" rows={3} value={description} onChange={(e) => setDescription(e.target.value)} maxLength={TERMIN_GRENZEN.beschreibung} aria-describedby="efd-description-zeichen" />
        <Zeichenanzeige id="efd-description-zeichen" laenge={description.length} grenze={TERMIN_GRENZEN.beschreibung} />
      </div>
      {isEdit && canChangeOrganizer && setOrganizerId && organizerId && (
        <div>
          <label htmlFor="efd-organizer">Wer organisiert</label>
          <select id="efd-organizer" value={organizerId} onChange={(e) => setOrganizerId(e.target.value)}>
            {members.map((m) => <option key={m.id} value={m.id}>{m.display_name}</option>)}
          </select>
        </div>
      )}
      <div className="schalterliste">
        {canSetPublic && <Schalter text="Öffentlich sichtbar" hilfe="termin_oeffentlich" an={isPublic} setAn={setIsPublic} />}
        {canSetPublic && isPublic && auftritt && setAuftritt && (
          <>
            <Schalter text="Als Auftritt auf der Website" hilfe="termin_auftritt" an={auftritt.zeigen} setAn={(zeigen) => setAuftritt({ ...auftritt, zeigen })} />
            {auftritt.zeigen && (
              <div className="gastgeber">
                <div>
                  <label htmlFor="efd-veranstalter">Veranstalter</label>
                  <input id="efd-veranstalter" value={auftritt.veranstalter} onChange={(e) => setAuftritt({ ...auftritt, veranstalter: e.target.value })} maxLength={TERMIN_GRENZEN.veranstalter} placeholder="z. B. Burgverein" />
                </div>
                <div>
                  <label htmlFor="efd-veranstalter-url">Website dazu</label>
                  <input id="efd-veranstalter-url" type="url" inputMode="url" value={auftritt.veranstalterUrl} onChange={(e) => setAuftritt({ ...auftritt, veranstalterUrl: e.target.value })} maxLength={TERMIN_GRENZEN.veranstalterAdresse} placeholder="https://…" />
                </div>
              </div>
            )}
          </>
        )}
        {!isEdit && setWantForumThread && (
          <Schalter text="Absprache im Forum anlegen" an={wantForumThread ?? true} setAn={setWantForumThread}>Für Fahrgemeinschaften, Material und Umfragen</Schalter>
        )}
      </div>
    </div>
  );
}
