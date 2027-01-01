import { useMemo } from "react";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { Archive, Lock, Pin } from "lucide-react";
import { useMitgliederverzeichnis } from "@/daten/mitglieder";
import { ladeVeranstaltungen, veranstaltungSchluessel } from "@/daten/veranstaltungen";
import { forumSchluessel, ladeLaufendeThemen, type ForumThread } from "@/daten/forum";
import { nachMuster, vorWieLange } from "@/lib/datumsmuster";

/** Anzeigenamen nach Mitglied. */
export function useNamen(): Record<string, string> {
  const { data } = useMitgliederverzeichnis();
  return useMemo(() => Object.fromEntries((data ?? []).map((m) => [m.id, m.display_name])), [data]);
}

/** Alle laufenden Themen, angeheftete zuerst, dann das mit dem neuesten Beitrag. */
export const useLaufendeThemen = () => useQuery({ queryKey: forumSchluessel.laufend(), queryFn: ladeLaufendeThemen });

const kuerzel = (name: string) => name.split(/\s+/).map((t) => t[0]).slice(0, 2).join("");

/**
 * Ein Thema als Zeile der Chatliste. Die Absprache zu einer Veranstaltung trägt
 * statt der Initialen deren Tag: Diese Themen entstehen alle von selbst unter
 * demselben Namen und wären sonst nicht zu unterscheiden.
 */
export function Themenzeile({ thema: t, name = "Mitglied", neu, zusatz }: { thema: ForumThread; name?: string; neu: boolean; zusatz?: string }) {
  const { data: termine } = useQuery({ queryKey: veranstaltungSchluessel.liste(), queryFn: ladeVeranstaltungen, enabled: !!t.event_id });
  const termin = termine?.find((e) => e.id === t.event_id);
  const stand = termin && t.post_count === 1 ? "Noch keine Antwort" : `${name}, ${vorWieLange(t.last_post_at)}`;
  return (
    <li className={neu ? "neu" : ""}>
      <Link to={`/intern/forum/thema/${t.id}`}>
        {termin ? <i className="tag"><b>{nachMuster(termin.start_date, "d")}</b>{nachMuster(termin.start_date, "MMM")}</i> : <i aria-hidden>{kuerzel(name)}</i>}
        <span className="was">
          <b>
            {t.title}
            {t.is_pinned && <Pin aria-label="Angeheftet" strokeWidth={1.7} />}
            {t.is_locked && <Lock aria-label="Geschlossen" strokeWidth={1.7} />}
            {t.is_archived && <Archive aria-label="Archiviert" strokeWidth={1.7} />}
          </b>
          <small>{zusatz ? `${zusatz}, ` : ""}{stand}</small>
        </span>
        <span className="zahl">{t.post_count}<span className="sr-only"> {t.post_count === 1 ? "Beitrag" : "Beiträge"}{neu ? ", ungelesen" : ""}</span></span>
      </Link>
    </li>
  );
}
