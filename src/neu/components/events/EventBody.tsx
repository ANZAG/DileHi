import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { ClipboardList, Calendar, Check, ChevronRight, FileText, Globe, MapPin, MessagesSquare, Pencil, Users, UserX, X, type LucideIcon } from "lucide-react";
import Linkify from "@/components/events/Linkify";
import TeilnehmerNachweise from "@/components/nachweise/TeilnehmerNachweise";
import InventarBeiVeranstaltung from "@/components/inventar/InventarBeiVeranstaltung";
import TeilnehmerFuersorge from "@/components/einwilligungen/TeilnehmerFuersorge";
import { istNochAktuell } from "@/lib/nochAktuell";
import type { TerminAktionen } from "@/components/events/types";
import type { useEvents } from "@/components/events/useEvents";
import { anmeldungOffen, type Antwort } from "@/lib/antworten";
import type { Event, Attendee } from "@/lib/termine";

export interface EventBodyProps {
  ev: Event;
  attendees: Attendee[];
  /** Wer abgesagt hat; zu sehen nur für die, die den Termin bearbeiten dürfen. */
  absagen: Attendee[];
  attending: boolean;
  declined: boolean;
  canEdit: boolean;
  formatTimeDisplay: (ev: Event) => string;
  openEdit: (ev: Event) => void;
  antworte: TerminAktionen["antworte"];
  antwortLaeuft: boolean;
  getFormForEvent: ReturnType<typeof useEvents>["getFormForEvent"];
  getThreadForEvent?: (eventId: string) => { id: string; post_count: number } | undefined;
  hasSubmittedForm: (formId: string) => boolean;
  onNavigate?: () => void;
}

const Zeile = ({ zeichen: Zeichen, children }: { zeichen: LucideIcon; children: ReactNode }) => (
  <li><Zeichen aria-hidden strokeWidth={1.7} /><div>{children}</div></li>
);

/**
 * Alles zu einem Termin, gleich in der Liste und im Fenster aus dem Kalender:
 * erst worum es geht, dann die eigene Antwort, zuletzt das Verwalten. Löschen
 * steht beim Bearbeiten, damit es nicht neben der eigenen Antwort liegt.
 */
export default function EventBody({
  ev, attendees, absagen, attending, declined, canEdit, formatTimeDisplay, openEdit, antworte, antwortLaeuft,
  getFormForEvent, getThreadForEvent, hasSubmittedForm, onNavigate,
}: EventBodyProps) {
  const thread = getThreadForEvent?.(ev.id);
  const form = getFormForEvent(ev.id);
  const vorbei = !istNochAktuell(ev);

  const formOffen = anmeldungOffen(form);

  const knopf = (text: string, Zeichen: LucideIcon, antwort: Antwort | null, haupt = false) => (
    <button type="button" className={`knopf ${haupt ? "" : "hell"}`} disabled={antwortLaeuft} onClick={() => antworte(ev.id, antwort)}><Zeichen size={17} aria-hidden />{text}</button>
  );
  const absage = knopf("Absagen", X, "declined");
  const antworten = vorbei
    ? !form && (attending ? knopf("Ich war nicht dabei", X, null) : knopf("Ich war dabei", Check, "attending"))
    : declined
      // Ist die Anmeldung zu, führte das Zurücknehmen in eine Sackgasse: Neu anmelden ginge nicht mehr.
      ? (formOffen || !form) && knopf("Absage zurücknehmen", Check, null)
      : formOffen
        ? <>
            <Link className="knopf" to={`/intern/veranstaltungen/${ev.id}/anmeldung`} onClick={onNavigate}><FileText size={17} aria-hidden />{hasSubmittedForm(form!.id) ? "Anmeldung ändern" : "Anmelden"}</Link>
            {absage}
          </>
        : attending
          ? absage
          : !form && <>{knopf("Zusagen", Check, "attending", true)}{absage}</>;

  return (
    <div className="termin-inhalt">
      {ev.description && <p><Linkify text={ev.description} /></p>}
      <ul>
        <Zeile zeichen={Calendar}>{formatTimeDisplay(ev)}</Zeile>
        {ev.location && <Zeile zeichen={MapPin}><Linkify text={ev.location} /></Zeile>}
        {ev.is_public && <Zeile zeichen={Globe}>Öffentlich, steht auch auf der Website</Zeile>}
        <Zeile zeichen={Users}>
          {attendees.length === 0
            ? vorbei ? "Niemand eingetragen" : "Noch keine Zusagen"
            : <span>{attendees.map((a) => a.profiles?.display_name || "Mitglied").join(", ")}</span>}
          {attendees.length > 0 && (
            <>
              <TeilnehmerNachweise eventId={ev.id} namen={Object.fromEntries(attendees.map((a) => [a.user_id, a.profiles?.display_name || "Mitglied"]))} />
              <TeilnehmerFuersorge eventId={ev.id} />
            </>
          )}
          <InventarBeiVeranstaltung eventId={ev.id} />
        </Zeile>
        {canEdit && absagen.length > 0 && (
          <Zeile zeichen={UserX}>Abgesagt: {absagen.map((a) => a.profiles?.display_name || "Mitglied").join(", ")}</Zeile>
        )}
        {thread && (
          <Zeile zeichen={MessagesSquare}>
            <Link className="weiter" to={`/intern/forum/thema/${thread.id}`} onClick={onNavigate}>
              Absprache im Forum{thread.post_count > 1 && `, ${thread.post_count} Beiträge`}<ChevronRight size={17} aria-hidden />
            </Link>
          </Zeile>
        )}
      </ul>
      {(antworten || canEdit) && (
        <div className="termin-taten" data-tour="termin-aktionen">
          {antworten}
          {canEdit && (
            <span className="verwalten">
              <Link to={`/intern/veranstaltungen/${ev.id}/${form ? "auswertung" : "formular"}`} onClick={onNavigate}><ClipboardList size={17} aria-hidden />{form ? "Planung" : "Planung anlegen"}</Link>
              <button type="button" onClick={() => openEdit(ev)}><Pencil size={17} aria-hidden />Bearbeiten</button>
            </span>
          )}
        </div>
      )}
    </div>
  );
}
