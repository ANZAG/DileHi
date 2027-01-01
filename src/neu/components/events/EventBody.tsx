import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { ClipboardList, Calendar, Check, ChevronRight, FileText, Globe, MapPin, MessagesSquare, Pencil, Users, X, type LucideIcon } from "lucide-react";
import Linkify from "@/components/events/Linkify";
import TeilnehmerNachweise from "@/components/nachweise/TeilnehmerNachweise";
import InventarBeiVeranstaltung from "@/components/inventar/InventarBeiVeranstaltung";
import TeilnehmerFuersorge from "@/components/einwilligungen/TeilnehmerFuersorge";
import { istNochAktuell } from "@/lib/nochAktuell";
import type { useEvents } from "@/components/events/useEvents";
import type { Event, Attendee } from "@/lib/termine";

export interface EventBodyProps {
  ev: Event;
  attendees: Attendee[];
  attending: boolean;
  declined: boolean;
  canEdit: boolean;
  formatTimeDisplay: (ev: Event) => string;
  openEdit: (ev: Event) => void;
  toggleRSVP: (id: string) => void;
  declineEvent: (id: string) => void;
  toggleRSVPPending: boolean;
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
  ev, attendees, attending, declined, canEdit, formatTimeDisplay, openEdit, toggleRSVP, declineEvent, toggleRSVPPending,
  getFormForEvent, getThreadForEvent, hasSubmittedForm, onNavigate,
}: EventBodyProps) {
  const thread = getThreadForEvent?.(ev.id);
  const form = getFormForEvent(ev.id);
  const vorbei = !istNochAktuell(ev);

  // Außerhalb seines Zeitfensters führt das Formular ins Leere, auch wenn es offen ist.
  const settings = form?.settings as { opens_at?: string; closes_at?: string } | undefined;
  const now = new Date();
  const formOffen = !!form?.is_open && !!form?.public_token
    && (!settings?.opens_at || now >= new Date(settings.opens_at))
    && (!settings?.closes_at || now <= new Date(settings.closes_at));

  const antwort = (text: string, Zeichen: LucideIcon, tun: () => void, haupt = false) => (
    <button type="button" className={`knopf ${haupt ? "" : "hell"}`} disabled={toggleRSVPPending} onClick={tun}><Zeichen size={17} aria-hidden />{text}</button>
  );
  const antworten = vorbei
    ? !form && (attending ? antwort("Ich war nicht dabei", X, () => toggleRSVP(ev.id)) : antwort("Ich war dabei", Check, () => toggleRSVP(ev.id)))
    : formOffen
      ? declined
        ? antwort("Absage zurücknehmen", Check, () => toggleRSVP(ev.id))
        : <>
            <Link className="knopf" to={`/intern/veranstaltungen/${ev.id}/anmeldung`} onClick={onNavigate}><FileText size={17} aria-hidden />{hasSubmittedForm(form.id) ? "Anmeldung ändern" : "Anmelden"}</Link>
            {antwort("Absagen", X, () => declineEvent(ev.id))}
          </>
      : attending
        ? antwort("Absagen", X, () => toggleRSVP(ev.id))
        : !form && antwort("Zusagen", Check, () => toggleRSVP(ev.id), true);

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
            : <span className="namen">{attendees.map((a) => a.profiles?.display_name || "Mitglied").join(", ")}</span>}
          {attendees.length > 0 && (
            <>
              <TeilnehmerNachweise eventId={ev.id} namen={Object.fromEntries(attendees.map((a) => [a.user_id, a.profiles?.display_name || "Mitglied"]))} />
              <TeilnehmerFuersorge eventId={ev.id} />
            </>
          )}
          <InventarBeiVeranstaltung eventId={ev.id} />
        </Zeile>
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
